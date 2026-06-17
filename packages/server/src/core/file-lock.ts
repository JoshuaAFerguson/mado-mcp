import Database from 'better-sqlite3';
import { FileLock } from '../types/index.js';

export class FileLockManager {
  constructor(
    private db: Database.Database,
    private maxLockDuration: number = 1800 // 30 minutes default
  ) {}

  /**
   * Lock files for agent
   */
  lockFiles(
    files: string[],
    agentId: string,
    taskId: string
  ): { success: boolean; locks?: string[]; error?: string; locked_by?: string } {
    // Check if any files are already locked by other agents
    const placeholders = files.map(() => '?').join(',');
    const lockedByOthers = this.db
      .prepare(`
        SELECT file_path, agent_id
        FROM file_locks
        WHERE status = 'active'
          AND agent_id != ?
          AND file_path IN (${placeholders})
      `)
      .all(agentId, ...files) as any[];

    if (lockedByOthers.length > 0) {
      return {
        success: false,
        error: `Files already locked: ${lockedByOthers.map(l => l.file_path).join(', ')}`,
        locked_by: lockedByOthers[0].agent_id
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

    // Log activity
    this.db
      .prepare(`
        INSERT INTO activity_log (agent_id, task_id, event_type, details)
        VALUES (?, ?, ?, ?)
      `)
      .run(
        agentId,
        taskId,
        'files_locked',
        JSON.stringify({ files, lock_ids: lockIds })
      );

    return {
      success: true,
      locks: lockIds
    };
  }

  /**
   * Release locks
   */
  releaseFiles(lockIds: string[], agentId: string): void {
    const now = new Date().toISOString();
    const placeholders = lockIds.map(() => '?').join(',');

    this.db
      .prepare(`
        UPDATE file_locks
        SET status = 'released',
            released_at = ?
        WHERE id IN (${placeholders})
          AND agent_id = ?
      `)
      .run(now, ...lockIds, agentId);

    // Log activity
    this.db
      .prepare(`
        INSERT INTO activity_log (agent_id, event_type, details)
        VALUES (?, ?, ?)
      `)
      .run(
        agentId,
        'files_released',
        JSON.stringify({ lock_ids: lockIds })
      );
  }

  /**
   * Release all locks for a task
   */
  releaseTaskLocks(taskId: string): number {
    const now = new Date().toISOString();

    const result = this.db
      .prepare(`
        UPDATE file_locks
        SET status = 'released',
            released_at = ?
        WHERE task_id = ?
          AND status = 'active'
      `)
      .run(now, taskId);

    return result.changes;
  }

  /**
   * Check file status
   */
  checkFiles(files: string[]): Array<{
    file: string;
    status: 'available' | 'locked';
    locked_by?: string;
    since?: string;
    task_id?: string;
  }> {
    const results = [];

    for (const file of files) {
      const lock = this.db
        .prepare(`
          SELECT agent_id, locked_at, task_id
          FROM file_locks
          WHERE file_path = ?
            AND status = 'active'
        `)
        .get(file) as any;

      if (lock) {
        results.push({
          file,
          status: 'locked' as const,
          locked_by: lock.agent_id,
          since: lock.locked_at,
          task_id: lock.task_id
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
  cleanupExpiredLocks(): number {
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

    if (result.changes > 0) {
      this.db
        .prepare(`
          INSERT INTO activity_log (event_type, details, level)
          VALUES (?, ?, ?)
        `)
        .run(
          'locks_expired',
          JSON.stringify({ count: result.changes }),
          'warning'
        );
    }

    return result.changes;
  }

  /**
   * Force release locks (admin operation)
   */
  forceReleaseLocks(lockIds: string[], reason: string): number {
    const now = new Date().toISOString();
    const placeholders = lockIds.map(() => '?').join(',');

    const result = this.db
      .prepare(`
        UPDATE file_locks
        SET status = 'force_released',
            released_at = ?,
            reason = ?
        WHERE id IN (${placeholders})
          AND status = 'active'
      `)
      .run(now, reason, ...lockIds);

    return result.changes;
  }

  /**
   * Get all active locks
   */
  getActiveLocks(): Array<{
    file: string;
    agent: string;
    task: string;
    duration: number;
    expires_in: number;
  }> {
    const locks = this.db
      .prepare(`
        SELECT
          fl.file_path,
          fl.agent_id,
          fl.task_id,
          fl.locked_at,
          fl.expires_at,
          a.role as agent_role
        FROM file_locks fl
        LEFT JOIN agents a ON a.id = fl.agent_id
        WHERE fl.status = 'active'
        ORDER BY fl.locked_at DESC
      `)
      .all() as any[];

    const now = Date.now();

    return locks.map(lock => ({
      file: lock.file_path,
      agent: `${lock.agent_role}`,
      task: lock.task_id,
      duration: Math.floor(
        (now - new Date(lock.locked_at).getTime()) / 1000
      ),
      expires_in: Math.floor(
        (new Date(lock.expires_at).getTime() - now) / 1000
      )
    }));
  }

  /**
   * Get locks for specific agent
   */
  getAgentLocks(agentId: string): FileLock[] {
    const rows = this.db
      .prepare(`
        SELECT * FROM file_locks
        WHERE agent_id = ?
          AND status = 'active'
        ORDER BY locked_at DESC
      `)
      .all(agentId);

    return rows.map((row: any) => this.parseLock(row));
  }

  private parseLock(row: any): FileLock {
    return {
      ...row
    };
  }
}
