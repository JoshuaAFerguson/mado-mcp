import { simpleGit, SimpleGit } from 'simple-git';
import { Config } from '../types/index.js';
import Database from 'better-sqlite3';

export class GitManager {
  private git: SimpleGit;
  private config: Config['git'];

  constructor(
    private db: Database.Database,
    projectRoot: string,
    config: Config['git']
  ) {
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
    if (!this.config.enabled) {
      throw new Error('Git integration is not enabled');
    }

    const prefix = this.config.branch_prefix[agentRole] || `${agentRole}/`;
    const slug = taskTitle
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .substring(0, 50)
      .replace(/^-+|-+$/g, '');

    const branchName = `${prefix}${taskId}-${slug}`;
    const baseBranch = this.config.base_branch || 'develop';

    // Fetch latest
    await this.git.fetch('origin', baseBranch);

    // Create branch
    await this.git.checkoutBranch(
      branchName,
      `origin/${baseBranch}`
    );

    // Record in database
    this.db
      .prepare(`
        INSERT INTO git_branches (branch_name, agent_id, task_id, base_branch)
        VALUES (?, ?, ?, ?)
      `)
      .run(branchName, '', taskId, baseBranch);

    return branchName;
  }

  /**
   * Commit changes
   */
  async commitChanges(
    taskId: string,
    message: string,
    files?: string[]
  ): Promise<string> {
    if (files && files.length > 0) {
      await this.git.add(files);
    } else {
      await this.git.add('.');
    }

    const result = await this.git.commit(`[${taskId}] ${message}`);
    return result.commit;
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

  /**
   * Switch to branch
   */
  async switchToBranch(branchName: string): Promise<void> {
    await this.git.checkout(branchName);
  }

  /**
   * Merge branch
   */
  async mergeBranch(
    sourceBranch: string,
    targetBranch: string
  ): Promise<void> {
    await this.git.checkout(targetBranch);
    await this.git.merge([sourceBranch]);
  }

  /**
   * Mark branch as merged
   */
  markBranchMerged(branchName: string): void {
    const now = new Date().toISOString();

    this.db
      .prepare(`
        UPDATE git_branches
        SET status = 'merged',
            merged_at = ?
        WHERE branch_name = ?
      `)
      .run(now, branchName);
  }

  /**
   * Get branch info
   */
  getBranchInfo(branchName: string): {
    branch_name: string;
    agent_id: string;
    task_id: string;
    base_branch: string;
    status: string;
  } | null {
    const row = this.db
      .prepare('SELECT * FROM git_branches WHERE branch_name = ?')
      .get(branchName) as any;

    return row || null;
  }

  /**
   * Check if branch is protected
   */
  isProtectedBranch(branchName: string): boolean {
    return this.config.protected_branches.includes(branchName);
  }
}
