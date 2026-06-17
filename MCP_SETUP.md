# MCP Server Setup for Claude Code

## Step 1: Verify Server Works

Test the server manually:

```bash
cd /Users/s0v3r1gn/mado-mcp
node packages/server/dist/index.js .
```

You should see:
```
Starting MADO-MCP server...
Project root: /Users/s0v3r1gn/mado-mcp
MADO-MCP server running
Project: MADO-MCP
Agents configured: architect, builder
```

Press Ctrl+C to stop.

## Step 2: Configure Claude Code

### Find Your MCP Config File

The location depends on your system:

- **macOS**: `~/Library/Application Support/Claude/claude_desktop_config.json`
- **Linux**: `~/.config/Claude/claude_desktop_config.json`
- **Windows**: `%APPDATA%\Claude\claude_desktop_config.json`

### Add MADO-MCP Server

Edit the config file and add:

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

**Important**: Replace `/Users/s0v3r1gn/mado-mcp` with your actual path if different.

### If You Have Other MCP Servers

If you already have MCP servers configured:

```json
{
  "mcpServers": {
    "existing-server": {
      "command": "...",
      "args": ["..."]
    },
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

## Step 3: Restart Claude Code

**Completely quit and restart Claude Code** (not just close the window):

- **macOS**: Cmd+Q, then reopen
- **Linux/Windows**: Fully quit the application, then reopen

## Step 4: Verify MCP Server is Loaded

In Claude Code, you can check if the server loaded by:

1. Open Claude Code
2. Try using an MCP tool in your conversation
3. Type a message that would use MCP (e.g., "list available MCP tools")

Or check the logs:

### macOS Logs
```bash
tail -f ~/Library/Logs/Claude/mcp*.log
```

## Step 5: Test with an Agent

Use this simple test prompt:

```
Connect to the mado-mcp MCP server.

Call the register_agent tool with:
{
  "role": "architect"
}

Tell me what response you get.
```

You should see output like:
```json
{
  "success": true,
  "agent_id": "architect_1732204567_abc123",
  "role": "architect",
  "mission": { ... },
  "project": { ... },
  "polling_interval": 180
}
```

## Troubleshooting

### Server Not Found

1. **Check the path**: Make sure the paths in the config are absolute and correct
2. **Check file exists**: `ls -la /Users/s0v3r1gn/mado-mcp/packages/server/dist/index.js`
3. **Check executable**: `chmod +x /Users/s0v3r1gn/mado-mcp/packages/server/dist/index.js`
4. **Test manually**: Run the node command directly to see errors

### Server Starts But Tools Not Available

1. **Restart Claude Code completely** (Cmd+Q, not just close window)
2. **Check logs** for errors
3. **Verify JSON syntax** in config file (use jsonlint.com)

### Configuration Error

If you see config errors:
```
Error: Configuration file not found: mado.config.yaml
```

Make sure you're running the server from the correct directory or the second argument points to a directory with `mado.config.yaml`.

### Database Errors

If you see database errors, delete the old database:
```bash
rm -rf /Users/s0v3r1gn/mado-mcp/.mado
```

Then restart the server - it will create a fresh database.

## Verify It's Working

Try this in Claude Code:

```
List all available MCP tools from the mado-mcp server.
```

You should see 12 tools:
- register_agent
- get_next_task
- complete_task
- fail_task
- create_task
- lock_files
- release_files
- check_file_status
- list_tasks
- get_agent_status
- send_message
- get_messages

## Next Steps

Once the server is working:

1. Check out `AGENT_PROMPTS.md` for ready-to-use agent prompts
2. Start with an Architect agent to create initial tasks
3. Then add a Builder agent to execute tasks
4. Monitor activity in `.mado/mado.db` database

## Common Issues

### Permission Denied

```bash
chmod +x /Users/s0v3r1gn/mado-mcp/packages/server/dist/index.js
```

### Module Not Found

Make sure you ran:
```bash
cd /Users/s0v3r1gn/mado-mcp/packages/server
npm install
npm run build
```

### Server Crashes Immediately

Check for errors:
```bash
node packages/server/dist/index.js . 2>&1
```

Look at the error message and fix the issue (usually missing config or permissions).
