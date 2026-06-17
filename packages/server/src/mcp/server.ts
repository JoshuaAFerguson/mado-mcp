import { Server } from '@modelcontextprotocol/sdk/server/index.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import {
  CallToolRequestSchema,
  ListToolsRequestSchema,
  Tool
} from '@modelcontextprotocol/sdk/types.js';
import { DatabaseClient } from '../db/client.js';
import { TaskQueueManager } from '../core/task-queue.js';
import { AgentManager } from '../core/agent-manager.js';
import { FileLockManager } from '../core/file-lock.js';
import { GitManager } from '../core/git-manager.js';
import { loadConfig } from '../config/loader.js';
import { Config } from '../types/index.js';
import { join } from 'path';
import { mkdirSync, existsSync } from 'fs';

export class MADOServer {
  private server: Server;
  private dbClient: DatabaseClient;
  private taskQueue: TaskQueueManager;
  private agentManager: AgentManager;
  private fileLock: FileLockManager;
  private gitManager: GitManager;
  private config: Config;

  constructor(projectRoot: string) {
    this.config = loadConfig(projectRoot);

    // Ensure .mado directory exists
    const madoDir = join(projectRoot, '.mado');
    if (!existsSync(madoDir)) {
      mkdirSync(madoDir, { recursive: true });
    }

    // Initialize database
    const dbPath = join(madoDir, 'mado.db');
    this.dbClient = new DatabaseClient(dbPath);
    const db = this.dbClient.getDatabase();

    // Initialize managers
    this.taskQueue = new TaskQueueManager(db);
    this.agentManager = new AgentManager(db);
    this.fileLock = new FileLockManager(
      db,
      this.config.file_locks.max_lock_duration
    );
    this.gitManager = new GitManager(db, projectRoot, this.config.git);

    // Initialize MCP server
    this.server = new Server(
      {
        name: 'mado-mcp',
        version: '0.1.0'
      },
      {
        capabilities: {
          tools: {}
        }
      }
    );

    this.setupHandlers();
  }

  private setupHandlers(): void {
    // List available tools
    this.server.setRequestHandler(ListToolsRequestSchema, async () => {
      return {
        tools: this.getTools()
      };
    });

    // Handle tool calls
    this.server.setRequestHandler(CallToolRequestSchema, async (request) => {
      const { name, arguments: args } = request.params;

      try {
        let result;

        switch (name) {
          case 'register_agent':
            result = await this.handleRegisterAgent(args);
            break;
          case 'get_next_task':
            result = await this.handleGetNextTask(args);
            break;
          case 'complete_task':
            result = await this.handleCompleteTask(args);
            break;
          case 'fail_task':
            result = await this.handleFailTask(args);
            break;
          case 'create_task':
            result = await this.handleCreateTask(args);
            break;
          case 'lock_files':
            result = await this.handleLockFiles(args);
            break;
          case 'release_files':
            result = await this.handleReleaseFiles(args);
            break;
          case 'check_file_status':
            result = await this.handleCheckFileStatus(args);
            break;
          case 'list_tasks':
            result = await this.handleListTasks(args);
            break;
          case 'get_agent_status':
            result = await this.handleGetAgentStatus(args);
            break;
          case 'send_message':
            result = await this.handleSendMessage(args);
            break;
          case 'get_messages':
            result = await this.handleGetMessages(args);
            break;
          default:
            throw new Error(`Unknown tool: ${name}`);
        }

        return {
          content: [
            {
              type: 'text',
              text: JSON.stringify(result, null, 2)
            }
          ]
        };
      } catch (error) {
        return {
          content: [
            {
              type: 'text',
              text: JSON.stringify({
                error: error instanceof Error ? error.message : String(error)
              })
            }
          ],
          isError: true
        };
      }
    });
  }

  private getTools(): Tool[] {
    return [
      {
        name: 'register_agent',
        description: 'Register a new agent with the orchestrator',
        inputSchema: {
          type: 'object',
          properties: {
            role: {
              type: 'string',
              enum: ['architect', 'builder', 'validator', 'scribe'],
              description: 'Agent role'
            },
            capabilities: {
              type: 'array',
              items: { type: 'string' },
              description: 'Agent capabilities'
            }
          },
          required: ['role']
        }
      },
      {
        name: 'get_next_task',
        description: 'Get the next task for the agent. Returns a work task or a wait task.',
        inputSchema: {
          type: 'object',
          properties: {
            agent_id: {
              type: 'string',
              description: 'Agent ID from registration'
            }
          },
          required: ['agent_id']
        }
      },
      {
        name: 'complete_task',
        description: 'Mark a task as completed with results',
        inputSchema: {
          type: 'object',
          properties: {
            agent_id: { type: 'string' },
            task_id: { type: 'string' },
            results: {
              type: 'object',
              properties: {
                summary: { type: 'string' },
                files_changed: {
                  type: 'array',
                  items: { type: 'string' }
                },
                findings: {
                  type: 'array',
                  items: { type: 'string' }
                }
              }
            }
          },
          required: ['agent_id', 'task_id', 'results']
        }
      },
      {
        name: 'fail_task',
        description: 'Mark a task as failed with reason',
        inputSchema: {
          type: 'object',
          properties: {
            agent_id: { type: 'string' },
            task_id: { type: 'string' },
            reason: { type: 'string' }
          },
          required: ['agent_id', 'task_id', 'reason']
        }
      },
      {
        name: 'create_task',
        description: 'Create a new task (typically used by Architect)',
        inputSchema: {
          type: 'object',
          properties: {
            agent_id: { type: 'string' },
            type: {
              type: 'string',
              enum: ['audit', 'feature', 'bugfix', 'test', 'documentation']
            },
            title: { type: 'string' },
            description: { type: 'string' },
            assigned_to_role: {
              type: 'string',
              enum: ['architect', 'builder', 'validator', 'scribe']
            },
            priority: {
              type: 'string',
              enum: ['P0', 'P1', 'P2', 'P3']
            },
            context: {
              type: 'object',
              description: 'Additional context (files, commands, etc.)'
            },
            dependencies: {
              type: 'array',
              items: { type: 'string' },
              description: 'Task IDs this task depends on'
            }
          },
          required: ['agent_id', 'type', 'title', 'assigned_to_role']
        }
      },
      {
        name: 'lock_files',
        description: 'Lock files before modifying them',
        inputSchema: {
          type: 'object',
          properties: {
            agent_id: { type: 'string' },
            task_id: { type: 'string' },
            files: {
              type: 'array',
              items: { type: 'string' },
              description: 'File paths to lock'
            }
          },
          required: ['agent_id', 'task_id', 'files']
        }
      },
      {
        name: 'release_files',
        description: 'Release locked files',
        inputSchema: {
          type: 'object',
          properties: {
            agent_id: { type: 'string' },
            lock_ids: {
              type: 'array',
              items: { type: 'string' }
            }
          },
          required: ['agent_id', 'lock_ids']
        }
      },
      {
        name: 'check_file_status',
        description: 'Check if files are available or locked',
        inputSchema: {
          type: 'object',
          properties: {
            files: {
              type: 'array',
              items: { type: 'string' }
            }
          },
          required: ['files']
        }
      },
      {
        name: 'list_tasks',
        description: 'List tasks with optional filters',
        inputSchema: {
          type: 'object',
          properties: {
            status: {
              type: 'string',
              enum: ['pending', 'in_progress', 'completed', 'failed', 'blocked']
            },
            role: {
              type: 'string',
              enum: ['architect', 'builder', 'validator', 'scribe']
            },
            limit: { type: 'number' }
          }
        }
      },
      {
        name: 'get_agent_status',
        description: 'Get current status and statistics for an agent',
        inputSchema: {
          type: 'object',
          properties: {
            agent_id: { type: 'string' }
          },
          required: ['agent_id']
        }
      },
      {
        name: 'send_message',
        description: 'Send a message to another agent role',
        inputSchema: {
          type: 'object',
          properties: {
            from_agent_id: { type: 'string' },
            to_role: {
              type: 'string',
              enum: ['architect', 'builder', 'validator', 'scribe']
            },
            message_type: {
              type: 'string',
              enum: ['request_help', 'info', 'question', 'alert']
            },
            subject: { type: 'string' },
            content: { type: 'string' }
          },
          required: ['from_agent_id', 'to_role', 'message_type', 'subject', 'content']
        }
      },
      {
        name: 'get_messages',
        description: 'Get messages for an agent role',
        inputSchema: {
          type: 'object',
          properties: {
            agent_id: { type: 'string' },
            role: {
              type: 'string',
              enum: ['architect', 'builder', 'validator', 'scribe']
            },
            unread_only: { type: 'boolean' }
          },
          required: ['agent_id', 'role']
        }
      }
    ];
  }

  private async handleRegisterAgent(args: any) {
    const agent = this.agentManager.registerAgent({
      role: args.role,
      capabilities: args.capabilities || [],
      config: {}
    });

    return {
      success: true,
      agent_id: agent.id,
      role: agent.role,
      mission: this.config.mission || null,
      project: {
        name: this.config.project.name,
        description: this.config.project.description
      },
      polling_interval: this.config.agents[args.role]?.polling_interval || 300
    };
  }

  private async handleGetNextTask(args: any) {
    // Update heartbeat
    this.agentManager.updateHeartbeat(args.agent_id);

    // Clean up expired locks
    this.fileLock.cleanupExpiredLocks();

    // Get agent
    const agent = this.agentManager.getAgent(args.agent_id);
    if (!agent) {
      throw new Error('Agent not found');
    }

    // Try to get next task
    const task = this.taskQueue.getNextTask(args.agent_id, agent.role);

    if (!task) {
      // No work available - return wait task
      const waitSeconds = this.config.agents[agent.role]?.polling_interval || 300;
      return {
        type: 'wait',
        wait_seconds: waitSeconds,
        instruction: `No tasks available. Wait ${waitSeconds} seconds and call get_next_task() again.`
      };
    }

    // Check if files are locked
    if (task.context?.files && task.context.files.length > 0) {
      const fileStatus = this.fileLock.checkFiles(task.context.files);
      const lockedFiles = fileStatus.filter(f => f.status === 'locked');

      if (lockedFiles.length > 0) {
        // Files are locked - return wait task
        const waitSeconds = 60; // Check again in 1 minute
        return {
          type: 'wait',
          wait_seconds: waitSeconds,
          instruction: `Files locked by another agent: ${lockedFiles.map(f => f.file).join(', ')}. Wait ${waitSeconds} seconds and try again.`,
          reason: 'file_conflict',
          locked_files: lockedFiles
        };
      }

      // Lock files for this task
      const lockResult = this.fileLock.lockFiles(
        task.context.files,
        args.agent_id,
        task.id
      );

      if (!lockResult.success) {
        const waitSeconds = 60;
        return {
          type: 'wait',
          wait_seconds: waitSeconds,
          instruction: `Failed to lock files: ${lockResult.error}. Wait ${waitSeconds} seconds and try again.`,
          reason: 'file_conflict'
        };
      }
    }

    // Assign task
    this.taskQueue.assignTask(task.id, args.agent_id);

    // Create git branch if enabled
    let branchName = null;
    if (this.config.git.enabled) {
      try {
        branchName = await this.gitManager.createTaskBranch(
          agent.role,
          task.id,
          task.title
        );
      } catch (error) {
        console.error('Failed to create git branch:', error);
      }
    }

    return {
      type: 'work',
      task_id: task.id,
      task_type: task.type,
      title: task.title,
      description: task.description,
      priority: task.priority,
      context: task.context,
      branch: branchName,
      locked_files: task.context?.files || []
    };
  }

  private async handleCompleteTask(args: any) {
    // Release file locks
    const task = this.taskQueue.getTask(args.task_id);
    if (task) {
      this.fileLock.releaseTaskLocks(args.task_id);
    }

    // Complete task
    this.taskQueue.completeTask(
      args.task_id,
      args.agent_id,
      args.results
    );

    return {
      success: true,
      message: 'Task completed successfully'
    };
  }

  private async handleFailTask(args: any) {
    // Release file locks
    this.fileLock.releaseTaskLocks(args.task_id);

    // Fail task
    this.taskQueue.failTask(
      args.task_id,
      args.agent_id,
      args.reason
    );

    return {
      success: true,
      message: 'Task marked as failed'
    };
  }

  private async handleCreateTask(args: any) {
    const taskId = this.taskQueue.createTask({
      type: args.type,
      title: args.title,
      description: args.description,
      created_by: args.agent_id,
      assigned_to_role: args.assigned_to_role,
      priority: args.priority || 'P1',
      context: args.context || {},
      dependencies: args.dependencies || []
    });

    return {
      success: true,
      task_id: taskId
    };
  }

  private async handleLockFiles(args: any) {
    const result = this.fileLock.lockFiles(
      args.files,
      args.agent_id,
      args.task_id
    );

    return result;
  }

  private async handleReleaseFiles(args: any) {
    this.fileLock.releaseFiles(args.lock_ids, args.agent_id);

    return {
      success: true,
      message: 'Files released'
    };
  }

  private async handleCheckFileStatus(args: any) {
    const status = this.fileLock.checkFiles(args.files);

    return {
      files: status
    };
  }

  private async handleListTasks(args: any) {
    const tasks = this.taskQueue.listTasks({
      status: args.status,
      role: args.role,
      limit: args.limit
    });

    return {
      tasks
    };
  }

  private async handleGetAgentStatus(args: any) {
    const agent = this.agentManager.getAgent(args.agent_id);
    if (!agent) {
      throw new Error('Agent not found');
    }

    const stats = this.agentManager.getAgentStats(args.agent_id);
    const locks = this.fileLock.getAgentLocks(args.agent_id);

    return {
      agent,
      stats,
      active_locks: locks
    };
  }

  private async handleSendMessage(args: any) {
    const id = `msg_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
    const db = this.dbClient.getDatabase();

    db.prepare(`
      INSERT INTO messages (id, from_agent, to_role, message_type, subject, content)
      VALUES (?, ?, ?, ?, ?, ?)
    `).run(
      id,
      args.from_agent_id,
      args.to_role,
      args.message_type,
      args.subject,
      args.content
    );

    return {
      success: true,
      message_id: id
    };
  }

  private async handleGetMessages(args: any) {
    const db = this.dbClient.getDatabase();

    let sql = `
      SELECT * FROM messages
      WHERE to_role = ?
    `;
    const params: any[] = [args.role];

    if (args.unread_only) {
      sql += ' AND read_at IS NULL';
    }

    sql += ' ORDER BY created_at DESC LIMIT 20';

    const messages = db.prepare(sql).all(...params);

    return {
      messages
    };
  }

  async start(): Promise<void> {
    const transport = new StdioServerTransport();
    await this.server.connect(transport);

    console.error('MADO-MCP server running');
    console.error(`Project: ${this.config.project.name}`);
    console.error(`Agents configured: ${Object.keys(this.config.agents).join(', ')}`);
  }

  async stop(): Promise<void> {
    this.dbClient.close();
  }
}
