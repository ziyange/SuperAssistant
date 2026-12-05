/* global setImmediate */
import { execFileSync } from 'node:child_process';
import { mkdtempSync, realpath, realpathSync, rmSync } from 'node:fs';
import { realpath as nativeRealpath } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import process from 'node:process';
import { promisify } from 'node:util';
import { expect, test } from 'vitest';
import { readProjectHeadAsync } from '../../src/main/async-project-baseline.js';
import { projectGitEnvironment } from '../../src/main/project-git-baseline.js';

test('queries the exact Git baseline without blocking the caller event loop', async () => {
  const root = mkdtempSync(join(realpathSync(tmpdir()), 'sa-async-head-'));
  const project = join(root, 'project');
  try {
    execFileSync('git', ['init', '--quiet', project], { env: projectGitEnvironment() });
    execFileSync('git', ['-C', project, '-c', 'user.name=Fixture', '-c', 'user.email=fixture@example.invalid', 'commit', '--allow-empty', '-qm', 'base'], { env: projectGitEnvironment() });
    const expected = execFileSync('git', ['-C', project, 'rev-parse', 'HEAD'], { encoding: 'utf8', env: projectGitEnvironment() }).trim();
    const pending = readProjectHeadAsync(realpathSync(project));
    let eventLoopRan = false;
    await new Promise<void>(resolve => setImmediate(() => { eventLoopRan = true; resolve(); }));
    expect(eventLoopRan).toBe(true);
    const observed = await pending;
    if (observed === null) {
      try {
        const path = realpathSync(project), native = await nativeRealpath(path), callback = await promisify(realpath)(path);
        process.stderr.write('PREFLIGHT_CANONICAL_FAILURE ' + JSON.stringify({
          syncEqualsNative: path === native, syncEqualsCallback: path === callback,
          nativeEqualsSyncNative: native === realpathSync.native(path),
          caseOnlyDifference: path.toLowerCase() === native.toLowerCase(),
          differentDrive: path.slice(0, 2).toLowerCase() !== native.slice(0, 2).toLowerCase()
        }) + '\n');
      } catch { process.stderr.write('PREFLIGHT_CANONICAL_FAILURE {"captureFailed":true}\n'); }
    }
    expect(await pending).toBe(expected);
    expect(await readProjectHeadAsync(root)).toBeNull();
    expect(await readProjectHeadAsync(join(root, 'missing'))).toBeNull();
  } finally { rmSync(root, { recursive: true, force: true }); }
}, 30000);
