#!/usr/bin/env node

import { MADOServer } from './mcp/server.js';
import { resolve } from 'path';

async function main() {
  // Get project root from args or use current directory
  const projectRoot = process.argv[2] || process.cwd();
  const resolvedRoot = resolve(projectRoot);

  console.error(`Starting MADO-MCP server...`);
  console.error(`Project root: ${resolvedRoot}`);

  try {
    const server = new MADOServer(resolvedRoot);
    await server.start();

    // Handle shutdown gracefully
    process.on('SIGINT', async () => {
      console.error('\nShutting down MADO-MCP server...');
      await server.stop();
      process.exit(0);
    });

    process.on('SIGTERM', async () => {
      console.error('\nShutting down MADO-MCP server...');
      await server.stop();
      process.exit(0);
    });
  } catch (error) {
    console.error('Failed to start MADO-MCP server:', error);
    process.exit(1);
  }
}

main().catch(error => {
  console.error('Fatal error:', error);
  process.exit(1);
});
