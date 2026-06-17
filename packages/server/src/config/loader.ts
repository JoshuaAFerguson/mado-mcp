import { readFileSync, existsSync } from 'fs';
import { load } from 'js-yaml';
import { join } from 'path';
import { Config } from '../types/index.js';
import { z } from 'zod';

// Zod schema for validation
const ConfigSchema = z.object({
  project: z.object({
    name: z.string(),
    description: z.string().optional(),
    root: z.string().default('.'),
    structure: z.object({
      source_dirs: z.array(z.string()).default([]),
      docs_dirs: z.array(z.string()).default([]),
      test_dirs: z.array(z.string()).default([]),
      config_files: z.array(z.string()).default([])
    }).optional().default({}),
    technologies: z.array(z.string()).default([]),
    commands: z.object({
      test: z.string().optional(),
      build: z.string().optional(),
      lint: z.string().optional()
    }).optional().default({})
  }),
  agents: z.record(z.object({
    role: z.enum(['architect', 'builder', 'validator', 'scribe']),
    description: z.string(),
    capabilities: z.array(z.string()).default([]),
    polling_interval: z.number().default(300)
  })),
  task_types: z.record(z.object({
    description: z.string(),
    allowed_agents: z.array(z.enum(['architect', 'builder', 'validator', 'scribe'])),
    creates_tasks: z.boolean().optional(),
    requires_tests: z.boolean().optional(),
    priority: z.enum(['high', 'medium', 'low']).optional()
  })).optional().default({}),
  git: z.object({
    enabled: z.boolean().default(true),
    strategy: z.enum(['branch-per-agent', 'branch-per-task']).default('branch-per-agent'),
    branch_prefix: z.record(z.string()).default({}),
    protected_branches: z.array(z.string()).default(['main', 'master', 'develop']),
    base_branch: z.string().optional().default('develop')
  }).default({}),
  file_locks: z.object({
    enabled: z.boolean().default(true),
    max_lock_duration: z.number().default(1800),
    auto_release_on_complete: z.boolean().default(true),
    conflict_groups: z.array(z.array(z.string())).default([])
  }).default({}),
  mission: z.object({
    title: z.string(),
    description: z.string(),
    goals: z.array(z.string())
  }).optional()
});

export function loadConfig(projectRoot: string): Config {
  const configPath = join(projectRoot, 'mado.config.yaml');

  if (!existsSync(configPath)) {
    throw new Error(
      `Configuration file not found: ${configPath}\n` +
      'Please create a mado.config.yaml file in your project root.\n' +
      'Run: mado-mcp init'
    );
  }

  try {
    const fileContents = readFileSync(configPath, 'utf-8');
    const rawConfig = load(fileContents);

    // Validate with Zod
    const config = ConfigSchema.parse(rawConfig);

    return config as Config;
  } catch (error) {
    if (error instanceof z.ZodError) {
      const errorMessages = error.errors
        .map(err => `  - ${err.path.join('.')}: ${err.message}`)
        .join('\n');
      throw new Error(
        `Invalid configuration in mado.config.yaml:\n${errorMessages}`
      );
    }
    throw new Error(`Failed to load configuration: ${error}`);
  }
}

export function getDefaultConfig(): Partial<Config> {
  return {
    project: {
      name: 'My Project',
      description: 'Project description',
      root: '.',
      structure: {
        source_dirs: ['src'],
        docs_dirs: ['docs'],
        test_dirs: ['tests'],
        config_files: ['package.json']
      },
      technologies: [],
      commands: {}
    },
    agents: {
      architect: {
        role: 'architect',
        description: 'Plans features, creates tasks, makes design decisions',
        capabilities: ['planning', 'design', 'architecture', 'task_creation'],
        polling_interval: 180
      },
      builder: {
        role: 'builder',
        description: 'Implements features, writes code, fixes bugs',
        capabilities: ['coding', 'implementation', 'debugging'],
        polling_interval: 300
      }
    },
    task_types: {
      audit: {
        description: 'Analyze codebase and find gaps',
        allowed_agents: ['architect'],
        creates_tasks: true
      },
      feature: {
        description: 'Implement new feature',
        allowed_agents: ['builder'],
        requires_tests: true
      },
      bugfix: {
        description: 'Fix a bug',
        allowed_agents: ['builder'],
        priority: 'high'
      }
    },
    git: {
      enabled: true,
      strategy: 'branch-per-agent',
      branch_prefix: {
        architect: 'arch/',
        builder: 'build/',
        validator: 'test/',
        scribe: 'docs/'
      },
      protected_branches: ['main', 'master', 'develop'],
      base_branch: 'develop'
    },
    file_locks: {
      enabled: true,
      max_lock_duration: 1800,
      auto_release_on_complete: true,
      conflict_groups: []
    }
  };
}
