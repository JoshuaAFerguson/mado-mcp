# Agent Wait-Loop Pattern Visualization

## How It Works

```
┌─────────────────────────────────────────────────────┐
│  Agent Lifecycle with Wait-Loop                    │
└─────────────────────────────────────────────────────┘

User starts agent (ONE TIME):
  └─> "You are Builder. Register and poll for tasks forever."

Agent enters loop:

┌─────────────────────────────────────┐
│  1. Call get_next_task()            │
└──────────────┬──────────────────────┘
               │
     ┌─────────┴─────────┐
     ▼                   ▼
[Work Task]         [Wait Task]
     │                   │
     ▼                   ▼
Do the work         Sleep 5 min
     │                   │
     ▼                   │
Call complete_task()     │
     │                   │
     └─────────┬─────────┘
               │
               ▼
        Loop back to step 1

Agent keeps running until:
- Terminal is closed
- User stops it
- Error occurs
```

## Example Agent Session

### Startup
```bash
$ claude

You are a Builder agent for StreamSpace.

Your job:
1. register_agent({ role: "builder" }) 
2. Loop forever:
   - task = get_next_task({ agent_id: <your id> })
   - If work: do it, complete_task()
   - If wait: sleep, then loop again

Start now.
```

### Agent Execution
```
[Agent thinking]
I'll register and start polling.

[Calls MCP tool: register_agent]
✓ Registered as builder_1732004567
✓ Current mission: Fix implementation gaps

[Calls MCP tool: get_next_task]
Response: {
  type: "wait",
  description: "No tasks available",
  action: { wait_seconds: 300 }
}

[Agent thinking]
No work available. I'll wait 5 minutes then check again.

[Calls bash_tool]
$ sleep 300
[Waiting 5 minutes...]

[After 5 minutes]
[Calls MCP tool: get_next_task]
Response: {
  type: "work",
  task_id: "task_042",
  title: "Fix session deletion bug",
  description: "Pod cleanup logic missing in session_controller.go",
  priority: "P0"
}

[Agent thinking]
Got a task! I'll work on fixing session deletion.

[Agent works - edits code, tests, etc.]
[20 minutes later]

[Calls MCP tool: complete_task]
Parameters: {
  task_id: "task_042",
  results: {
    summary: "Fixed session deletion",
    files_changed: ["k8s-controller/controllers/session_controller.go"],
    next_steps: ["Needs testing by Validator"]
  }
}

✓ Task completed

[Calls MCP tool: get_next_task]
Response: {
  type: "wait",
  description: "No tasks available",
  action: { wait_seconds: 300 }
}

[Agent thinking]
No more tasks. I'll wait and check again.

[Calls bash_tool]
$ sleep 300
[Waiting...]

[Loop continues forever...]
```

## Initial Prompt Template

```
You are a <ROLE> agent for the StreamSpace project.

Connect to the streamspace-orchestrator MCP.

Initialize:
1. Call register_agent({ role: "<ROLE>" })
2. Note your agent_id from the response

Work Loop (run forever):
1. Call get_next_task({ agent_id: "<your id>" })
2. Check task type:
   
   If type === "work":
     - Execute the task described
     - When complete, call complete_task({ 
         task_id: <task id>,
         results: { 
           summary: "...",
           files_changed: [...],
           findings: [...]
         }
       })
     - Go back to step 1
   
   If type === "wait":
     - Use bash_tool to: sleep <wait_seconds>
     - After sleep completes, go back to step 1

Continue this loop until I tell you to stop.

Start now.
```

## Architect-Specific Prompt

```
You are the Architect agent for StreamSpace.

Connect to streamspace-orchestrator MCP.

Your role:
- Audit codebase vs documentation
- Create tasks for other agents (use create_task tool)
- Make design decisions
- Coordinate overall progress

Initialize:
1. register_agent({ role: "architect", capabilities: ["audit", "design", "planning"] })

Work Loop:
1. task = get_next_task({ agent_id: <your id> })
2. If work task: 
   - Do the architectural/planning work
   - Create tasks for others using create_task()
   - Report findings using report_findings()
   - Complete with complete_task()
3. If wait task:
   - bash sleep <seconds>
   - Loop again

Start now. Your first task will likely be the codebase audit.
```

## Builder-Specific Prompt

```
You are the Builder agent for StreamSpace.

Connect to streamspace-orchestrator MCP.

Your role:
- Implement features and fixes
- Write code in Go (controllers, API) and React (UI)
- Follow specifications from Architect
- Write unit tests alongside code

Initialize:
1. register_agent({ role: "builder", capabilities: ["golang", "react", "kubernetes"] })

Work Loop:
1. task = get_next_task({ agent_id: <your id> })
2. If work task:
   - Implement the feature/fix
   - Write tests
   - Complete with complete_task()
3. If wait task:
   - bash sleep <seconds>
   - Loop again

Start now.
```

## Validator-Specific Prompt

```
You are the Validator agent for StreamSpace.

Connect to streamspace-orchestrator MCP.

Your role:
- Test implementations from Builder
- Write integration and E2E tests
- Report bugs and issues
- Verify fixes

Initialize:
1. register_agent({ role: "validator", capabilities: ["testing", "qa", "debugging"] })

Work Loop:
1. task = get_next_task({ agent_id: <your id> })
2. If work task:
   - Test the implementation
   - Report findings with report_findings()
   - Complete with complete_task()
3. If wait task:
   - bash sleep <seconds>
   - Loop again

Start now.
```

## Advanced: Adjustable Wait Times

You could make wait times dynamic:

```javascript
// In MCP server
async getNextTask(args: { agent_id: string }) {
  // ... check for tasks ...
  
  if (!task) {
    const agentWorkload = this.getAgentWorkload(agent.role);
    
    // Architect checks frequently (active coordinator)
    // Builder checks less often (waits for tasks)
    const waitTimes = {
      architect: 180,  // 3 minutes
      builder: 300,    // 5 minutes
      validator: 300,  // 5 minutes
      scribe: 600      // 10 minutes
    };
    
    return {
      task_id: `wait_${Date.now()}`,
      type: "wait",
      title: "Wait for new tasks",
      description: `No tasks available for ${agent.role}. Check again soon.`,
      action: {
        type: "polling_loop",
        wait_seconds: waitTimes[agent.role] || 300,
        instruction: "After waiting, call get_next_task() again."
      }
    };
  }
  
  // ... return task ...
}
```

## Token Efficiency

**Per Wait Loop Cycle:**
```
Call get_next_task(): ~150 tokens (request + response)
Call bash sleep:      ~50 tokens (if needed)
Total:                ~200 tokens

Compare to markdown system:
Read MULTI_AGENT_PLAN.md: ~4000 tokens
Parse and understand:     ~2000 tokens  
Total:                    ~6000 tokens

Savings: ~97% per idle check
```

**For Active Work:**
```
Get task:         ~200 tokens
Do work:          <actual work tokens>
Complete task:    ~300 tokens
Total overhead:   ~500 tokens

Compare to markdown:
Read instructions: ~3000 tokens
Get task from MD:  ~4000 tokens
Do work:           <actual work>
Update MD:         ~500 tokens
Total overhead:    ~7500 tokens

Savings: ~93% per work cycle
```

## Key Insight

The wait-loop pattern transforms MCPs from passive APIs into **semi-autonomous agent orchestration**:

- ❌ Before: "MCP can't push to agents"
- ✅ After: "MCP tells agents to wait and poll again"

Result: **Set-and-forget agent coordination!**
