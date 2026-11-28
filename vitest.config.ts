import { defineConfig, mergeConfig } from 'vitest/config'
import viteConfig from './vite.config'

export default mergeConfig(
  viteConfig,
  defineConfig({
    test: {
      // Unit tests live next to the code; e2e/ is for Playwright.
      include: ['src/**/*.spec.ts'],
    },
  }),
)
