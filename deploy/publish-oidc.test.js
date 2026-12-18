'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { execFileSync } = require('node:child_process');
const path = require('path');

const {
  loadWorkspacePackages,
  validatePublishablePackages,
  findMissingWorkspaceDeps,
  topologicalSort,
  parseTagName,
  resolveDistTag,
  parseArgs,
  normalizeRepoUrl,
} = require('./publish-oidc');

test('normalizeRepoUrl normalizes git+ and .git variants', () => {
  assert.equal(
    normalizeRepoUrl('git+https://github.com/constructive-io/wavegrid.git'),
    'https://github.com/constructive-io/wavegrid'
  );
  assert.equal(
    normalizeRepoUrl('https://github.com/constructive-io/wavegrid/'),
    'https://github.com/constructive-io/wavegrid'
  );
});

test('validatePublishablePackages passes for current workspace packages', () => {
  const rootDir = path.resolve(__dirname, '..');
  const packages = loadWorkspacePackages(rootDir);
  const errors = validatePublishablePackages(packages);
  assert.deepEqual(errors, []);
});

test('built publish directories expose their package exports to Node imports', () => {
  const rootDir = path.resolve(__dirname, '..');
  for (const { name, relDir, pkg } of loadWorkspacePackages(rootDir)) {
    if (pkg.private || !pkg.exports) continue;
    const cwd = path.join(rootDir, relDir, pkg.publishConfig.directory);
    const specifiers = Object.keys(pkg.exports).map((key) => name + key.slice(1));
    execFileSync(process.execPath, [
      '--input-type=module',
      '-e',
      `await Promise.all(${JSON.stringify(specifiers)}.map((specifier) => import(specifier)))`,
    ], { cwd });
  }
});

test('validatePublishablePackages flags missing repository, directory, license, or private access', () => {
  const errors = validatePublishablePackages([
    {
      dir: 'foo',
      relDir: 'packages/foo',
      name: '@wavegrid/foo',
      version: '0.1.0',
      private: false,
      pkg: {
        name: '@wavegrid/foo',
        publishConfig: { access: 'restricted' },
      },
    },
    {
      dir: 'priv',
      relDir: 'packages/priv',
      name: '@wavegrid/priv',
      version: '0.1.0',
      private: true,
      pkg: { name: '@wavegrid/priv', private: true },
    },
  ]);

  assert.equal(errors.length, 3);
  assert.match(errors[0], /publishConfig\.access/);
  assert.match(errors[1], /license/);
  assert.match(errors[2], /repository/);
});

test('topologicalSort orders internal workspace dependencies before dependents', () => {
  const sorted = topologicalSort([
    {
      name: '@wavegrid/constructive-3d',
      pkg: { dependencies: { '@wavegrid/scene': 'workspace:*' } },
    },
    {
      name: '@wavegrid/scene',
      pkg: { dependencies: { '@wavegrid/layout': 'workspace:*' } },
    },
    {
      name: '@wavegrid/layout',
      pkg: { dependencies: {} },
    },
  ]);

  assert.deepEqual(
    sorted.map((p) => p.name),
    ['@wavegrid/layout', '@wavegrid/scene', '@wavegrid/constructive-3d']
  );
});

test('findMissingWorkspaceDeps detects internal deps not yet published on npm', () => {
  const layout = {
    name: '@wavegrid/layout',
    version: '1.5.0',
    pkg: {
      dependencies: {
        '@wavegrid/fixture-bindings': 'workspace:*',
        '@wavegrid/stations': 'workspace:*',
      },
    },
  };
  const byName = new Map([
    [layout.name, layout],
    ['@wavegrid/fixture-bindings', { name: '@wavegrid/fixture-bindings', version: '0.1.0', pkg: {} }],
    ['@wavegrid/stations', { name: '@wavegrid/stations', version: '1.2.0', pkg: {} }],
  ]);
  const available = new Map([
    ['@wavegrid/fixture-bindings', new Set()],
    ['@wavegrid/stations', new Set(['1.2.0'])],
  ]);

  assert.deepEqual(findMissingWorkspaceDeps(layout, byName, available), [
    '@wavegrid/fixture-bindings@0.1.0',
  ]);
});

test('parseTagName parses scoped lerna release tags and rejects malformed tags', () => {
  assert.deepEqual(parseTagName('@wavegrid/scene@0.1.0'), {
    name: '@wavegrid/scene',
    version: '0.1.0',
  });
  assert.deepEqual(parseTagName('@wavegrid/constructive-3d@0.2.0-beta.1'), {
    name: '@wavegrid/constructive-3d',
    version: '0.2.0-beta.1',
  });
  assert.throws(() => parseTagName('v1.0.0'));
  assert.throws(() => parseTagName('@wavegrid/scene@not-semver'));
});

test('resolveDistTag keeps prereleases off the latest dist-tag', () => {
  assert.equal(resolveDistTag('1.2.0', null), 'latest');
  assert.equal(resolveDistTag('0.2.0-beta.1', null), 'beta');
  assert.equal(resolveDistTag('1.0.0-rc.2', null), 'rc');
  assert.equal(resolveDistTag('0.2.0-0', null), 'next');
  assert.equal(resolveDistTag('1.2.0-latest.1', null), 'next');
  assert.equal(resolveDistTag('1.2.0-v1.0', null), 'next');
  assert.equal(resolveDistTag('0.2.0-beta.1', 'canary'), 'canary');
  assert.throws(() => resolveDistTag('0.2.0-beta.1', 'latest'), /prerelease/);
});

test('parseArgs parses package lists, flags, and dist-tag', () => {
  const parsed = parseArgs([
    '--package',
    '@wavegrid/scene, c3d',
    '--tag',
    'next',
    '--dry-run',
    '--skip-unregistered',
  ]);
  assert.deepEqual(parsed.packages, ['@wavegrid/scene', 'c3d']);
  assert.equal(parsed.tag, 'next');
  assert.equal(parsed.dryRun, true);
  assert.equal(parsed.skipUnregistered, true);
});
