import Database from 'better-sqlite3';
import { Agent, AgentRole, AgentStatus } from '../types/index.js';

export class AgentManager {
  constructor(private db: Database.Database) {}

  /**
   * Register a new agent
   */
  registerAgent(params: {
    role: AgentRole;
    capabilities?: string[];
    config?: Record<string, any>;
  }): Agent {
    const id = `${params.role}_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
    const now = new Date().toISOString();

    this.db
      .prepare(`
        INSERT INTO agents (
          id, role, capabilities, status, config, registered_at, last_heartbeat
        ) VALUES (?, ?, ?, ?, ?, ?, ?)
      `)
      .run(
        id,
        params.role,
        JSON.stringify(params.capabilities || []),
        'idle',
        JSON.stringify(params.config || {}),
        now,
        now
      );

    // Log registration
    this.db
      .prepare(`
        INSERT INTO activity_log (agent_id, event_type, details, level)
        VALUES (?, ?, ?, ?)
      `)
      .run(
        id,
        'agent_registered',
        JSON.stringify({ role: params.role, capabilities: params.capabilities }),
        'info'
      );

    return this.getAgent(id)!;
  }

  /**
   * Get agent by ID
   */
  getAgent(agentId: string): Agent | null {
    const row = this.db
      .prepare('SELECT * FROM agents WHERE id = ?')
      .get(agentId);

    if (!row) return null;

    return this.parseAgent(row as any);
  }

  /**
   * Update agent heartbeat
   */
  updateHeartbeat(agentId: string): void {
    const now = new Date().toISOString();

    this.db
      .prepare(`
        UPDATE agents
        SET last_heartbeat = ?
        WHERE id = ?
      `)
      .run(now, agentId);
  }

  /**
   * Update agent status
   */
  updateStatus(agentId: string, status: AgentStatus): void {
    const now = new Date().toISOString();

    this.db
      .prepare(`
        UPDATE agents
        SET status = ?,
            last_heartbeat = ?
        WHERE id = ?
      `)
      .run(status, now, agentId);
  }

  /**
   * List all agents
   */
  listAgents(filters?: {
    status?: AgentStatus;
    role?: AgentRole;
  }): Agent[] {
    let sql = 'SELECT * FROM agents WHERE 1=1';
    const params: any[] = [];

    if (filters?.status) {
      sql += ' AND status = ?';
      params.push(filters.status);
    }

    if (filters?.role) {
      sql += ' AND role = ?';
      params.push(filters.role);
    }

    sql += ' ORDER BY registered_at DESC';

    const rows = this.db.prepare(sql).all(...params);

    return rows.map((row: any) => this.parseAgent(row));
  }

  /**
   * Mark agents as offline if no heartbeat for N seconds
   */
  markStaleAgentsOffline(timeoutSeconds: number = 300): number {
    const cutoff = new Date(Date.now() - timeoutSeconds * 1000).toISOString();

    const result = this.db
      .prepare(`
        UPDATE agents
        SET status = 'offline'
        WHERE last_heartbeat < ?
          AND status != 'offline'
      `)
      .run(cutoff);

    return result.changes;
  }

  /**
   * Get agent statistics
   */
  getAgentStats(agentId: string): {
    tasks_completed: number;
    tasks_failed: number;
    total_time: number;
    avg_task_time: number;
  } {
    const stats = this.db
      .prepare(`
        SELECT
          COUNT(CASE WHEN status = 'completed' THEN 1 END) as tasks_completed,
          COUNT(CASE WHEN status = 'failed' THEN 1 END) as tasks_failed,
          SUM(COALESCE(actual_duration, 0)) as total_time,
          AVG(CASE WHEN status = 'completed' THEN actual_duration END) as avg_task_time
        FROM tasks
        WHERE assigned_to_agent = ?
      `)
      .get(agentId) as any;

    return {
      tasks_completed: stats.tasks_completed || 0,
      tasks_failed: stats.tasks_failed || 0,
      total_time: stats.total_time || 0,
      avg_task_time: stats.avg_task_time || 0
    };
  }

  private parseAgent(row: any): Agent {
    return {
      ...row,
      capabilities: row.capabilities ? JSON.parse(row.capabilities) : [],
      config: row.config ? JSON.parse(row.config) : {}
    };
  }
}
