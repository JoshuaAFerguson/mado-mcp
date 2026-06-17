# MADO-MCP

**Multi-Agent Development Orchestrator** - Coordinate multiple Claude Code agents working together on any software project with real-time monitoring and intelligent conflict prevention.

## Status

✅ **Phase 1 Complete** - Core MCP server implemented

- Task queue with priority-based assignment
- Agent registration and management
- File locking for conflict prevention
- Git branch management (branch-per-agent)
- Wait-loop pattern for semi-autonomous agents
- 12 MCP tools for agent coordination
- SQLite persistence

## Features

- **Token Efficient**: 95% reduction vs markdown coordination (~250 tokens per idle check vs ~9,000)
- **Conflict Prevention**: Automatic file locking and Git branch management
- **Project Agnostic**: Works with any codebase via YAML configuration
- **Semi-Autonomous**: Agents use wait-loop pattern to poll continuously
- **Real-time State**: SQLite database tracks all agent activity
- **Scalable**: Easy to add more agents as needed

## Quick Start

### 1. Install & Build

```bash
npm install
cd packages/server
npm run build
```

### 2. Configure MCP

Add to your Claude Code MCP settings:

```json
{
  "mcpServers": {
    "mado-mcp": {
      "command": "node",
      "args": [
        "/Users/s0v3r1gn/mado-mcp/packages/server/dist/index.js",
        "/Users/s0v3r1gn/mado-mcp"
      ]
    }
  }
}
```

### 3. Start an Agent

Use one of the prompts from `AGENT_PROMPTS.md` to start an Architect or Builder agent.

## Documentation

- **CLAUDE.md** - Architecture and development guide
- **SETUP.md** - Detailed setup instructions
- **AGENT_PROMPTS.md** - Ready-to-use agent initialization prompts
- **packages/server/README.md** - MCP server documentation

## Architecture

```
┌─────────────────────────┐
│  MCP Server (Node.js)   │
│  - Task queue           │
│  - File locks           │
│  - Git manager          │
│  - SQLite database      │
└──────────┬──────────────┘
           │ MCP Protocol
    ┌──────┼──────┐
    ▼      ▼      ▼
┌────────┬────┬────────┐
│Architect│Bldr│Scribe │
└─────────┴────┴───────┘
```

## MCP Tools

- `register_agent` - Register new agent
- `get_next_task` - Get next task (wait-loop pattern)
- `complete_task` - Mark task complete
- `fail_task` - Mark task failed
- `create_task` - Create new task
- `lock_files` - Lock files before modification
- `release_files` - Release locked files
- `check_file_status` - Check file availability
- `list_tasks` - List tasks with filters
- `get_agent_status` - Get agent stats
- `send_message` - Inter-agent messaging
- `get_messages` - Retrieve messages

## Project Structure

```
mado-mcp/
├── packages/
│   └── server/          # MCP server implementation
│       ├── src/
│       │   ├── mcp/     # MCP server & tools
│       │   ├── core/    # Core managers
│       │   ├── db/      # Database & schema
│       │   ├── config/  # Config loader
│       │   └── types/   # TypeScript types
│       └── dist/        # Built JavaScript
├── DOCS/                # Design documents
├── mado.config.yaml     # Project configuration
├── SETUP.md            # Setup guide
└── AGENT_PROMPTS.md    # Agent initialization prompts
```

## License

MIT