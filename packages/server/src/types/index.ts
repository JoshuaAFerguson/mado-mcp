/**
 * Core type definitions for MADO
 */

export type AgentRole = 'architect' | 'builder' | 'validator' | 'scribe';

export type AgentStatus = 'idle' | 'working' | 'blocked' | 'offline';

export type TaskType = 'audit' | 'feature' | 'bugfix' | 'test' | 'documentation';

export type TaskStatus = 'pending' | 'in_progress' | 'review' | 'completed' | 'failed' | 'blocked';

export type TaskPriority = 'P0' | 'P1' | 'P2' | 'P3';

export type FileLockStatus = 'active' | 'released' | 'expired' | 'force_released';

export interface Agent {
  id: string;
  role: AgentRole;
  capabilities: string[];
  status: AgentStatus;
  current_task_id: string | null;
  registered_at: string;
  last_heartbeat: string;
  config: Record<string, any>;
}

export interface Task {
  id: string;
  type: TaskType;
  title: string;
  description: string;
  created_by: string;
  assigned_to_role: AgentRole | null;
  assigned_to_agent: string | null;
  status: TaskStatus;
  priority: TaskPriority;
  dependencies: string[];
  context: Record<string, any>;
  branch_name: string | null;
  locked_files: string[];
  results: Record<string, any> | null;
  created_at: string;
  started_at: string | null;
  completed_at: string | null;
  estimated_duration: number | null;
  actual_duration: number | null;
}

export interface FileLock {
  id: string;
  file_path: string;
  agent_id: string;
  task_id: string;
  locked_at: string;
  expires_at: string;
  released_at: string | null;
  status: FileLockStatus;
  reason: string | null;
}

export interface ActivityLog {
  id: number;
  timestamp: string;
  agent_id: string | null;
  task_id: string | null;
  event_type: string;
  details: Record<string, any>;
  level: 'info' | 'warning' | 'error';
}

export interface Message {
  id: string;
  from_agent: string;
  to_role: AgentRole | null;
  message_type: 'request_help' | 'info' | 'question' | 'alert';
  subject: string;
  content: string;
  created_at: string;
  read_at: string | null;
  replied_to: string | null;
}

export interface GitBranch {
  branch_name: string;
  agent_id: string;
  task_id: string;
  base_branch: string;
  created_at: string;
  merged_at: string | null;
  status: 'active' | 'merged' | 'abandoned';
}

export interface Config {
  project: {
    name: string;
    description: string;
    root: string;
    structure: {
      source_dirs: string[];
      docs_dirs: string[];
      test_dirs: string[];
      config_files: string[];
    };
    technologies: string[];
    commands: {
      test?: string;
      build?: string;
      lint?: string;
    };
  };
  agents: Record<string, {
    role: AgentRole;
    description: string;
    capabilities: string[];
    polling_interval: number;
  }>;
  task_types: Record<string, {
    description: string;
    allowed_agents: AgentRole[];
    creates_tasks?: boolean;
    requires_tests?: boolean;
    priority?: 'high' | 'medium' | 'low';
  }>;
  git: {
    enabled: boolean;
    strategy: 'branch-per-agent' | 'branch-per-task';
    branch_prefix: Record<string, string>;
    protected_branches: string[];
    base_branch?: string;
  };
  file_locks: {
    enabled: boolean;
    max_lock_duration: number;
    auto_release_on_complete: boolean;
    conflict_groups: string[][];
  };
  mission?: {
    title: string;
    description: string;
    goals: string[];
  };
}
