# MADO-MCP Quick Start

## ✅ Server is Ready!

The MCP server has been built and configured. Here's what to do:

## 1. Configuration Added

I've added MADO-MCP to your Claude config at:
`~/Library/Application Support/Claude/claude_desktop_config.json`

## 2. Restart Claude Code

**Important**: Completely quit and restart Claude Code (Cmd+Q, then reopen)

## 3. Test the Server

In Claude Code, try this message:

```
Connect to the mado-mcp MCP server.

Call the register_agent tool with role "architect".

Show me the response.
```

You should see a response like:
```json
{
  "success": true,
  "agent_id": "architect_1732204567_abc123",
  "role": "architect",
  "mission": {
    "title": "Build MADO-MCP Core",
    "description": "..."
  },
  "polling_interval": 180
}
```

## 4. Start Your First Agent

Use the Architect prompt from `AGENT_PROMPTS.md`:

```
You are an Architect agent for MADO-MCP.

Connect to the mado-mcp MCP server.

Your role:
- Plan features and architecture
- Create tasks for other agents
- Make design decisions

Initialize:
1. Call register_agent({ role: "architect" })
2. Note your agent_id from the response

Work Loop (run forever):
1. Call get_next_task({ agent_id: "<your id>" })
2. Check response type:

   If type === "work":
     - Execute the task
     - When done, call complete_task with results
     - Loop back to step 1

   If type === "wait":
     - Call bash tool: sleep <wait_seconds>
     - Loop back to step 1

Start now.
```

## 5. Monitor Activity

Check what's happening:

```bash
# View database
sqlite3 .mado/mado.db "SELECT * FROM agents;"
sqlite3 .mado/mado.db "SELECT * FROM tasks ORDER BY created_at DESC LIMIT 10;"
sqlite3 .mado/mado.db "SELECT * FROM activity_log ORDER BY timestamp DESC LIMIT 20;"
```

Or use the test script:
```bash
./test-server.sh
```

## Troubleshooting

### Server Not Loading

1. **Check config is valid JSON**: The file should be formatted properly
2. **Restart Claude completely**: Cmd+Q, not just close window
3. **Check logs**: Look in `~/Library/Logs/Claude/`

### Manual Test

```bash
./test-server.sh
```

Should show:
```
🧪 Testing MADO-MCP Server...
✅ All files present
🚀 Starting server...

Starting MADO-MCP server...
Project root: /Users/s0v3r1gn/mado-mcp
MADO-MCP server running
Project: MADO-MCP
Agents configured: architect, builder
```

## What's Next?

1. **Create tasks**: Have Architect create tasks with `create_task`
2. **Add Builder**: Start a Builder agent to execute tasks
3. **Watch coordination**: See file locking and task assignment in action
4. **Monitor database**: Use sqlite3 to see real-time activity

## Available Tools

- `register_agent` - Register new agent
- `get_next_task` - Get next task (returns work or wait)
- `complete_task` - Mark task complete
- `create_task` - Create new task
- `lock_files` - Lock files before editing
- `release_files` - Release locks
- `check_file_status` - Check if files available
- `list_tasks` - List all tasks
- `get_agent_status` - Get agent stats
- `send_message` / `get_messages` - Inter-agent communication

**The server is ready - just restart Claude Code and start an agent!** 🚀
