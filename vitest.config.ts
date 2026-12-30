import { defineConfig } from 'vitest/config'

export default defineConfig({
  test: {
    environment: 'jsdom',    // nécessaire pour Zustand et les tests de store
    globals:     true,
    include:     ['src/**/*.test.ts', 'src/**/*.test.tsx'],
    coverage: {
      provider: 'v8',
      reporter: ['text', 'html'],
      include:  ['src/experience/**', 'src/canvas/useMeasureStore.ts', 'src/panels/formulas.ts'],
    },
  },
})
