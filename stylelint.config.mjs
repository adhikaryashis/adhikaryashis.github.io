/** @type {import("stylelint").Config} */
export default {
  extends: ['stylelint-config-standard'],
  ignoreFiles: [
    '**/node_modules/**',
    '**/.next/**',
    '**/out/**',
    '**/out-*/**',
    '**/dist/**',
    '**/coverage/**',
    'apps/web/public/**',
    'apps/asset-lab/public/**',
  ],
  rules: {
    // CSS Modules use camelCase class names that map to JS identifiers. The only
    // kebab-case classes allowed are global state hooks set outside React
    // (html.is-loading, html.js, .visually-hidden), referenced via :global().
    'selector-class-pattern': [
      '^(?:[a-z][a-zA-Z0-9]*|(?:is|has)-[a-z0-9-]+|visually-hidden)$',
      { message: 'Use camelCase class names in CSS Modules (global hooks: is-*, has-*)' },
    ],
    'selector-pseudo-class-no-unknown': [true, { ignorePseudoClasses: ['global', 'local'] }],
    'custom-property-pattern': ['^[a-z][a-z0-9-]*$'],
    // Keyframes are module-scoped (hashed) or global; either casing is unambiguous.
    'keyframes-name-pattern': ['^[a-z][a-zA-Z0-9-]*$'],
    // Tokens intentionally use precise values.
    'number-max-precision': 5,
    'declaration-empty-line-before': null,
    // Token files group custom properties with blank lines.
    'custom-property-empty-line-before': null,
    'no-descending-specificity': null,
    // Lowercase keywords (currentcolor, srgb); font family names keep their casing.
    'value-keyword-case': ['lower', { ignoreProperties: ['font-family', '/^--font-/'] }],
    // iOS Safari still needs the prefixed form alongside text-size-adjust.
    'property-no-vendor-prefix': [true, { ignoreProperties: ['-webkit-text-size-adjust'] }],
  },
};
