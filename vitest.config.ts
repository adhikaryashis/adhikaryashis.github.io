import path from 'node:path';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vitest/config';

const root = import.meta.dirname;
const r = (p: string) => path.resolve(root, p);

/**
 * Test projects:
 *   unit-node   — pure logic (packages, automation, web lib/content), Node env
 *   unit-dom    — React components and hooks (jsdom + Testing Library)
 *   integration — component ↔ data ↔ engine interactions (jsdom, MSW, R3F test renderer)
 *   output      — static export validation over apps/web/out (run after a build)
 */
export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: [
      { find: /^@\//, replacement: `${r('apps/web/src')}/` },
      { find: /^@brand-config$/, replacement: r('apps/web/src/brand/brand.config.ts') },
      {
        find: /^@published-environments$/,
        replacement: r('apps/web/src/content/environments.published.json'),
      },
      { find: /^@lab\//, replacement: `${r('apps/asset-lab/src')}/` },
    ],
  },
  css: { modules: { localsConvention: 'camelCaseOnly' } },
  test: {
    projects: [
      {
        extends: true,
        test: {
          name: 'unit-node',
          include: ['tests/unit/**/*.test.ts'],
          environment: 'node',
        },
      },
      {
        extends: true,
        test: {
          name: 'unit-dom',
          include: ['tests/unit/**/*.test.tsx'],
          environment: 'jsdom',
          setupFiles: [r('tests/support/setup-dom.ts')],
        },
      },
      {
        extends: true,
        test: {
          name: 'integration',
          include: ['tests/integration/**/*.test.{ts,tsx}'],
          environment: 'jsdom',
          setupFiles: [r('tests/support/setup-dom.ts')],
          testTimeout: 20_000,
        },
      },
      {
        extends: true,
        test: {
          name: 'output',
          include: ['tests/system/output/**/*.test.ts'],
          environment: 'node',
          testTimeout: 60_000,
        },
      },
    ],
    coverage: {
      provider: 'v8',
      reporter: ['text-summary', 'html', 'json-summary'],
      reportsDirectory: 'coverage',
      include: [
        'packages/asset-schema/src/**',
        'packages/asset-inspection/src/**',
        'packages/three-engine/src/math/**',
        'packages/three-engine/src/capabilities/**',
        'packages/three-engine/src/state/**',
        'automation/src/**/*.ts',
        'apps/web/src/lib/**',
        'apps/web/src/brand/**',
        'apps/web/src/content/**',
        'apps/web/src/features/**/logic/**',
        'apps/web/src/motion/math/**',
        'apps/asset-lab/src/bridge/**',
      ],
      exclude: [
        '**/*.d.ts',
        '**/*.generated.ts',
        // CLI entry points are exercised by system/E2E runs, not unit tests.
        'automation/src/**/run.ts',
        'automation/src/cli/**',
        'automation/src/**/build-*.ts',
        'automation/src/**/inject-*.ts',
        'automation/src/**/copy-*.ts',
        'automation/src/**/flatten-*.ts',
        'automation/src/blender/doctor.ts',
      ],
      thresholds: {
        statements: 80,
        branches: 70,
        functions: 80,
        lines: 80,
        'packages/asset-schema/src/**': { statements: 90, branches: 80, functions: 90, lines: 90 },
        'packages/asset-inspection/src/**': {
          statements: 90,
          branches: 75,
          functions: 90,
          lines: 90,
        },
      },
    },
  },
});
