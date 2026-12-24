import { defineConfig, globalIgnores } from 'eslint/config';
import nextVitals from 'eslint-config-next/core-web-vitals';
import nextTs from 'eslint-config-next/typescript';
import { MAX_LINES } from './scripts/lib/limits.mjs';

// lib/ holds pure logic: parsing, validation, time conversion, selection.
// Nothing in it may reach for React, the DOM, the network, or Next.js.
// Keeping this structural is what makes the modules trivially testable
// from plain node:test without a renderer. See docs/ARCHITECTURE.md.
const PURE = {
  paths: [
    { name: 'react', message: 'lib/ must stay pure. Put React code in components/.' },
    { name: 'react-dom', message: 'lib/ must stay pure. Put React code in components/.' },
    { name: 'leaflet', message: 'lib/ must stay pure, and the display draws no map library at all (docs/DEPLOYMENT.md).' },
  ],
  patterns: [
    { group: ['next', 'next/*'], message: 'lib/ must stay framework-free. Put Next.js code in app/ or components/.' },
    { group: ['@/app/*', '@/components/*'], message: 'lib/ must not depend on routes or components. Dependencies point inward.' },
  ],
};

// The three pages share data and pixels and nothing else, so each can be
// changed, or deleted, without reading the others.
const PAGES = ['street', 'level', 'tv'];
const apart = (folder, others, message) => ({
  files: ['lib/' + folder + '/**/*.ts'],
  rules: { 'no-restricted-imports': ['error', { ...PURE, patterns: [...PURE.patterns, {
    group: others.flatMap(other => ['@/lib/' + other + '/*', '@/lib/' + other + '/**', '../' + other + '/*', '../../' + other + '/*']), message,
  }] }] },
});

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  // .claude/worktrees/ holds other checkouts of this repository, each with its
  // own source and build output; they are linted from their own root, not
  // from this one.
  globalIgnores(['.next/**', 'out/**', 'build/**', 'dist/**', 'next-env.d.ts', '.claude/worktrees/**']),
  {
    // Past this nobody reads a file whole and two people cannot work in it at
    // once: split it by subject (AGENTS.md, "Files stay small"). There are no
    // exceptions. scripts/check-rules.mjs refuses a comment that turns this
    // off, and tests/limits.test.mjs an override in this file.
    files: ['**/*.{ts,tsx,mjs}'],
    ignores: ['lib/level/{draw,world,art,obstacles}.ts', 'lib/street/{model,render,physics}.ts'], // while they are being split
    rules: { 'max-lines': ['error', { max: MAX_LINES }] },
  },
  {
    files: ['lib/**/*.ts'],
    rules: {
      'no-restricted-imports': ['error', PURE],
      'no-restricted-globals': ['error',
        { name: 'window', message: 'lib/ must stay pure. Pass values in as arguments and keep browser access in components/.' },
        { name: 'document', message: 'lib/ must stay pure. Pass values in as arguments and keep DOM access in components/.' },
        { name: 'localStorage', message: 'lib/ must stay pure. Read storage in components/ and pass the value in.' },
        { name: 'fetch', message: 'lib/ must stay pure. Fetch in components/ or a route handler and pass the parsed body in.' },
      ],
    },
  },
  ...PAGES.map(page => apart(page, PAGES.filter(other => other !== page),
    'The pages share nothing but lib/data and lib/shared. Move what both need there.')),
  ...['data', 'shared'].map(folder => apart(folder, PAGES,
    'lib/' + folder + ' is what the pages stand on, so it cannot depend on one of them.')),
  {
    // components/ may reach down into lib/ but never up into app/: routes
    // compose components, not the other way round. See docs/ARCHITECTURE.md.
    files: ['components/**/*.ts', 'components/**/*.tsx'],
    rules: {
      'no-restricted-imports': ['error', {
        patterns: [
          { group: ['@/app/*', '../app/*'], message: 'components/ must not import from app/. Dependencies point inward: app/ -> components/ -> lib/.' },
        ],
      }],
    },
  },
  {
    // Every formatter names its time zone. The display is Copenhagen-local
    // whatever the device thinks, and a formatter that forgets to say so is
    // the classic way a date goes wrong at midnight. See AGENTS.md.
    //
    // tests/ is included deliberately. It used to fall outside this rule --
    // the glob reached scripts/**/*.mjs and nothing else with that extension
    // -- which meant a test could assert against the device's own zone and
    // pass on a machine in Copenhagen while failing in CI, which is the one
    // place the assertion would have been telling the truth.
    files: ['**/*.ts', '**/*.tsx', 'scripts/**/*.mjs', 'tests/**/*.mjs'],
    ignores: ['scripts/generate-daily-facts.mjs'],
    rules: {
      'no-restricted-syntax': ['error', {
        selector: 'NewExpression[callee.object.name="Intl"][callee.property.name="DateTimeFormat"]:not(:has(ObjectExpression > Property[key.name="timeZone"]))',
        message: 'Intl.DateTimeFormat needs an explicit timeZone: Europe/Copenhagen unless the API contract says otherwise.',
      }, {
        selector: 'CallExpression[callee.property.name=/^toLocale(Date|Time)?String$/]',
        message: 'toLocale*String uses the device time zone and locale. Use an Intl.DateTimeFormat with timeZone: Europe/Copenhagen.',
      }],
    },
  },
]);

export default eslintConfig;
