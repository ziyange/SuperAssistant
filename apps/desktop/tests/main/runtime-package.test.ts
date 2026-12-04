/* global process */
import { existsSync, readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { dirname, posix, resolve } from 'node:path';
import ts from 'typescript';
import { expect, test } from 'vitest';

const repositoryRoot = resolve(dirname(fileURLToPath(import.meta.url)), '../../../..');

test('packaged runtime contains the static relative ESM dependency closure', () => {
  const manifest = JSON.parse(readFileSync(resolve(repositoryRoot, 'apps/desktop/packaging/runtime-manifest.json'), 'utf8')) as {
    entries: { from: string; to: string; kind: string }[];
  };
  const destinations = new Set(manifest.entries.map(entry => entry.to));
  const modules = manifest.entries.filter(entry => entry.to.endsWith('.js'));
  expect(modules.length).toBeGreaterThan(0);
  const missing: string[] = [];
  let dependencies = 0;
  for (const entry of modules) {
    const source = ts.createSourceFile(entry.from, readFileSync(resolve(repositoryRoot, entry.from), 'utf8'), ts.ScriptTarget.Latest, true, ts.ScriptKind.JS);
    for (const statement of source.statements) {
      if (!ts.isImportDeclaration(statement) && !ts.isExportDeclaration(statement)) continue;
      const specifier = statement.moduleSpecifier;
      if (!specifier || !ts.isStringLiteral(specifier) || !specifier.text.startsWith('.')) continue;
      dependencies++;
      const target = posix.normalize(posix.join(posix.dirname(entry.to), specifier.text));
      if (!destinations.has(target)) missing.push(`${entry.to} -> ${target}`);
    }
  }
  expect(dependencies).toBeGreaterThan(0);
  expect(missing).toEqual([]);
});

test('runtime workspace packages expose emitted ESM artifacts', () => {
  expect(existsSync(resolve(repositoryRoot, 'packages/domain/dist/index.js'))).toBe(true);
  expect(existsSync(resolve(repositoryRoot, 'packages/persistence/dist/index.js'))).toBe(true);
  expect(existsSync(resolve(repositoryRoot, 'apps/desktop/dist/main/main.js'))).toBe(true);
  const preload = resolve(repositoryRoot, 'apps/desktop/dist/preload/index.cjs');
  expect(existsSync(preload)).toBe(true);
  execFileSync(process.execPath, ['--check', preload], { cwd: repositoryRoot });
  const source = readFileSync(preload, 'utf8');
  const externalRequires = [...source.matchAll(/\brequire\(["']([^"']+)["']\)/g)].map(match => match[1]);
  expect(externalRequires).toEqual(['electron']);
  expect(source).not.toMatch(/^\s*(?:import|export)\s/m);
  const output = execFileSync(process.execPath, ['--input-type=module', '--eval', "import('@super-assistant/persistence').then((module) => console.log(typeof module.createFoundationDatabase))"], { cwd: repositoryRoot, encoding: 'utf8' });
  expect(output.trim()).toBe('function');
});

test('Codex Adapter package resolves its built supervisor through Node ESM', () => {
  const output = execFileSync(process.execPath, ['--input-type=module', '--eval', "import('@super-assistant/codex-adapter').then((module) => console.log(typeof module.createAppServerDiscoverySupervisor))"], { cwd: repositoryRoot, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
  expect(output.trim()).toBe('function');
});
