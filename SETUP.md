# MADO-MCP Setup Guide

## Quick Start

### 1. Install Dependencies

```bash
npm install
```

### 2. Build the Server

```bash
cd packages/server
npm run build
```

### 3. Configure MCP in Claude Code

Add to your Claude Code MCP settings (`~/.config/claude-code/mcp.json` or similar):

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

Replace the paths with your actual project paths.

### 4. Restart Claude Code

Restart Claude Code to load the new MCP server.

### 5. Start an Agent

Open a terminal with Claude Code and use one of the agent prompts from `AGENT_PROMPTS.md`.

Example for Architect:
```
You are an Architect agent for MADO-MCP.

Connect to the mado-mcp MCP server.

Initialize:
1. Call register_agent({ role: "architect" })
2. Note your agent_id from the response

Work Loop (run forever):
1. Call get_next_task({ agent_id: "<your id>" })
2. Check task type:

   If type === "work":
     - Execute the task described
     - When complete, call complete_task({
         task_id: <task id>,
         agent_id: <your id>,
         results: {
           summary: "...",
           files_changed: [...],
         }
       })
     - Go back to step 1

   If type === "wait":
     - Use bash tool to: sleep <wait_seconds>
     - After sleep completes, go back to step 1

Continue this loop until I tell you to stop.

Start now.
```

## Testing

You can test the MCP server by:

1. Starting an Architect agent
2. The Architect will automatically poll for work
3. Create a task manually in the database or have the Architect create tasks

## Troubleshooting

### MCP Server Not Found

- Check that the path in `mcp.json` is correct
- Make sure you built the server (`npm run build`)
- Restart Claude Code

### Database Errors

- Delete `.mado/mado.db` and restart to get a fresh database

### Agent Can't Connect

- Check server logs in Claude Code MCP output
- Verify the config file `mado.config.yaml` exists and is valid
