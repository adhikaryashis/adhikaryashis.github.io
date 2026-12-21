// ESLint 9 flat config for the whole monorepo.
//
//   apps/web           Next.js core-web-vitals + typescript-eslint + react-hooks,
//                      plus the import boundary (no Lab / inspection / automation code).
//   packages/*         typescript-eslint; react-hooks for the R3F runtime.
//   automation, tests  typescript-eslint with Node globals.
//
// Type-aware rules are intentionally not enabled: `npm run typecheck` already runs
// `tsc` per workspace, and untyped linting keeps `npm run lint` fast.
import js from '@eslint/js';
import nextCoreWebVitals from 'eslint-config-next/core-web-vitals';
import reactHooks from 'eslint-plugin-react-hooks';
import { defineConfig, globalIgnores } from 'eslint/config';
import globals from 'globals';
import tseslint from 'typescript-eslint';

const WEB_FILES = ['apps/web/**/*.{js,jsx,mjs,cjs,ts,tsx,mts,cts}'];

/**
 * eslint-config-next targets `**\/*` because it assumes the Next app is the repo
 * root. Re-scope each block to apps/web and drop its own global-ignore blocks
 * (the repo-wide ignores below replace them).
 */
const nextForWeb = nextCoreWebVitals
  .filter((block) => !(block.ignores && Object.keys(block).length === 1))
  .map((block) => ({
    ...block,
    files: block.files ? block.files.map((pattern) => `apps/web/${pattern}`) : WEB_FILES,
    settings: { ...block.settings, next: { rootDir: 'apps/web/' } },
  }));

/** Code that the public website (and the runtime it ships) must never pull in. */
const PUBLIC_BOUNDARY = {
  patterns: [
    {
      group: ['@studio/asset-inspection', '@studio/asset-inspection/*'],
      message: 'The public site must not import @studio/asset-inspection (Lab/automation only).',
    },
    {
      group: ['@studio/asset-lab', '@studio/asset-lab/*', '@lab/*'],
      message: 'The public site must not import the local-only Asset Lab.',
    },
    {
      group: ['@studio/automation', '@studio/automation/*'],
      message: 'The public site must not import automation (build/pipeline) code.',
    },
    {
      regex: String.raw`(^|/)(apps/asset-lab|asset-lab|automation)(/|$)`,
      message: 'The public site must not import the Asset Lab or automation by path.',
    },
  ],
};

export default defineConfig(
  globalIgnores([
    '**/node_modules/',
    '**/.next/',
    '**/out/',
    '**/out-*/',
    '**/dist/',
    '**/coverage/',
    '**/playwright-report/',
    '**/test-results/',
    '**/blob-report/',
    '**/.lighthouseci/',
    '**/next-env.d.ts',
    '**/*.generated.ts',
    'apps/web/public/',
    'apps/asset-lab/public/',
    'assets/',
    'automation/blender/',
    'tests/support/fixtures/generated/',
    '.playwright-mcp/',
    '.ruff_cache/',
    '.tools/',
  ]),

  {
    linterOptions: { reportUnusedDisableDirectives: 'error' },
  },

  js.configs.recommended,
  tseslint.configs.recommended,

  {
    name: 'studio/typescript',
    files: ['**/*.{ts,tsx,mts,cts}'],
    rules: {
      '@typescript-eslint/no-unused-vars': [
        'error',
        {
          argsIgnorePattern: '^_',
          varsIgnorePattern: '^_',
          caughtErrorsIgnorePattern: '^_',
          destructuredArrayIgnorePattern: '^_',
          ignoreRestSiblings: true,
        },
      ],
      '@typescript-eslint/consistent-type-imports': ['error', { fixStyle: 'inline-type-imports' }],
    },
  },

  // Node-side code: scripts, automation, tests, configs.
  {
    name: 'studio/node',
    files: [
      'automation/**/*.{ts,mts,js,mjs}',
      'apps/web/scripts/**/*.ts',
      'apps/web/next.config.ts',
      'tests/**/*.{ts,tsx}',
      '*.{js,mjs,cjs,ts}',
      'apps/*/*.config.{js,mjs,cjs,ts}',
    ],
    languageOptions: { globals: { ...globals.node } },
  },
  {
    name: 'studio/commonjs',
    files: ['**/*.cjs'],
    languageOptions: { sourceType: 'commonjs', globals: { ...globals.node } },
  },

  // Public website: Next.js core-web-vitals (includes react, react-hooks, jsx-a11y, import).
  ...nextForWeb,
  {
    name: 'studio/web',
    files: WEB_FILES,
    languageOptions: { globals: { ...globals.browser } },
    rules: {
      'no-restricted-imports': ['error', PUBLIC_BOUNDARY],
      // Static export: the next/image optimizer is unavailable, rasters come from the image pipeline.
      '@next/next/no-img-element': 'off',
    },
  },

  // Service worker template: placeholders are substituted by automation/src/sw/build-sw.ts.
  {
    name: 'studio/service-worker',
    files: ['apps/web/src/sw/**/*.js'],
    languageOptions: {
      globals: {
        ...globals.serviceworker,
        __SW_BASE_PATH__: 'readonly',
        __SW_VERSION__: 'readonly',
        __SW_KILL__: 'readonly',
      },
    },
  },

  // Shared runtime packages that ship to the browser: same import boundary.
  {
    name: 'studio/public-packages',
    files: ['packages/three-engine/**/*.{ts,tsx}', 'packages/asset-schema/**/*.ts'],
    rules: { 'no-restricted-imports': ['error', PUBLIC_BOUNDARY] },
  },

  // React code outside apps/web (the next block above already wires react-hooks for apps/web).
  {
    name: 'studio/react-hooks',
    files: ['packages/three-engine/**/*.{ts,tsx}', 'apps/asset-lab/**/*.{ts,tsx}'],
    plugins: { 'react-hooks': reactHooks },
    languageOptions: { globals: { ...globals.browser } },
    rules: reactHooks.configs.recommended.rules,
  },

  // React Three Fiber scene graphs. R3F's model is imperative: renderer, scene,
  // camera, lights and materials from useThree()/refs are mutated in effects and
  // useFrame by design. The React Compiler purity rules (immutability, refs)
  // assume compiler-managed values; the compiler is off in this project (see
  // docs/architecture), so they only produce false positives here. Every other
  // react-hooks rule still applies.
  {
    name: 'studio/r3f-scenes',
    files: [
      'apps/web/src/features/**/three/**/*.{ts,tsx}',
      'apps/web/src/features/**/*Scene.tsx',
      'packages/three-engine/**/*.{ts,tsx}',
    ],
    rules: {
      'react-hooks/immutability': 'off',
      'react-hooks/refs': 'off',
    },
  },
);
