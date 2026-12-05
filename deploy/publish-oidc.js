#!/usr/bin/env node
'use strict';

const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');

const EXPECTED_REPO_URL = 'https://github.com/constructive-io/wavegrid';
const DEFAULT_REGISTRY = 'https://registry.npmjs.org';

function normalizeRepoUrl(url) {
  if (typeof url !== 'string') return '';
  return url
    .trim()
    .replace(/^git\+/, '')
    .replace(/\.git$/, '')
    .replace(/\/+$/, '');
}

function loadWorkspacePackages(rootDir) {
  const packagesDir = path.join(rootDir, 'packages');
  const dirs = fs.readdirSync(packagesDir).sort();
  const result = [];

  for (const dir of dirs) {
    const pkgPath = path.join(packagesDir, dir, 'package.json');
    if (!fs.existsSync(pkgPath)) continue;
    const pkg = JSON.parse(fs.readFileSync(pkgPath, 'utf8'));
    result.push({
      dir,
      relDir: `packages/${dir}`,
      name: pkg.name,
      version: pkg.version,
      private: Boolean(pkg.private),
      pkg,
    });
  }

  return result;
}

function validatePublishablePackages(packages, options = {}) {
  const expectedUrl = normalizeRepoUrl(options.expectedRepoUrl || EXPECTED_REPO_URL);
  const errors = [];

  for (const entry of packages) {
    if (entry.private) continue;
    const { name, relDir, pkg } = entry;

    if (!name || !name.startsWith('@wavegrid/')) {
      errors.push(`${relDir}: expected @wavegrid/* package name, got "${name || ''}"`);
    }
    if (pkg.publishConfig?.access !== 'public') {
      errors.push(`${name} (${relDir}): publishConfig.access must be "public"`);
    }
    if (!pkg.license || typeof pkg.license !== 'string' || !pkg.license.trim()) {
      errors.push(`${name} (${relDir}): missing "license" field`);
    }
    if (!pkg.repository || typeof pkg.repository !== 'object') {
      errors.push(`${name} (${relDir}): missing "repository" object (required for npm OIDC provenance)`);
    } else {
      if (pkg.repository.type !== 'git') {
        errors.push(`${name} (${relDir}): repository.type must be "git"`);
      }
      if (normalizeRepoUrl(pkg.repository.url) !== expectedUrl) {
        errors.push(
          `${name} (${relDir}): repository.url must point to ${EXPECTED_REPO_URL}, got "${pkg.repository.url || ''}"`
        );
      }
      if (pkg.repository.directory !== relDir) {
        errors.push(
          `${name} (${relDir}): repository.directory must be "${relDir}", got "${pkg.repository.directory || ''}"`
        );
      }
    }
  }

  return errors;
}

function getInternalWorkspaceDeps(entry, byName) {
  const deps = [];
  const seen = new Set();
  for (const field of ['dependencies', 'optionalDependencies', 'peerDependencies']) {
    for (const depName of Object.keys(entry.pkg[field] || {})) {
      if (depName !== entry.name && byName.has(depName) && !seen.has(depName)) {
        seen.add(depName);
        deps.push(byName.get(depName));
      }
    }
  }
  return deps;
}

function findMissingWorkspaceDeps(entry, byName, availableVersionsByName) {
  const missing = [];
  for (const dep of getInternalWorkspaceDeps(entry, byName)) {
    const available = availableVersionsByName.get(dep.name);
    if (!available || !available.has(dep.version)) {
      missing.push(`${dep.name}@${dep.version}`);
    }
  }
  return missing;
}

function topologicalSort(packages) {
  const byName = new Map(packages.map((p) => [p.name, p]));
  const inDegree = new Map();
  const dependents = new Map();

  for (const p of packages) {
    inDegree.set(p.name, 0);
    dependents.set(p.name, []);
  }

  for (const p of packages) {
    for (const dep of getInternalWorkspaceDeps(p, byName)) {
      dependents.get(dep.name).push(p.name);
      inDegree.set(p.name, inDegree.get(p.name) + 1);
    }
  }

  const ready = [...inDegree.entries()]
    .filter(([, deg]) => deg === 0)
    .map(([name]) => name)
    .sort();

  const ordered = [];
  while (ready.length > 0) {
    const current = ready.shift();
    ordered.push(byName.get(current));
    for (const next of dependents.get(current)) {
      const remaining = inDegree.get(next) - 1;
      inDegree.set(next, remaining);
      if (remaining === 0) {
        ready.push(next);
        ready.sort();
      }
    }
  }

  if (ordered.length !== packages.length) {
    const stuck = packages
      .map((p) => p.name)
      .filter((name) => !ordered.some((o) => o.name === name));
    throw new Error(`Dependency cycle detected among workspace packages: ${stuck.join(', ')}`);
  }

  return ordered;
}

function parseTagName(tagName) {
  if (typeof tagName !== 'string' || !tagName.startsWith('@wavegrid/')) {
    throw new Error(`Invalid release tag "${tagName}": expected "@wavegrid/<pkg>@<version>"`);
  }
  const splitIdx = tagName.lastIndexOf('@');
  if (splitIdx <= 0 || splitIdx === tagName.length - 1) {
    throw new Error(`Invalid release tag "${tagName}": expected "@wavegrid/<pkg>@<version>"`);
  }
  const name = tagName.slice(0, splitIdx);
  const version = tagName.slice(splitIdx + 1);
  if (!/^\d+\.\d+\.\d+(-[0-9A-Za-z.-]+)?(\+[0-9A-Za-z.-]+)?$/.test(version)) {
    throw new Error(`Invalid semver version "${version}" in tag "${tagName}"`);
  }
  return { name, version };
}

function resolveDistTag(version, explicitTag) {
  const match = /^\d+\.\d+\.\d+(?:-([0-9A-Za-z.-]+))?(?:\+[0-9A-Za-z.-]+)?$/.exec(version);
  if (!match) {
    throw new Error(`Invalid semver version "${version}"`);
  }
  const prerelease = match[1] || null;

  if (explicitTag) {
    if (prerelease && explicitTag === 'latest') {
      throw new Error(
        `Refusing to publish prerelease version ${version} to dist-tag "latest"; pass a prerelease tag (e.g. --tag next) or omit --tag`
      );
    }
    return explicitTag;
  }

  if (!prerelease) return 'latest';
  const channel = prerelease.split('.')[0];
  if (
    channel === 'latest' ||
    /^v\d/i.test(channel) ||
    !/^[A-Za-z][0-9A-Za-z-]*$/.test(channel)
  ) {
    return 'next';
  }
  return channel;
}

function parseArgs(argv) {
  const opts = {
    check: false,
    dryRun: false,
    skipUnregistered: false,
    fromTag: null,
    packages: [],
    tag: null,
    registry: DEFAULT_REGISTRY,
  };

  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === '--check') {
      opts.check = true;
    } else if (arg === '--dry-run') {
      opts.dryRun = true;
    } else if (arg === '--skip-unregistered') {
      opts.skipUnregistered = true;
    } else if (arg === '--from-tag') {
      opts.fromTag = argv[++i];
    } else if (arg === '--package') {
      const raw = argv[++i] || '';
      for (const item of raw.split(',')) {
        const trimmed = item.trim();
        if (trimmed && trimmed !== 'all') opts.packages.push(trimmed);
      }
    } else if (arg === '--tag') {
      opts.tag = argv[++i] || null;
    } else if (arg === '--registry') {
      opts.registry = argv[++i] || DEFAULT_REGISTRY;
    } else {
      throw new Error(`Unknown argument: ${arg}`);
    }
  }

  return opts;
}

async function fetchNpmPackageStatus(pkgName, registryUrl = DEFAULT_REGISTRY) {
  const url = `${registryUrl.replace(/\/+$/, '')}/${encodeURIComponent(pkgName)}`;
  const res = await fetch(url, {
    headers: { Accept: 'application/vnd.npm.install-v1+json' },
  });
  if (res.status === 404) {
    return { exists: false, versions: new Set() };
  }
  if (!res.ok) {
    throw new Error(`npm registry returned HTTP ${res.status} for ${pkgName}`);
  }
  const data = await res.json();
  return {
    exists: true,
    versions: new Set(Object.keys(data.versions || {})),
  };
}

function writeStepSummary(rows) {
  const summaryPath = process.env.GITHUB_STEP_SUMMARY;
  if (!summaryPath) return;

  const lines = [
    '### npm OIDC Publish Summary',
    '',
    '| Package | Version | Result |',
    '| --- | --- | --- |',
    ...rows.map((r) => `| \`${r.name}\` | \`${r.version}\` | ${r.status} |`),
    '',
  ];
  fs.appendFileSync(summaryPath, lines.join('\n'), 'utf8');
}

async function main() {
  const rootDir = path.resolve(__dirname, '..');
  const opts = parseArgs(process.argv.slice(2));
  const allPackages = loadWorkspacePackages(rootDir);
  const publishable = allPackages.filter((p) => !p.private);

  const errors = validatePublishablePackages(publishable);
  if (errors.length > 0) {
    console.error('Publish metadata validation failed:');
    for (const err of errors) console.error(`  - ${err}`);
    process.exit(1);
  }

  if (opts.check) {
    console.log(`Publish metadata OK for ${publishable.length} publishable workspace packages.`);
    return;
  }

  let selected;
  if (opts.fromTag) {
    const parsed = parseTagName(opts.fromTag);
    const match = allPackages.find((p) => p.name === parsed.name);
    if (!match) {
      throw new Error(`Tag ${opts.fromTag} refers to unknown workspace package ${parsed.name}`);
    }
    if (match.private) {
      console.log(`Skipping private package ${match.name}@${match.version} (from tag ${opts.fromTag}).`);
      return;
    }
    if (match.version !== parsed.version) {
      throw new Error(
        `Tag version mismatch for ${match.name}: tag is ${parsed.version}, package.json is ${match.version}`
      );
    }
    selected = [match];
  } else if (opts.packages.length > 0) {
    const byName = new Map(publishable.map((p) => [p.name, p]));
    selected = [];
    for (const name of opts.packages) {
      const normalized = name.startsWith('@wavegrid/') ? name : `@wavegrid/${name}`;
      const match = byName.get(normalized);
      if (!match) {
        throw new Error(`Unknown or private workspace package: ${name}`);
      }
      if (!selected.includes(match)) selected.push(match);
    }
    selected = topologicalSort(selected);
  } else {
    selected = topologicalSort(publishable);
  }

  const workspaceByName = new Map(allPackages.map((p) => [p.name, p]));
  const statusCache = new Map();
  const availableVersionsByName = new Map();

  async function getPackageStatus(pkgName) {
    if (!statusCache.has(pkgName)) {
      const st = await fetchNpmPackageStatus(pkgName, opts.registry);
      statusCache.set(pkgName, st);
      availableVersionsByName.set(pkgName, new Set(st.versions));
    }
    return statusCache.get(pkgName);
  }

  const summaryRows = [];

  for (const pkg of selected) {
    const status = await getPackageStatus(pkg.name);

    if (status.exists && status.versions.has(pkg.version)) {
      console.log(`SKIP  ${pkg.name}@${pkg.version} (already published on npm)`);
      summaryRows.push({ name: pkg.name, version: pkg.version, status: 'skipped (already published)' });
      continue;
    }

    if (!status.exists && opts.skipUnregistered) {
      console.log(
        `SKIP  ${pkg.name}@${pkg.version} (not yet registered on npm — initial manual publish + OIDC trusted publisher required)`
      );
      summaryRows.push({ name: pkg.name, version: pkg.version, status: 'skipped (not yet on npm)' });
      continue;
    }

    // Ensure every internal workspace dependency is already available on npm
    // (or was published earlier in this run) so we never publish an uninstallable release.
    for (const dep of getInternalWorkspaceDeps(pkg, workspaceByName)) {
      await getPackageStatus(dep.name);
    }
    const missingDeps = findMissingWorkspaceDeps(pkg, workspaceByName, availableVersionsByName);
    if (missingDeps.length > 0) {
      const reason = `missing workspace dep(s) on npm: ${missingDeps.join(', ')}`;
      if (opts.skipUnregistered) {
        console.log(`SKIP  ${pkg.name}@${pkg.version} (${reason})`);
        summaryRows.push({ name: pkg.name, version: pkg.version, status: `skipped (${reason})` });
        continue;
      }
      if (!opts.dryRun) {
        throw new Error(`Refusing to publish ${pkg.name}@${pkg.version}: ${reason}`);
      }
      console.warn(`WARN  ${pkg.name}@${pkg.version} (${reason})`);
    }

    const distTag = resolveDistTag(pkg.version, opts.tag);
    const args = [
      '--filter',
      pkg.name,
      'publish',
      '--access',
      'public',
      '--no-git-checks',
      '--tag',
      distTag,
    ];
    if (opts.dryRun) args.push('--dry-run');

    const env = { ...process.env };
    if (!env.NODE_AUTH_TOKEN) delete env.NODE_AUTH_TOKEN;
    if (!env.NPM_TOKEN) delete env.NPM_TOKEN;
    if (!opts.dryRun && process.env.GITHUB_ACTIONS === 'true') {
      env.NPM_CONFIG_PROVENANCE = 'true';
    }

    console.log(`${opts.dryRun ? 'DRY  ' : 'PUB  '} ${pkg.name}@${pkg.version} (tag=${distTag})`);
    execFileSync('pnpm', args, { cwd: rootDir, stdio: 'inherit', env });
    availableVersionsByName.get(pkg.name).add(pkg.version);
    summaryRows.push({
      name: pkg.name,
      version: pkg.version,
      status: opts.dryRun ? `dry-run ok (${distTag})` : `published (${distTag})`,
    });
  }

  writeStepSummary(summaryRows);
}

if (require.main === module) {
  main().catch((err) => {
    console.error(err instanceof Error ? err.message : err);
    process.exit(1);
  });
}

module.exports = {
  EXPECTED_REPO_URL,
  normalizeRepoUrl,
  loadWorkspacePackages,
  validatePublishablePackages,
  getInternalWorkspaceDeps,
  findMissingWorkspaceDeps,
  topologicalSort,
  parseTagName,
  resolveDistTag,
  parseArgs,
  fetchNpmPackageStatus,
};
