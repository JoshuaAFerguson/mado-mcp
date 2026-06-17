# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project Overview

MADO (Multi-Agent Development Orchestrator) is a project-agnostic system for coordinating multiple Claude Code agents working together on any software project. It uses the Model Context Protocol (MCP) to provide real-time monitoring, intelligent task distribution, and automatic conflict prevention through file locking and Git branch management.

**Current Status:** Design/Planning phase - no implementation yet. All code references in documentation are design specifications, not actual implementation.

## Key Architecture Concepts

### Core Components

1. **MCP Server** (Node.js/TypeScript)
   - Task queue management with priority-based assignment (P0-P3)
   - File lock manager to prevent concurrent modifications
   - Git manager for branch-per-agent strategy
   - SQLite database for persistent state
   - WebSocket server for real-time UI updates

2. **Web UI** (Next.js/React)
   - Real-time dashboard showing agent status
   - Agent cards with current task and progress
   - File lock visualization
   - Activity timeline and task history

3. **CLI Tool**
   - `mado init` - Initialize project configuration
   - `mado start` - Start MCP server and web UI
   - `mado agent start <role>` - Launch agents

### Agent Wait-Loop Pattern

The breakthrough design pattern that enables semi-autonomous agents:

```
Agent polls MCP with get_next_task()
├─> If work task available: Do work, call complete_task(), loop
└─> If no work: Sleep for N seconds, loop
```

This allows agents to run autonomously after one-time initialization, dramatically reducing token usage (95% reduction vs markdown coordination).

### Project-Agnostic Design

MADO works with any codebase via `mado.config.yaml`:
- Define project structure (source, docs, test directories)
- Specify technologies used
- Configure agent roles and capabilities
- Set build/test commands
- Configure Git and file locking strategies

### Conflict Prevention

**File Locking:**
- Agents must lock files before modifying
- Prevents concurrent writes to same file
- Automatic timeout and release on task completion

**Git Strategy:**
- Each agent works on separate branch (e.g., `arch/`, `build/`, `test/`, `docs/`)
- Protected branches enforcement (main, master, develop)
- Automatic conflict detection

## Database Schema

SQLite with these core tables:
- `agents` - Agent registration, status, capabilities
- `tasks` - Task queue with dependencies, priorities, assignments
- `file_locks` - Active file locks with expiration
- `activity_log` - System-wide event history
- `messages` - Inter-agent communication
- `git_branches` - Branch tracking per agent/task
- `project_state` - Key-value store for project metadata

## MCP Tools API

Key tools that agents will use:
- `register_agent` - Register agent with role and capabilities
- `get_next_task` - Poll for next task (returns work or wait)
- `complete_task` - Mark task complete with results
- `create_task` - Create new task (typically by Architect)
- `lock_files` - Lock files before modification
- `release_files` - Release locked files
- `check_file_status` - Check if files are available
- `report_findings` - Report audit/validation findings
- `send_message` - Inter-agent communication

## Agent Roles

1. **Architect** - Plans features, creates tasks, makes design decisions
2. **Builder** - Implements features, writes code, fixes bugs
3. **Validator** - Tests code, finds bugs, ensures quality
4. **Scribe** - Writes documentation, examples, guides

## Token Efficiency Comparison

**Markdown Coordination System:**
- Idle check: ~9,000 tokens
- Work cycle overhead: ~7,500 tokens

**MADO MCP System:**
- Idle check: ~250 tokens (97% reduction)
- Work cycle overhead: ~500 tokens (93% reduction)

For a project with 50 tasks and 4 agents making 200 coordination checks:
- Markdown: ~1,800,000 tokens
- MADO: ~90,000 tokens
- Savings: ~$25-50 at current API pricing

## Development Phases

**Phase 1: Core MCP Server** (Week 1)
- Project configuration loader (YAML parsing)
- SQLite schema and database client
- Task queue manager with dependency tracking
- Agent registration and heartbeat system
- Basic MCP tool implementations
- Wait-loop pattern support

**Phase 2: Conflict Prevention** (Week 2)
- File lock manager with timeout handling
- Git branch manager with conflict detection
- Branch-per-agent strategy implementation

**Phase 3: Web UI** (Week 2-3)
- Next.js dashboard with WebSocket integration
- Agent cards with real-time status
- Task list and activity timeline
- File lock visualization

**Phase 4: Distribution** (Week 3-4)
- CLI tool implementation
- Project templates for common tech stacks
- npm package publishing
- Documentation and examples

## Important Design Decisions

1. **Project Agnostic:** Works with any language/framework via configuration
2. **Semi-Autonomous:** Agents use wait-loop to poll continuously without user intervention
3. **Token Efficient:** 95% reduction vs file-based coordination
4. **Conflict Safe:** File locking + branch-per-agent prevents collisions
5. **Real-time Monitoring:** WebSocket-based dashboard for visibility
6. **Scalable:** Easy to add more agents as project grows

## Technology Stack

**Backend:**
- Node.js 20+, TypeScript
- `@modelcontextprotocol/sdk` for MCP implementation
- `better-sqlite3` for database
- `simple-git` for Git operations
- `ws` for WebSocket server
- `js-yaml` for configuration parsing

**Frontend:**
- Next.js 14, React, Tailwind CSS
- Zustand for state management
- Recharts for statistics visualization
- Lucide React for icons

**Development:**
- Monorepo structure (npm workspaces or Turborepo)
- Vitest for testing
- ESLint + Prettier for code quality

## When Building Implementation

1. Start with core MCP server and get one agent working with wait-loop
2. Add file locking before adding multiple agents
3. Implement Git integration for branch management
4. Build web UI after core functionality is stable
5. Focus on token efficiency - keep API responses minimal
6. Design tools to be stateless - all state in SQLite
7. Make configuration YAML-based for project portability
8. Test with a simple project before adding complexity

## Documentation Structure

Key documents in `DOCS/`:
- `MADO-EXECUTIVE-SUMMARY.md` - High-level project vision and plan
- `mado-design.md` - Complete architecture and component designs
- `mado-technical-implementation.md` - Detailed implementation guide with code examples
- `agent-wait-loop-pattern.md` - Wait-loop pattern explanation and prompts
- `ORCHESTRATION_COMPARISON.md` - Token efficiency analysis vs alternatives

## Target Timeline

Full v1.0 implementation: **3-4 weeks**
- Week 1: Core MCP server functional
- Week 2: Conflict prevention + basic UI
- Week 3: Polish UI and add features
- Week 4: Distribution (CLI, docs, examples)

## Success Metrics

**Technical:**
- Task completion rate > 90%
- File conflict rate < 1%
- Task assignment time < 1 second
- UI latency < 100ms

**User Experience:**
- Setup time < 5 minutes
- Time to first agent working < 2 minutes
