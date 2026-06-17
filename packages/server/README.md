# MADO-MCP Server

The core MCP server for multi-agent orchestration.

## Installation

```bash
npm install
npm run build
```

## Running the Server

```bash
# Start server with project root
npm start

# Or use the binary directly
./dist/index.js /path/to/your/project
```

The server requires a `mado.config.yaml` file in the project root.

## MCP Server Configuration

Add to your Claude Code MCP settings:

```json
{
  "mcpServers": {
    "mado-mcp": {
      "command": "node",
      "args": [
        "/path/to/mado-mcp/packages/server/dist/index.js",
        "/path/to/your/project"
      ]
    }
  }
}
```

## Available Tools

### Agent Management
- `register_agent` - Register a new agent
- `get_agent_status` - Get agent status and statistics

### Task Management
- `get_next_task` - Get next task (implements wait-loop pattern)
- `complete_task` - Mark task as completed
- `fail_task` - Mark task as failed
- `create_task` - Create new task
- `list_tasks` - List tasks with filters

### File Locking
- `lock_files` - Lock files before modification
- `release_files` - Release locked files
- `check_file_status` - Check if files are available

### Inter-Agent Communication
- `send_message` - Send message to agent role
- `get_messages` - Get messages for agent

## Development

```bash
# Watch mode
npm run dev

# Build
npm run build

# Test
npm test
```
