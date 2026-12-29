import { defineConfig } from '@playwright/test'

// One app at a time: several 3D windows starting together make the GPU drop their contexts.
export default defineConfig({ testDir: 'tests/e2e', timeout: 30_000, workers: 1, reporter: 'list' })
