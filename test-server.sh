#!/bin/bash

# Quick test script to verify MADO-MCP server works

echo "🧪 Testing MADO-MCP Server..."
echo ""

# Check if dist exists
if [ ! -d "packages/server/dist" ]; then
    echo "❌ dist folder not found. Run 'npm run build' first."
    exit 1
fi

# Check if schema.sql is in dist
if [ ! -f "packages/server/dist/db/schema.sql" ]; then
    echo "❌ schema.sql not in dist folder. Copying..."
    mkdir -p packages/server/dist/db
    cp packages/server/src/db/schema.sql packages/server/dist/db/
fi

# Check if index.js is executable
if [ ! -x "packages/server/dist/index.js" ]; then
    echo "📝 Making index.js executable..."
    chmod +x packages/server/dist/index.js
fi

# Check if config exists
if [ ! -f "mado.config.yaml" ]; then
    echo "❌ mado.config.yaml not found in current directory"
    exit 1
fi

echo "✅ All files present"
echo ""
echo "🚀 Starting server (press Ctrl+C to stop)..."
echo ""

node packages/server/dist/index.js .
