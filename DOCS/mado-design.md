# Multi-Agent Development Orchestrator (MADO)

## Overview

A project-agnostic orchestration system for coordinating multiple Claude Code agents working on any software project, with real-time monitoring and conflict prevention.

## System Architecture

```
┌─────────────────────────────────────────────────────────────┐
│                    Web UI (React)                           │
│  ┌──────────┐ ┌──────────┐ ┌──────────┐ ┌──────────┐      │
│  │Agent Card│ │Agent Card│ │Agent Card│ │Agent Card│      │
│  │Architect │ │ Builder  │ │Validator │ │  Scribe  │      │
│  └──────────┘ └──────────┘ └──────────┘ └──────────┘      │
│  Real-time updates via WebSocket                            │
└────────────────────────┬────────────────────────────────────┘
                         │ HTTP/WS
                         ▼
┌─────────────────────────────────────────────────────────────┐
│              Orchestrator Server (Node.js)                  │
│                                                             │
│  ┌─────────────┐  ┌──────────────┐  ┌─────────────┐      │
│  │   MCP API   │  │   Web API    │  │ WebSocket   │      │
│  │ (stdio/SSE) │  │   (REST)     │  │  (real-time)│      │
│  └─────────────┘  └──────────────┘  └─────────────┘      │
│                                                             │
│  ┌─────────────┐  ┌──────────────┐  ┌─────────────┐      │
│  │ Task Queue  │  │ File Locks   │  │ Git Manager │      │
│  │  Manager    │  │   Manager    │  │             │      │
│  └─────────────┘  └──────────────┘  └─────────────┘      │
│                                                             │
│  ┌─────────────────────────────────────────────────┐      │
│  │         SQLite Database                         │      │
│  │  - Tasks                                        │      │
│  │  - Agents                                       │      │
│  │  - File locks                                   │      │
│  │  - Project config                               │      │
│  └─────────────────────────────────────────────────┘      │
└────────────────────────┬────────────────────────────────────┘
                         │ MCP Protocol
            ┌────────────┼────────────┬────────────┐
            ▼            ▼            ▼            ▼
    ┌──────────┐  ┌──────────┐  ┌──────────┐  ┌──────────┐
    │ Agent 1  │  │ Agent 2  │  │ Agent 3  │  │ Agent 4  │
    │Architect │  │ Builder  │  │Validator │  │  Scribe  │
    └──────────┘  └──────────┘  └──────────┘  └──────────┘
         │             │              │              │
         └─────────────┴──────────────┴──────────────┘
                           │
                           ▼
                ┌─────────────────────┐
                │   Your Project      │
                │   (any repo)        │
                └─────────────────────┘
```

## Project Configuration (Project Agnostic)

### `mado.config.yaml`

```yaml
# MADO Configuration - Place in project root

project:
  name: "My Project"
  description: "Description of what this project is"
  root: "."
  
  # Project-specific context
  structure:
    source_dirs: ["src", "lib", "api"]
    docs_dirs: ["docs", "README.md"]
    test_dirs: ["tests", "test"]
    config_files: ["package.json", "tsconfig.json"]
  
  # Technologies used (helps agents understand context)
  technologies:
    - typescript
    - react
    - nodejs
    - postgresql
  
  # Build/test commands
  commands:
    test: "npm test"
    build: "npm run build"
    lint: "npm run lint"

# Agent definitions
agents:
  architect:
    role: "architect"
    description: "Plans features, creates tasks, makes design decisions"
    capabilities:
      - planning
      - design
      - architecture
      - task_creation
    polling_interval: 180  # seconds
    
  builder:
    role: "builder"
    description: "Implements features, writes code, fixes bugs"
    capabilities:
      - coding
      - implementation
      - debugging
    polling_interval: 300
    
  validator:
    role: "validator"
    description: "Tests code, finds bugs, ensures quality"
    capabilities:
      - testing
      - qa
      - validation
    polling_interval: 300
    
  scribe:
    role: "scribe"
    description: "Writes documentation, examples, guides"
    capabilities:
      - documentation
      - technical_writing
      - examples
    polling_interval: 600

# Task types and their rules
task_types:
  audit:
    description: "Analyze codebase and find gaps"
    allowed_agents: ["architect"]
    creates_tasks: true
    
  feature:
    description: "Implement new feature"
    allowed_agents: ["builder"]
    requires_tests: true
    
  bugfix:
    description: "Fix a bug"
    allowed_agents: ["builder"]
    priority: "high"
    
  test:
    description: "Write or run tests"
    allowed_agents: ["validator"]
    
  documentation:
    description: "Write or update docs"
    allowed_agents: ["scribe"]

# Git strategy for conflict prevention
git:
  enabled: true
  strategy: "branch-per-agent"
  # Each agent works on their own branch
  branch_prefix:
    architect: "arch/"
    builder: "build/"
    validator: "test/"
    scribe: "docs/"
  
  # Branches to protect
  protected_branches:
    - main
    - master
    - develop

# File lock settings
file_locks:
  enabled: true
  max_lock_duration: 1800  # 30 minutes
  auto_release_on_complete: true
  
  # Patterns for files that shouldn't be locked together
  conflict_groups:
    - ["package.json", "package-lock.json"]
    - ["*.go", "go.mod", "go.sum"]

# Mission / Current Focus
mission:
  title: "Initial Development"
  description: "Build out core functionality"
  goals:
    - "Implement basic features"
    - "Write comprehensive tests"
    - "Document everything"
```

## Web UI Design

### Dashboard View

```
┌─────────────────────────────────────────────────────────────┐
│  MADO - Multi-Agent Development Orchestrator               │
│  Project: My Project                                        │
│  Mission: Initial Development                               │
└─────────────────────────────────────────────────────────────┘

┌──────────────────────────────────────────────────────────────┐
│ Agents (4)                                   [Add Agent]      │
└──────────────────────────────────────────────────────────────┘

┌──────────────┐  ┌──────────────┐  ┌──────────────┐  ┌──────────────┐
│ 🏗️ Architect │  │ 🔨 Builder   │  │ ✅ Validator │  │ 📝 Scribe    │
│              │  │              │  │              │  │              │
│ Status: 🟢   │  │ Status: 🟢   │  │ Status: ⏸️   │  │ Status: ⏸️   │
│ Working      │  │ Working      │  │ Idle         │  │ Idle         │
│              │  │              │  │              │  │              │
│ Current:     │  │ Current:     │  │ Current:     │  │ Current:     │
│ Create task  │  │ Fix login    │  │ Waiting for  │  │ Waiting for  │
│ list for     │  │ bug in       │  │ work         │  │ work         │
│ auth system  │  │ auth.ts      │  │              │  │              │
│              │  │              │  │              │  │              │
│ Progress:    │  │ Progress:    │  │ Last Task:   │  │ Last Task:   │
│ ████░░ 70%   │  │ ███░░░ 50%   │  │ Test login   │  │ Update       │
│              │  │              │  │ flow         │  │ README       │
│              │  │              │  │              │  │              │
│ Files:       │  │ Files: 🔒    │  │ Files:       │  │ Files:       │
│ None         │  │ auth.ts      │  │ None         │  │ None         │
│              │  │ user.test.ts │  │              │  │              │
│              │  │              │  │              │  │              │
│ Last Update: │  │ Last Update: │  │ Last Update: │  │ Last Update: │
│ 2 mins ago   │  │ 30 secs ago  │  │ 15 mins ago  │  │ 1 hour ago   │
│              │  │              │  │              │  │              │
│ [View Tasks] │  │ [View Tasks] │  │ [View Tasks] │  │ [View Tasks] │
└──────────────┘  └──────────────┘  └──────────────┘  └──────────────┘

┌──────────────────────────────────────────────────────────────┐
│ Recent Activity                                               │
├──────────────────────────────────────────────────────────────┤
│ 🟢 Builder    completed "Fix login bug"           2 mins ago  │
│ 🟢 Architect  created task "Add password reset"   5 mins ago  │
│ 🟢 Builder    started "Fix login bug"            15 mins ago  │
│ 🟢 Validator  completed "Test auth flow"         20 mins ago  │
└──────────────────────────────────────────────────────────────┘

┌──────────────────────────────────────────────────────────────┐
│ File Locks (2 active)                                         │
├──────────────────────────────────────────────────────────────┤
│ 🔒 auth.ts           locked by Builder      (12 mins)        │
│ 🔒 user.test.ts      locked by Builder      (12 mins)        │
└──────────────────────────────────────────────────────────────┘

┌──────────────────────────────────────────────────────────────┐
│ Task Queue (5 pending)                       [Create Task]    │
├──────────────────────────────────────────────────────────────┤
│ P0  Fix session timeout          → Builder       [View]       │
│ P0  Test password reset          → Validator     [View]       │
│ P1  Document auth API            → Scribe        [View]       │
│ P1  Add rate limiting            → Builder       [View]       │
│ P2  Performance optimization     → Builder       [View]       │
└──────────────────────────────────────────────────────────────┘
```

### Agent Detail View (Click on Card)

```
┌─────────────────────────────────────────────────────────────┐
│  ← Back to Dashboard                                         │
│                                                              │
│  🔨 Builder Agent                                            │
│  Status: 🟢 Working                                          │
│  Agent ID: builder_1732004567                                │
└─────────────────────────────────────────────────────────────┘

┌──────────────────────────────────────────────────────────────┐
│ Current Task                                                  │
├──────────────────────────────────────────────────────────────┤
│ Task ID: task_042                                             │
│ Title: Fix login bug in auth.ts                              │
│ Priority: P0                                                  │
│ Started: 12 minutes ago                                       │
│ Estimated: 20 minutes                                         │
│                                                              │
│ Description:                                                  │
│ Users are unable to login when using special characters in   │
│ password. Fix input validation in auth.ts                    │
│                                                              │
│ Files Working On: 🔒                                         │
│ - src/auth/auth.ts                                           │
│ - src/auth/user.test.ts                                      │
│                                                              │
│ Progress: ███░░░ 50%                                         │
│                                                              │
│ [View File Changes] [Cancel Task]                           │
└──────────────────────────────────────────────────────────────┘

┌──────────────────────────────────────────────────────────────┐
│ Task History                                                  │
├──────────────────────────────────────────────────────────────┤
│ Filter: [All] [Completed] [Failed]    Search: [_______]      │
└──────────────────────────────────────────────────────────────┘

┌──────────────────────────────────────────────────────────────┐
│ Completed Tasks (12)                                          │
├──────────────────────────────────────────────────────────────┤
│ ✅ Implement user registration    15 mins ago    [View]       │
│    Files: auth.ts, user.model.ts                             │
│    Duration: 45 minutes                                       │
│                                                              │
│ ✅ Add input validation           2 hours ago     [View]       │
│    Files: validation.ts                                       │
│    Duration: 30 minutes                                       │
│                                                              │
│ ✅ Fix password hashing           3 hours ago     [View]       │
│    Files: crypto.ts, auth.ts                                 │
│    Duration: 1 hour                                          │
└──────────────────────────────────────────────────────────────┘

┌──────────────────────────────────────────────────────────────┐
│ Pending Tasks (3)                                             │
├──────────────────────────────────────────────────────────────┤
│ ⏳ Fix session timeout            P0              [View]       │
│ ⏳ Add rate limiting               P1              [View]       │
│ ⏳ Performance optimization        P2              [View]       │
└──────────────────────────────────────────────────────────────┘

┌──────────────────────────────────────────────────────────────┐
│ Statistics                                                    │
├──────────────────────────────────────────────────────────────┤
│ Tasks Completed:    12                                        │
│ Tasks Failed:        1                                        │
│ Success Rate:      92%                                        │
│ Avg Task Time:   35 mins                                      │
│ Total Time:      7 hours                                      │
│ Files Modified:     23                                        │
└──────────────────────────────────────────────────────────────┘
```

## File Lock System (Conflict Prevention)

### How It Works

```typescript
// When agent requests a task
async function getNextTask(agentId: string) {
  const task = findNextTask(agentId);
  
  if (task) {
    // Get files this task will modify
    const filesToModify = task.context.files || [];
    
    // Check if any files are locked by other agents
    const lockedFiles = await checkFileLocks(filesToModify);
    
    if (lockedFiles.length > 0) {
      // Files are locked - can't assign this task yet
      return {
        type: "wait",
        message: `Waiting for files: ${lockedFiles.join(', ')}`,
        reason: "file_conflict"
      };
    }
    
    // Lock files for this agent
    await lockFiles(filesToModify, agentId, task.id);
    
    return {
      type: "work",
      task: task,
      locked_files: filesToModify
    };
  }
  
  return { type: "wait" };
}

// When agent completes task
async function completeTask(taskId: string, agentId: string) {
  const task = await getTask(taskId);
  
  // Release file locks
  await releaseFileLocks(task.locked_files, agentId);
  
  // Update task status
  await updateTaskStatus(taskId, "completed");
}
```

### File Lock Schema

```sql
CREATE TABLE file_locks (
  id TEXT PRIMARY KEY,
  file_path TEXT NOT NULL,
  agent_id TEXT NOT NULL,
  task_id TEXT NOT NULL,
  locked_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  expires_at TIMESTAMP,
  released_at TIMESTAMP,
  status TEXT DEFAULT 'active' -- active, released, expired
);

CREATE INDEX idx_file_locks_path ON file_locks(file_path, status);
CREATE INDEX idx_file_locks_agent ON file_locks(agent_id, status);
```

### File Lock UI Component

```typescript
// React component showing locked files
interface FileLock {
  file: string;
  agent: string;
  task: string;
  duration: number;
}

function FileLocksList({ locks }: { locks: FileLock[] }) {
  return (
    <div className="file-locks">
      <h3>File Locks ({locks.length})</h3>
      {locks.map(lock => (
        <div key={lock.file} className="lock-item">
          <span className="icon">🔒</span>
          <span className="file">{lock.file}</span>
          <span className="agent">by {lock.agent}</span>
          <span className="duration">{formatDuration(lock.duration)}</span>
          {lock.duration > 1800 && (
            <button onClick={() => forceRelease(lock)}>
              Force Release
            </button>
          )}
        </div>
      ))}
    </div>
  );
}
```

## Git Strategy (Conflict Prevention)

### Branch-Per-Agent Strategy

```typescript
// Each agent works on their own branch
class GitManager {
  async assignTask(agent: Agent, task: Task) {
    const branchName = `${agent.role}/${task.id}-${slugify(task.title)}`;
    
    // Create branch from develop/main
    await git.checkoutBranch(branchName, 'develop');
    
    // Agent works on this branch
    task.branch = branchName;
    
    return {
      branch: branchName,
      instructions: `Work on branch: ${branchName}`
    };
  }
  
  async completeTask(task: Task) {
    // Agent commits changes
    await git.add('.');
    await git.commit(`[${task.id}] ${task.title}`);
    
    // Push branch
    await git.push('origin', task.branch);
    
    // Create PR/merge request (optional)
    if (config.git.auto_pr) {
      await createPullRequest({
        from: task.branch,
        to: 'develop',
        title: task.title,
        body: task.results.summary
      });
    }
  }
}
```

### Merge Conflict Detection

```typescript
// Before assigning task, check for potential conflicts
async function checkMergeConflicts(task: Task) {
  const filesToModify = task.context.files;
  
  // Check if these files have been modified in develop since branch creation
  const conflicts = await git.checkConflicts(
    task.branch,
    'develop',
    filesToModify
  );
  
  if (conflicts.length > 0) {
    return {
      has_conflicts: true,
      conflicting_files: conflicts,
      action: "rebase_required"
    };
  }
  
  return { has_conflicts: false };
}
```

## MCP Tools (Enhanced)

### 1. `register_agent`
(Same as before)

### 2. `get_next_task` (Enhanced with conflict checking)

```typescript
{
  name: "get_next_task",
  description: "Get next task with conflict prevention",
  inputSchema: {
    type: "object",
    properties: {
      agent_id: { type: "string" }
    }
  }
}

// Response includes conflict info
{
  "task_id": "task_042",
  "type": "work",
  "title": "Fix login bug",
  "branch": "build/task_042-fix-login-bug",
  "locked_files": ["src/auth/auth.ts"],
  "git_strategy": {
    "branch": "build/task_042-fix-login-bug",
    "base": "develop",
    "instructions": "Checkout branch build/task_042-fix-login-bug before starting"
  }
}
```

### 3. `lock_files`

```typescript
{
  name: "lock_files",
  description: "Lock files before modifying them",
  inputSchema: {
    type: "object",
    properties: {
      agent_id: { type: "string" },
      task_id: { type: "string" },
      files: {
        type: "array",
        items: { type: "string" }
      }
    }
  }
}

// Response
{
  "success": true,
  "locked_files": ["src/auth/auth.ts", "src/auth/user.test.ts"],
  "lock_ids": ["lock_001", "lock_002"],
  "expires_at": "2024-11-21T18:30:00Z"
}

// Or if files are already locked
{
  "success": false,
  "reason": "file_locked",
  "locked_by": {
    "agent": "builder_001",
    "task": "task_041",
    "files": ["src/auth/auth.ts"]
  }
}
```

### 4. `release_files`

```typescript
{
  name: "release_files",
  description: "Release locked files after completing work",
  inputSchema: {
    type: "object",
    properties: {
      agent_id: { type: "string" },
      lock_ids: {
        type: "array",
        items: { type: "string" }
      }
    }
  }
}
```

### 5. `check_file_status`

```typescript
{
  name: "check_file_status",
  description: "Check if files can be safely modified",
  inputSchema: {
    type: "object",
    properties: {
      files: {
        type: "array",
        items: { type: "string" }
      }
    }
  }
}

// Response
{
  "files": [
    {
      "path": "src/auth/auth.ts",
      "status": "locked",
      "locked_by": "builder_001",
      "since": "2024-11-21T17:15:00Z"
    },
    {
      "path": "src/utils/helper.ts",
      "status": "available"
    }
  ]
}
```

## Implementation Plan

### Phase 1: Core MCP Server (Week 1)
- [ ] Project configuration loader
- [ ] Task queue management
- [ ] Agent registration and heartbeat
- [ ] Basic MCP tools
- [ ] SQLite database
- [ ] Wait-loop pattern

### Phase 2: Conflict Prevention (Week 2)
- [ ] File lock system
- [ ] Git branch management
- [ ] Conflict detection
- [ ] Lock timeout handling
- [ ] Force release mechanism

### Phase 3: Web UI (Week 2-3)
- [ ] React/Next.js setup
- [ ] Dashboard with agent cards
- [ ] Real-time updates (WebSocket)
- [ ] Agent detail view
- [ ] Task list/history
- [ ] File lock visualization
- [ ] Activity timeline

### Phase 4: Polish & Distribution (Week 3-4)
- [ ] CLI for easy setup
- [ ] Project templates
- [ ] Documentation
- [ ] Example projects
- [ ] npm package
- [ ] Docker image

## Project Structure

```
mado/
├── packages/
│   ├── server/              # MCP server + Web API
│   │   ├── src/
│   │   │   ├── mcp/         # MCP tools
│   │   │   ├── api/         # REST API
│   │   │   ├── ws/          # WebSocket
│   │   │   ├── core/
│   │   │   │   ├── task-queue.ts
│   │   │   │   ├── file-lock.ts
│   │   │   │   ├── git-manager.ts
│   │   │   │   └── agent-manager.ts
│   │   │   ├── db/
│   │   │   │   ├── schema.sql
│   │   │   │   └── client.ts
│   │   │   └── index.ts
│   │   ├── package.json
│   │   └── tsconfig.json
│   │
│   ├── web/                 # React web UI
│   │   ├── src/
│   │   │   ├── components/
│   │   │   │   ├── AgentCard.tsx
│   │   │   │   ├── TaskList.tsx
│   │   │   │   ├── FileLockList.tsx
│   │   │   │   └── ActivityTimeline.tsx
│   │   │   ├── pages/
│   │   │   │   ├── dashboard.tsx
│   │   │   │   └── agent/[id].tsx
│   │   │   ├── hooks/
│   │   │   │   └── useWebSocket.ts
│   │   │   └── App.tsx
│   │   ├── package.json
│   │   └── next.config.js
│   │
│   └── cli/                 # CLI tool
│       ├── src/
│       │   ├── commands/
│       │   │   ├── init.ts
│       │   │   ├── start.ts
│       │   │   ├── agent.ts
│       │   │   └── config.ts
│       │   └── index.ts
│       └── package.json
│
├── templates/               # Project templates
│   ├── typescript/
│   ├── python/
│   ├── go/
│   └── fullstack/
│
├── docs/
│   ├── getting-started.md
│   ├── configuration.md
│   ├── agent-prompts.md
│   └── api-reference.md
│
├── examples/
│   ├── basic-todo-app/
│   └── api-development/
│
├── package.json
├── lerna.json
├── README.md
└── LICENSE
```

## Getting Started (User Experience)

### 1. Install MADO

```bash
npm install -g mado
# or
npx mado init
```

### 2. Initialize in Your Project

```bash
cd your-project
mado init

# Interactive prompts:
# ? Project name: My Awesome Project
# ? Technologies: [x] TypeScript [ ] Python [x] React
# ? Number of agents: 4
# ? Enable file locking: Yes
# ? Git strategy: branch-per-agent
```

This creates `mado.config.yaml` in your project.

### 3. Start the Server

```bash
mado start

# Output:
# ✓ MCP Server running on stdio
# ✓ Web UI running on http://localhost:3000
# ✓ WebSocket server running on ws://localhost:3000
# 
# Next steps:
# 1. Open http://localhost:3000 in browser
# 2. Start agents with: mado agent start <role>
```

### 4. Start Agents

```bash
# Terminal 1: Start architect
mado agent start architect

# Terminal 2: Start builder
mado agent start builder

# Or let agents self-register when starting Claude Code
# Just use the initialization prompt provided
```

### 5. Monitor via Web UI

Open http://localhost:3000 and watch agents work!

## Distribution

### NPM Package

```json
{
  "name": "mado",
  "version": "1.0.0",
  "description": "Multi-Agent Development Orchestrator",
  "bin": {
    "mado": "./dist/cli/index.js"
  },
  "keywords": [
    "ai",
    "agents",
    "orchestration",
    "claude",
    "development"
  ]
}
```

### Docker

```dockerfile
FROM node:20-alpine

WORKDIR /app

# Install dependencies
COPY package*.json ./
RUN npm ci --production

# Copy source
COPY dist/ ./dist/

# Expose ports
EXPOSE 3000

CMD ["npm", "start"]
```

```bash
# User runs:
docker run -v $(pwd):/workspace -p 3000:3000 mado/mado:latest
```

## Security Considerations

1. **File Access**: MADO only operates within project root
2. **Git Safety**: Never force push, respect protected branches
3. **Lock Timeouts**: Prevent agents from holding locks forever
4. **Agent Isolation**: Each agent has separate workspace/branch
5. **Web UI Auth**: Optional authentication for web dashboard

## Next Steps

Should I:
1. **Build the full prototype** (~2 weeks)
2. **Start with core MCP server** (1 week) - functional but no UI
3. **Create detailed specs first** - then you can build or delegate

This would be a genuinely useful open-source tool for anyone doing AI-assisted development!
