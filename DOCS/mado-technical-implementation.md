# MADO - Technical Implementation Guide

## Tech Stack

### Server
- **Language**: TypeScript/Node.js 20+
- **MCP SDK**: `@modelcontextprotocol/sdk`
- **Database**: `better-sqlite3` (SQLite)
- **Git Operations**: `simple-git`
- **WebSocket**: `ws`
- **HTTP Framework**: `express`
- **Config**: `js-yaml` (for YAML parsing)

### Web UI
- **Framework**: Next.js 14 (React)
- **Styling**: Tailwind CSS
- **Real-time**: Native WebSocket + React hooks
- **State**: React Context / Zustand (lightweight)
- **Charts**: Recharts (for statistics)
- **Icons**: Lucide React

### Development
- **Monorepo**: Turborepo or npm workspaces
- **Build**: esbuild / tsc
- **Testing**: Vitest
- **Linting**: ESLint + Prettier

## Database Schema (Complete)

```sql
-- Agents table
CREATE TABLE agents (
  id TEXT PRIMARY KEY,
  role TEXT NOT NULL,
  capabilities TEXT, -- JSON array
  status TEXT DEFAULT 'idle', -- idle, working, blocked, offline
  current_task_id TEXT,
  registered_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  last_heartbeat TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  config TEXT -- JSON: polling_interval, etc.
);

CREATE INDEX idx_agents_status ON agents(status);
CREATE INDEX idx_agents_role ON agents(role);

-- Tasks table
CREATE TABLE tasks (
  id TEXT PRIMARY KEY,
  type TEXT NOT NULL, -- audit, feature, bugfix, test, documentation
  title TEXT NOT NULL,
  description TEXT,
  created_by TEXT, -- agent_id or 'system'
  assigned_to_role TEXT,
  assigned_to_agent TEXT,
  status TEXT DEFAULT 'pending', -- pending, in_progress, review, completed, failed, blocked
  priority TEXT DEFAULT 'P1', -- P0, P1, P2, P3
  dependencies TEXT, -- JSON array of task IDs
  context TEXT, -- JSON: files, commands, etc.
  branch_name TEXT,
  locked_files TEXT, -- JSON array
  results TEXT, -- JSON: summary, files_changed, etc.
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  started_at TIMESTAMP,
  completed_at TIMESTAMP,
  estimated_duration INTEGER, -- seconds
  actual_duration INTEGER -- seconds
);

CREATE INDEX idx_tasks_status ON tasks(status);
CREATE INDEX idx_tasks_priority ON tasks(priority);
CREATE INDEX idx_tasks_assigned_role ON tasks(assigned_to_role, status);
CREATE INDEX idx_tasks_assigned_agent ON tasks(assigned_to_agent);

-- File locks table
CREATE TABLE file_locks (
  id TEXT PRIMARY KEY,
  file_path TEXT NOT NULL,
  agent_id TEXT NOT NULL,
  task_id TEXT NOT NULL,
  locked_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  expires_at TIMESTAMP,
  released_at TIMESTAMP,
  status TEXT DEFAULT 'active', -- active, released, expired, force_released
  reason TEXT -- Optional: why was it force released
);

CREATE INDEX idx_file_locks_path_status ON file_locks(file_path, status);
CREATE INDEX idx_file_locks_agent ON file_locks(agent_id, status);
CREATE INDEX idx_file_locks_task ON file_locks(task_id);

-- Activity log
CREATE TABLE activity_log (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  timestamp TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  agent_id TEXT,
  task_id TEXT,
  event_type TEXT, -- task_started, task_completed, file_locked, file_released, etc.
  details TEXT, -- JSON
  level TEXT DEFAULT 'info' -- info, warning, error
);

CREATE INDEX idx_activity_log_timestamp ON activity_log(timestamp DESC);
CREATE INDEX idx_activity_log_agent ON activity_log(agent_id, timestamp DESC);
CREATE INDEX idx_activity_log_type ON activity_log(event_type);

-- Project state (key-value store)
CREATE TABLE project_state (
  key TEXT PRIMARY KEY,
  value TEXT, -- JSON
  updated_by TEXT,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Messages between agents
CREATE TABLE messages (
  id TEXT PRIMARY KEY,
  from_agent TEXT,
  to_role TEXT, -- or specific agent
  message_type TEXT, -- request_help, info, question, alert
  subject TEXT,
  content TEXT,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  read_at TIMESTAMP,
  replied_to TEXT -- message_id
);

CREATE INDEX idx_messages_to_role ON messages(to_role, read_at);
CREATE INDEX idx_messages_from_agent ON messages(from_agent, created_at DESC);

-- Git branches tracking
CREATE TABLE git_branches (
  branch_name TEXT PRIMARY KEY,
  agent_id TEXT,
  task_id TEXT,
  base_branch TEXT DEFAULT 'develop',
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  merged_at TIMESTAMP,
  status TEXT DEFAULT 'active' -- active, merged, abandoned
);

CREATE INDEX idx_git_branches_agent ON git_branches(agent_id, status);
CREATE INDEX idx_git_branches_task ON git_branches(task_id);
```

## Core Classes

### TaskQueueManager

```typescript
// packages/server/src/core/task-queue.ts

import { Database } from 'better-sqlite3';
import { Task, TaskStatus, TaskPriority } from '../types';

export class TaskQueueManager {
  constructor(private db: Database) {}

  /**
   * Find next task for agent based on role and priority
   */
  async getNextTask(agentId: string, role: string): Promise<Task | null> {
    // Get agent's current capabilities
    const agent = this.db
      .prepare('SELECT * FROM agents WHERE id = ?')
      .get(agentId);
    
    // Find highest priority task that:
    // 1. Is pending
    // 2. Matches agent's role
    // 3. Has no unmet dependencies
    // 4. Files are not locked by other agents
    
    const sql = `
      SELECT t.* FROM tasks t
      WHERE t.assigned_to_role = ?
        AND t.status = 'pending'
        AND (t.dependencies IS NULL OR t.dependencies = '[]')
        AND NOT EXISTS (
          SELECT 1 FROM file_locks fl
          WHERE fl.status = 'active'
            AND fl.agent_id != ?
            AND json_each.value IN (
              SELECT value FROM json_each(t.locked_files)
            )
        )
      ORDER BY 
        CASE t.priority
          WHEN 'P0' THEN 0
          WHEN 'P1' THEN 1
          WHEN 'P2' THEN 2
          ELSE 3
        END ASC,
        t.created_at ASC
      LIMIT 1
    `;
    
    const task = this.db.prepare(sql).get(role, agentId);
    
    if (!task) return null;
    
    return this.parseTask(task);
  }

  /**
   * Assign task to agent
   */
  async assignTask(taskId: string, agentId: string): Promise<void> {
    const now = new Date().toISOString();
    
    this.db
      .prepare(`
        UPDATE tasks
        SET status = 'in_progress',
            assigned_to_agent = ?,
            started_at = ?
        WHERE id = ?
      `)
      .run(agentId, now, taskId);
    
    this.db
      .prepare(`
        UPDATE agents
        SET status = 'working',
            current_task_id = ?
        WHERE id = ?
      `)
      .run(taskId, agentId);
    
    // Log activity
    this.logActivity(agentId, taskId, 'task_started');
  }

  /**
   * Create new task
   */
  async createTask(task: Partial<Task>): Promise<string> {
    const id = `task_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
    
    this.db
      .prepare(`
        INSERT INTO tasks (
          id, type, title, description, created_by,
          assigned_to_role, priority, context, dependencies
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
      `)
      .run(
        id,
        task.type,
        task.title,
        task.description,
        task.created_by,
        task.assigned_to_role,
        task.priority || 'P1',
        JSON.stringify(task.context || {}),
        JSON.stringify(task.dependencies || [])
      );
    
    this.logActivity(task.created_by, id, 'task_created', {
      title: task.title,
      assigned_to: task.assigned_to_role
    });
    
    return id;
  }

  /**
   * Complete task
   */
  async completeTask(
    taskId: string,
    agentId: string,
    results: any
  ): Promise<void> {
    const task = this.db
      .prepare('SELECT * FROM tasks WHERE id = ?')
      .get(taskId);
    
    if (!task) throw new Error('Task not found');
    
    const now = new Date().toISOString();
    const duration = task.started_at
      ? Math.floor(
          (new Date(now).getTime() - new Date(task.started_at).getTime()) / 1000
        )
      : null;
    
    this.db
      .prepare(`
        UPDATE tasks
        SET status = 'completed',
            completed_at = ?,
            actual_duration = ?,
            results = ?
        WHERE id = ?
      `)
      .run(now, duration, JSON.stringify(results), taskId);
    
    this.db
      .prepare(`
        UPDATE agents
        SET status = 'idle',
            current_task_id = NULL
        WHERE id = ?
      `)
      .run(agentId);
    
    this.logActivity(agentId, taskId, 'task_completed', {
      duration,
      files_changed: results.files_changed
    });
  }

  /**
   * Check task dependencies
   */
  async checkDependencies(taskId: string): Promise<boolean> {
    const task = this.db
      .prepare('SELECT dependencies FROM tasks WHERE id = ?')
      .get(taskId);
    
    if (!task || !task.dependencies) return true;
    
    const dependencies = JSON.parse(task.dependencies);
    if (dependencies.length === 0) return true;
    
    // Check if all dependencies are completed
    const incomplete = this.db
      .prepare(`
        SELECT COUNT(*) as count
        FROM tasks
        WHERE id IN (${dependencies.map(() => '?').join(',')})
          AND status != 'completed'
      `)
      .get(...dependencies);
    
    return incomplete.count === 0;
  }

  private logActivity(
    agentId: string,
    taskId: string,
    eventType: string,
    details: any = {}
  ) {
    this.db
      .prepare(`
        INSERT INTO activity_log (agent_id, task_id, event_type, details)
        VALUES (?, ?, ?, ?)
      `)
      .run(agentId, taskId, eventType, JSON.stringify(details));
  }

  private parseTask(row: any): Task {
    return {
      ...row,
      context: row.context ? JSON.parse(row.context) : {},
      dependencies: row.dependencies ? JSON.parse(row.dependencies) : [],
      locked_files: row.locked_files ? JSON.parse(row.locked_files) : [],
      results: row.results ? JSON.parse(row.results) : null
    };
  }
}
```

### FileLockManager

```typescript
// packages/server/src/core/file-lock.ts

import { Database } from 'better-sqlite3';

export class FileLockManager {
  constructor(
    private db: Database,
    private maxLockDuration: number = 1800 // 30 minutes default
  ) {}

  /**
   * Lock files for agent
   */
  async lockFiles(
    files: string[],
    agentId: string,
    taskId: string
  ): Promise<{ success: boolean; locks?: string[]; error?: string }> {
    // Check if any files are already locked by other agents
    const lockedByOthers = this.db
      .prepare(`
        SELECT file_path, agent_id
        FROM file_locks
        WHERE status = 'active'
          AND agent_id != ?
          AND file_path IN (${files.map(() => '?').join(',')})
      `)
      .all(agentId, ...files);
    
    if (lockedByOthers.length > 0) {
      return {
        success: false,
        error: `Files already locked: ${lockedByOthers.map(l => l.file_path).join(', ')}`
      };
    }
    
    // Lock files
    const now = new Date();
    const expiresAt = new Date(now.getTime() + this.maxLockDuration * 1000);
    const lockIds: string[] = [];
    
    for (const file of files) {
      const lockId = `lock_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
      
      this.db
        .prepare(`
          INSERT INTO file_locks (
            id, file_path, agent_id, task_id, expires_at
          ) VALUES (?, ?, ?, ?, ?)
        `)
        .run(lockId, file, agentId, taskId, expiresAt.toISOString());
      
      lockIds.push(lockId);
    }
    
    return {
      success: true,
      locks: lockIds
    };
  }

  /**
   * Release locks
   */
  async releaseFiles(lockIds: string[], agentId: string): Promise<void> {
    const now = new Date().toISOString();
    
    this.db
      .prepare(`
        UPDATE file_locks
        SET status = 'released',
            released_at = ?
        WHERE id IN (${lockIds.map(() => '?').join(',')})
          AND agent_id = ?
      `)
      .run(now, ...lockIds, agentId);
  }

  /**
   * Check file status
   */
  async checkFiles(files: string[]): Promise<Array<{
    file: string;
    status: 'available' | 'locked';
    locked_by?: string;
    since?: string;
  }>> {
    const results = [];
    
    for (const file of files) {
      const lock = this.db
        .prepare(`
          SELECT agent_id, locked_at
          FROM file_locks
          WHERE file_path = ?
            AND status = 'active'
        `)
        .get(file);
      
      if (lock) {
        results.push({
          file,
          status: 'locked' as const,
          locked_by: lock.agent_id,
          since: lock.locked_at
        });
      } else {
        results.push({
          file,
          status: 'available' as const
        });
      }
    }
    
    return results;
  }

  /**
   * Force release expired locks
   */
  async cleanupExpiredLocks(): Promise<number> {
    const now = new Date().toISOString();
    
    const result = this.db
      .prepare(`
        UPDATE file_locks
        SET status = 'expired',
            released_at = ?
        WHERE status = 'active'
          AND expires_at < ?
      `)
      .run(now, now);
    
    return result.changes;
  }

  /**
   * Get all active locks
   */
  async getActiveLocks(): Promise<Array<{
    file: string;
    agent: string;
    task: string;
    duration: number;
  }>> {
    const locks = this.db
      .prepare(`
        SELECT
          fl.file_path,
          fl.agent_id,
          fl.task_id,
          fl.locked_at,
          a.role as agent_role
        FROM file_locks fl
        JOIN agents a ON a.id = fl.agent_id
        WHERE fl.status = 'active'
        ORDER BY fl.locked_at DESC
      `)
      .all();
    
    return locks.map(lock => ({
      file: lock.file_path,
      agent: `${lock.agent_role}`,
      task: lock.task_id,
      duration: Math.floor(
        (Date.now() - new Date(lock.locked_at).getTime()) / 1000
      )
    }));
  }
}
```

### GitManager

```typescript
// packages/server/src/core/git-manager.ts

import simpleGit, { SimpleGit } from 'simple-git';
import { Config } from '../types';

export class GitManager {
  private git: SimpleGit;
  private config: Config['git'];

  constructor(projectRoot: string, config: Config['git']) {
    this.git = simpleGit(projectRoot);
    this.config = config;
  }

  /**
   * Create branch for task
   */
  async createTaskBranch(
    agentRole: string,
    taskId: string,
    taskTitle: string
  ): Promise<string> {
    const prefix = this.config.branch_prefix[agentRole] || `${agentRole}/`;
    const slug = taskTitle
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .substring(0, 50);
    
    const branchName = `${prefix}${taskId}-${slug}`;
    
    // Fetch latest
    await this.git.fetch('origin', this.config.base_branch || 'develop');
    
    // Create branch
    await this.git.checkoutBranch(
      branchName,
      `origin/${this.config.base_branch || 'develop'}`
    );
    
    return branchName;
  }

  /**
   * Commit changes
   */
  async commitChanges(
    taskId: string,
    message: string,
    files?: string[]
  ): Promise<void> {
    if (files && files.length > 0) {
      await this.git.add(files);
    } else {
      await this.git.add('.');
    }
    
    await this.git.commit(`[${taskId}] ${message}`);
  }

  /**
   * Push branch
   */
  async pushBranch(branchName: string): Promise<void> {
    await this.git.push('origin', branchName, ['--set-upstream']);
  }

  /**
   * Check for conflicts
   */
  async checkConflicts(
    branchName: string,
    baseBranch: string,
    files: string[]
  ): Promise<string[]> {
    // Get diff between branch and base
    const diff = await this.git.diff([
      `origin/${baseBranch}...${branchName}`,
      '--name-only'
    ]);
    
    const changedFiles = diff.split('\n').filter(Boolean);
    
    // Check if any of our files are in the changed files
    return files.filter(file => changedFiles.includes(file));
  }

  /**
   * Get current branch
   */
  async getCurrentBranch(): Promise<string> {
    const status = await this.git.status();
    return status.current || 'unknown';
  }
}
```

## MCP Server Implementation

```typescript
// packages/server/src/mcp/server.ts

import { Server } from '@modelcontextprotocol/sdk/server/index.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import Database from 'better-sqlite3';
import { TaskQueueManager } from '../core/task-queue';
import { FileLockManager } from '../core/file-lock';
import { GitManager } from '../core/git-manager';
import { loadConfig } from '../config';

export class MADOServer {
  private server: Server;
  private db: Database.Database;
  private taskQueue: TaskQueueManager;
  private fileLock: FileLockManager;
  private gitManager: GitManager;
  private config: any;

  constructor(projectRoot: string) {
    this.config = loadConfig(projectRoot);
    this.db = new Database(`${projectRoot}/.mado/mado.db`);
    this.taskQueue = new TaskQueueManager(this.db);
    this.fileLock = new FileLockManager(
      this.db,
      this.config.file_locks.max_lock_duration
    );
    this.gitManager = new GitManager(projectRoot, this.config.git);
    
    this.server = new Server(
      {
        name: 'mado',
        version: '1.0.0'
      },
      {
        capabilities: {
          tools: {}
        }
      }
    );
    
    this.setupTools();
  }

  private setupTools() {
    // Register agent
    this.server.setRequestHandler('tools/call', async (request) => {
      if (request.params.name === 'register_agent') {
        return this.handleRegisterAgent(request.params.arguments);
      }
      if (request.params.name === 'get_next_task') {
        return this.handleGetNextTask(request.params.arguments);
      }
      if (request.params.name === 'complete_task') {
        return this.handleCompleteTask(request.params.arguments);
      }
      if (request.params.name === 'lock_files') {
        return this.handleLockFiles(request.params.arguments);
      }
      if (request.params.name === 'release_files') {
        return this.handleReleaseFiles(request.params.arguments);
      }
      // ... other tools
    });
  }

  private async handleGetNextTask(args: any) {
    const task = await this.taskQueue.getNextTask(args.agent_id, args.role);
    
    if (!task) {
      // Return wait task
      const waitSeconds = this.config.agents[args.role]?.polling_interval || 300;
      return {
        content: [{
          type: 'text',
          text: JSON.stringify({
            type: 'wait',
            wait_seconds: waitSeconds,
            instruction: 'After waiting, call get_next_task() again'
          })
        }]
      };
    }
    
    // Assign task
    await this.taskQueue.assignTask(task.id, args.agent_id);
    
    // Lock files if specified
    if (task.context?.files) {
      await this.fileLock.lockFiles(
        task.context.files,
        args.agent_id,
        task.id
      );
    }
    
    // Create git branch if enabled
    let branchName;
    if (this.config.git.enabled) {
      branchName = await this.gitManager.createTaskBranch(
        args.role,
        task.id,
        task.title
      );
    }
    
    return {
      content: [{
        type: 'text',
        text: JSON.stringify({
          type: 'work',
          task_id: task.id,
          title: task.title,
          description: task.description,
          priority: task.priority,
          context: task.context,
          branch: branchName,
          locked_files: task.context?.files || []
        })
      }]
    };
  }

  async start() {
    const transport = new StdioServerTransport();
    await this.server.connect(transport);
    console.error('MADO MCP server running on stdio');
  }
}
```

## Web UI Components

```typescript
// packages/web/src/components/AgentCard.tsx

import { Agent, Task } from '../types';

interface AgentCardProps {
  agent: Agent;
  currentTask?: Task;
  onClick: () => void;
}

export function AgentCard({ agent, currentTask, onClick }: AgentCardProps) {
  const statusEmoji = {
    working: '🟢',
    idle: '⏸️',
    blocked: '🔴',
    offline: '⚫'
  }[agent.status];

  return (
    <div
      onClick={onClick}
      className="border rounded-lg p-4 cursor-pointer hover:shadow-lg transition"
    >
      <div className="flex items-center justify-between mb-2">
        <h3 className="text-lg font-semibold">
          {agent.role.charAt(0).toUpperCase() + agent.role.slice(1)}
        </h3>
        <span className="text-2xl">{statusEmoji}</span>
      </div>
      
      <div className="text-sm text-gray-600 mb-2">
        Status: {agent.status}
      </div>
      
      {currentTask ? (
        <>
          <div className="mb-2">
            <div className="text-xs text-gray-500">Current:</div>
            <div className="text-sm font-medium truncate">
              {currentTask.title}
            </div>
          </div>
          
          {currentTask.progress && (
            <div className="mb-2">
              <div className="w-full bg-gray-200 rounded-full h-2">
                <div
                  className="bg-blue-600 h-2 rounded-full"
                  style={{ width: `${currentTask.progress}%` }}
                />
              </div>
              <div className="text-xs text-gray-500 mt-1">
                {currentTask.progress}%
              </div>
            </div>
          )}
          
          {currentTask.locked_files && currentTask.locked_files.length > 0 && (
            <div className="text-xs">
              <span className="text-gray-500">Files: 🔒</span>
              {currentTask.locked_files.slice(0, 2).map(file => (
                <div key={file} className="truncate">{file}</div>
              ))}
            </div>
          )}
        </>
      ) : (
        <div className="text-sm text-gray-400">
          {agent.status === 'idle' ? 'Waiting for work' : 'No current task'}
        </div>
      )}
      
      <div className="mt-2 text-xs text-gray-400">
        Last update: {formatTimestamp(agent.last_heartbeat)}
      </div>
    </div>
  );
}
```

## Next Steps

This is a comprehensive design for MADO. To implement:

1. **Start with core MCP server** (1-2 weeks)
2. **Add file locking** (3-4 days)
3. **Implement Git integration** (3-4 days)
4. **Build web UI** (1-2 weeks)
5. **Package and distribute** (3-4 days)

**Total estimated time: 3-4 weeks for v1.0**

Want me to:
- Start building the MCP server?
- Create a working prototype?
- Focus on a specific component first?
