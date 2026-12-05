import { protectedStartDiagnostics, protectedStartDiagnosticError } from './protected-start-diagnostics.js';
import { execFile, execFileSync } from 'node:child_process';
import { lstatSync, realpath as callbackRealpath, realpathSync, statSync } from 'node:fs';
import { lstat, realpath, stat } from 'node:fs/promises';
import { performance } from 'node:perf_hooks';
import { isAbsolute, join, parse, resolve } from 'node:path';
import process from 'node:process';

export function isFullGitCommit(value: string): boolean {
  return (value.length === 40 || value.length === 64) && !/[^a-f0-9]/.test(value);
}

export function projectGitEnvironment() {
  const env = Object.fromEntries(Object.entries(process.env).filter(([key]) => !/^GIT_/i.test(key)));
  env.GIT_CONFIG_NOSYSTEM = '1';
  env.GIT_CONFIG_GLOBAL = process.platform === 'win32' ? 'NUL' : '/dev/null';
  env.GIT_TERMINAL_PROMPT = '0';
  env.GIT_ALLOW_PROTOCOL = '';
  return env;
}

function isAbsoluteProjectPath(path: string): boolean {
  return isAbsolute(path) && !Array.from(path).some(character => character.charCodeAt(0) < 32) && (process.platform !== 'win32' || /^[a-z]:[\\/]/i.test(path));
}

/** Preserve the registry's classic canonical form without broadening host permissions. */
export async function readCanonicalPreflightPath(path: string): Promise<string> {
  const native = await realpath(path);
  if (native === path) return native;
  // A successful native call may expand a Windows alias that the classic
  // registry intentionally preserves. Errors, including permission denial,
  // propagate above and must never trigger this compatibility path.
  return new Promise((resolvePath, reject) => callbackRealpath(path, (error, canonical) => {
    if (error) reject(error); else resolvePath(canonical);
  }));
}

export function readProjectHead(path: string): string | null {
  const diagnostics = protectedStartDiagnostics('git-baseline');
  diagnostics.emit('start');
  try {
    if (!isAbsoluteProjectPath(path)) { diagnostics.emit('reject', { phase: 'INPUT' }); return null; }
    const canonical = realpathSync(path);
    if (!isAbsoluteProjectPath(canonical) || resolve(path) !== canonical || canonical === parse(canonical).root || !statSync(canonical).isDirectory()) { diagnostics.emit('reject', { phase: 'CANONICAL' }); return null; }
    const metadata = lstatSync(join(canonical, '.git'));
    if (!metadata.isDirectory() && !metadata.isFile()) { diagnostics.emit('reject', { phase: 'METADATA' }); return null; }
    diagnostics.emit('git_start');
    const output = execFileSync('git', [
      '--no-optional-locks', '--no-replace-objects', '--no-lazy-fetch',
      '-C', canonical, 'rev-parse', '--path-format=absolute', '--show-toplevel', '--verify', 'HEAD^{commit}'
    ], { encoding: 'utf8', env: projectGitEnvironment(), timeout: 4000, maxBuffer: 16_384, windowsHide: true, shell: false, stdio: ['ignore', 'pipe', 'ignore'] });
    diagnostics.emit('git_returned');
    const [root, commit, ...extra] = output.replace(/\r?\n$/, '').split(/\r?\n/);
    if (!root || !commit || extra.length || !isAbsoluteProjectPath(root) || !isFullGitCommit(commit)) { diagnostics.emit('reject', { phase: 'FORMAT' }); return null; }
    if (realpathSync.native(root) !== realpathSync.native(canonical)) { diagnostics.emit('reject', { phase: 'ROOT' }); return null; }
    diagnostics.emit('valid');
    return commit;
  } catch (error) {
    diagnostics.emit('failed', protectedStartDiagnosticError(error));
    return null;
  }
}

let activeBaselineReads = 0;
/** Read-only baseline observation, with no temporary Worker or dynamic import. */
export function readProjectHeadAsync(path: string): Promise<string | null> {
  const diagnostics = protectedStartDiagnostics('baseline-read');
  if (typeof path !== 'string' || path.length === 0 || path.length > 32767 || !isAbsoluteProjectPath(path)
    || path.startsWith('\\') || path.startsWith('//') || activeBaselineReads >= 2) return Promise.resolve(null);
  activeBaselineReads++;
  const deadline = performance.now() + 6000;
  return new Promise(resolveResult => {
    let settled = false;
    const finish = (value: string | null) => {
      if (settled) return;
      settled = true; globalThis.clearTimeout(timer); resolveResult(value);
    };
    const timer = globalThis.setTimeout(() => { diagnostics.emit('timeout', { timeoutMs: 6000 }); finish(null); }, 6000);
    timer.unref();
    const read = async (): Promise<string | null> => {
      try {
        diagnostics.emit('start');
        const canonical = await readCanonicalPreflightPath(path);
        if (!isAbsoluteProjectPath(canonical) || resolve(path) !== canonical || canonical === parse(canonical).root
          || !(await stat(canonical)).isDirectory()) return null;
        const metadata = await lstat(join(canonical, '.git'));
        if (!metadata.isDirectory() && !metadata.isFile()) return null;
        diagnostics.emit('git_start');
        const output = await new Promise<string>((resolveOutput, reject) => {
          let callbackDone = false, closed = false;
          let failure: Error | null = null, text = '', closeCode: number | null = null, closeSignal: string | null = null;
          const finish = () => {
            if (!callbackDone || !closed) return;
            if (failure || closeCode !== 0 || closeSignal !== null) reject(failure ?? new Error('BASELINE_UNAVAILABLE'));
            else resolveOutput(text);
          };
          const child = execFile('git', ['--no-optional-locks', '--no-replace-objects', '--no-lazy-fetch',
            '-C', canonical, 'rev-parse', '--path-format=absolute', '--show-toplevel', '--verify', 'HEAD^{commit}'],
          { encoding: 'utf8', env: projectGitEnvironment(), timeout: 4000, maxBuffer: 16_384, windowsHide: true,
            shell: false }, (error, stdout) => { callbackDone = true; failure = error; text = stdout; finish(); });
          // An error callback can precede process close (for example kill EPERM).
          // Keep the slot occupied until close, including after the outer timeout.
          child.once('close', (code, signal) => { closed = true; closeCode = code; closeSignal = signal; finish(); });
        });
        diagnostics.emit('git_returned');
        const [top, commit, ...extra] = output.replace(/\r?\n$/, '').split(/\r?\n/);
        if (!top || !commit || extra.length || !isAbsoluteProjectPath(top) || !isFullGitCommit(commit)) return null;
        if (await realpath(top) !== await realpath(canonical)) return null;
        return commit;
      } catch (error) { diagnostics.emit('failed', protectedStartDiagnosticError(error)); return null; }
      finally { activeBaselineReads--; diagnostics.emit('closed'); }
    };
    void read().then(value => {
      if (settled) return;
      if (performance.now() >= deadline) { diagnostics.emit('timeout', { timeoutMs: 6000 }); finish(null); return; }
      diagnostics.emit('result', { hasResult: value !== null }); finish(value);
    });
  });
}
