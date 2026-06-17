import Database from 'better-sqlite3';
import { Task, TaskStatus, TaskPriority, AgentRole } from '../types/index.js';

export class TaskQueueManager {
  constructor(private db: Database.Database) {}

  /**
   * Find next task for agent based on role and priority
   */
  getNextTask(_agentId: string, role: AgentRole): Task | null {
    // Find highest priority task that:
    // 1. Is pending
    // 2. Matches agent's role
    // 3. Has no unmet dependencies
    // 4. Files are not locked by other agents (checked separately)

    const sql = `
      SELECT t.* FROM tasks t
      WHERE t.assigned_to_role = ?
        AND t.status = 'pending'
        AND NOT EXISTS (
          SELECT 1 FROM tasks dep
          WHERE dep.id IN (
            SELECT value FROM json_each(t.dependencies)
          )
          AND dep.status != 'completed'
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

    const row = this.db.prepare(sql).get(role);

    if (!row) return null;

    return this.parseTask(row as any);
  }

  /**
   * Assign task to agent
   */
  assignTask(taskId: string, agentId: string): void {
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
            current_task_id = ?,
            last_heartbeat = ?
        WHERE id = ?
      `)
      .run(taskId, now, agentId);

    // Log activity
    this.logActivity(agentId, taskId, 'task_started', {
      timestamp: now
    });
  }

  /**
   * Create new task
   */
  createTask(task: {
    type: string;
    title: string;
    description?: string;
    created_by: string;
    assigned_to_role: AgentRole;
    priority?: TaskPriority;
    context?: Record<string, any>;
    dependencies?: string[];
  }): string {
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
        task.description || '',
        task.created_by,
        task.assigned_to_role,
        task.priority || 'P1',
        JSON.stringify(task.context || {}),
        JSON.stringify(task.dependencies || [])
      );

    this.logActivity(task.created_by, id, 'task_created', {
      title: task.title,
      assigned_to: task.assigned_to_role,
      priority: task.priority || 'P1'
    });

    return id;
  }

  /**
   * Complete task
   */
  completeTask(
    taskId: string,
    agentId: string,
    results: Record<string, any>
  ): void {
    const task = this.db
      .prepare('SELECT * FROM tasks WHERE id = ?')
      .get(taskId) as any;

    if (!task) throw new Error(`Task not found: ${taskId}`);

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
            current_task_id = NULL,
            last_heartbeat = ?
        WHERE id = ?
      `)
      .run(now, agentId);

    this.logActivity(agentId, taskId, 'task_completed', {
      duration,
      files_changed: results.files_changed || []
    });
  }

  /**
   * Fail task with reason
   */
  failTask(
    taskId: string,
    agentId: string,
    reason: string
  ): void {
    const now = new Date().toISOString();

    this.db
      .prepare(`
        UPDATE tasks
        SET status = 'failed',
            results = ?
        WHERE id = ?
      `)
      .run(JSON.stringify({ error: reason }), taskId);

    this.db
      .prepare(`
        UPDATE agents
        SET status = 'idle',
            current_task_id = NULL,
            last_heartbeat = ?
        WHERE id = ?
      `)
      .run(now, agentId);

    this.logActivity(agentId, taskId, 'task_failed', {
      reason
    });
  }

  /**
   * Get task by ID
   */
  getTask(taskId: string): Task | null {
    const row = this.db
      .prepare('SELECT * FROM tasks WHERE id = ?')
      .get(taskId);

    if (!row) return null;

    return this.parseTask(row as any);
  }

  /**
   * List tasks with filters
   */
  listTasks(filters?: {
    status?: TaskStatus;
    role?: AgentRole;
    priority?: TaskPriority;
    limit?: number;
  }): Task[] {
    let sql = 'SELECT * FROM tasks WHERE 1=1';
    const params: any[] = [];

    if (filters?.status) {
      sql += ' AND status = ?';
      params.push(filters.status);
    }

    if (filters?.role) {
      sql += ' AND assigned_to_role = ?';
      params.push(filters.role);
    }

    if (filters?.priority) {
      sql += ' AND priority = ?';
      params.push(filters.priority);
    }

    sql += ' ORDER BY created_at DESC';

    if (filters?.limit) {
      sql += ' LIMIT ?';
      params.push(filters.limit);
    }

    const rows = this.db.prepare(sql).all(...params);

    return rows.map((row: any) => this.parseTask(row));
  }

  /**
   * Check if task dependencies are met
   */
  checkDependencies(taskId: string): boolean {
    const task = this.db
      .prepare('SELECT dependencies FROM tasks WHERE id = ?')
      .get(taskId) as any;

    if (!task || !task.dependencies) return true;

    const dependencies = JSON.parse(task.dependencies);
    if (dependencies.length === 0) return true;

    // Check if all dependencies are completed
    const placeholders = dependencies.map(() => '?').join(',');
    const incomplete = this.db
      .prepare(`
        SELECT COUNT(*) as count
        FROM tasks
        WHERE id IN (${placeholders})
          AND status != 'completed'
      `)
      .get(...dependencies) as any;

    return incomplete.count === 0;
  }

  private logActivity(
    agentId: string,
    taskId: string,
    eventType: string,
    details: Record<string, any> = {}
  ): void {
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
