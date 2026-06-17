-- MADO Database Schema
-- SQLite database for multi-agent orchestration

-- Agents table
CREATE TABLE IF NOT EXISTS agents (
  id TEXT PRIMARY KEY,
  role TEXT NOT NULL,
  capabilities TEXT, -- JSON array
  status TEXT DEFAULT 'idle', -- idle, working, blocked, offline
  current_task_id TEXT,
  registered_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  last_heartbeat TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  config TEXT -- JSON object
);

CREATE INDEX IF NOT EXISTS idx_agents_status ON agents(status);
CREATE INDEX IF NOT EXISTS idx_agents_role ON agents(role);

-- Tasks table
CREATE TABLE IF NOT EXISTS tasks (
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

CREATE INDEX IF NOT EXISTS idx_tasks_status ON tasks(status);
CREATE INDEX IF NOT EXISTS idx_tasks_priority ON tasks(priority);
CREATE INDEX IF NOT EXISTS idx_tasks_assigned_role ON tasks(assigned_to_role, status);
CREATE INDEX IF NOT EXISTS idx_tasks_assigned_agent ON tasks(assigned_to_agent);
CREATE INDEX IF NOT EXISTS idx_tasks_created_at ON tasks(created_at DESC);

-- File locks table
CREATE TABLE IF NOT EXISTS file_locks (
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

CREATE INDEX IF NOT EXISTS idx_file_locks_path_status ON file_locks(file_path, status);
CREATE INDEX IF NOT EXISTS idx_file_locks_agent ON file_locks(agent_id, status);
CREATE INDEX IF NOT EXISTS idx_file_locks_task ON file_locks(task_id);

-- Activity log
CREATE TABLE IF NOT EXISTS activity_log (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  timestamp TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  agent_id TEXT,
  task_id TEXT,
  event_type TEXT, -- task_started, task_completed, file_locked, file_released, etc.
  details TEXT, -- JSON
  level TEXT DEFAULT 'info' -- info, warning, error
);

CREATE INDEX IF NOT EXISTS idx_activity_log_timestamp ON activity_log(timestamp DESC);
CREATE INDEX IF NOT EXISTS idx_activity_log_agent ON activity_log(agent_id, timestamp DESC);
CREATE INDEX IF NOT EXISTS idx_activity_log_type ON activity_log(event_type);

-- Project state (key-value store)
CREATE TABLE IF NOT EXISTS project_state (
  key TEXT PRIMARY KEY,
  value TEXT, -- JSON
  updated_by TEXT,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Messages between agents
CREATE TABLE IF NOT EXISTS messages (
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

CREATE INDEX IF NOT EXISTS idx_messages_to_role ON messages(to_role, read_at);
CREATE INDEX IF NOT EXISTS idx_messages_from_agent ON messages(from_agent, created_at DESC);

-- Git branches tracking
CREATE TABLE IF NOT EXISTS git_branches (
  branch_name TEXT PRIMARY KEY,
  agent_id TEXT,
  task_id TEXT,
  base_branch TEXT DEFAULT 'develop',
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  merged_at TIMESTAMP,
  status TEXT DEFAULT 'active' -- active, merged, abandoned
);

CREATE INDEX IF NOT EXISTS idx_git_branches_agent ON git_branches(agent_id, status);
CREATE INDEX IF NOT EXISTS idx_git_branches_task ON git_branches(task_id);
