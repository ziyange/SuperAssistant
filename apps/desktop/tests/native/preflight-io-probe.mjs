import { Buffer } from 'node:buffer';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import { execFile, execFileSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { dirname, isAbsolute, join, resolve } from 'node:path';
import process from 'node:process';
import { readProjectHead, readProjectHeadAsync, projectGitEnvironment } from '../../dist/main/project-git-baseline.js';
import { fingerprintExecutable } from '../../dist/main/local-goal-draft.js';

// Own public-data fixture only. Report equality predicates, never paths or bytes.
const report = { version: 1, node: process.version };
const fields = ['dev', 'ino', 'size', 'mtimeNs', 'ctimeNs'];
const codes = new Set(['ENOENT','EACCES','EPERM','ENOMEM','EMFILE','ENFILE','ETIMEDOUT','ERR_CHILD_PROCESS_STDIO_MAXBUFFER']);
const safeCode = error => codes.has(error?.code) ? error.code : 'OTHER';
let stage = 'ROOT', folder, parent, identity, handle;
function emit() {
  const line = 'PREFLIGHT_NATIVE_PROBE ' + JSON.stringify(report);
  if (line.length >= 4096) { process.exitCode = 1; process.stdout.write('PREFLIGHT_NATIVE_PROBE {"truncated":true}\n'); }
  else process.stdout.write(line + '\n');
}
try {
  const callerParent = fs.realpathSync(tmpdir());
  parent = fs.realpathSync.native(callerParent);
  folder = fs.mkdtempSync(join(callerParent, 'sa-native-preflight-'));
  identity = fs.lstatSync(folder);
  const canonical = fs.realpathSync(folder), file = join(canonical, 'agent.exe');
  fs.writeFileSync(file, 'approved-binary', { flag: 'wx' });
  stage = 'CANONICAL';
  const asyncRoot = await fsp.realpath(canonical), asyncFile = await fsp.realpath(file);
  const callbackRoot = await new Promise((done, reject) => fs.realpath(canonical, (error, value) => error ? reject(error) : done(value)));
  report.paths = {
    rootNativeEqual: fs.realpathSync.native(canonical) === asyncRoot,
    rootResolveEqual: resolve(canonical) === asyncRoot,
    callbackPreservesCaller: callbackRoot === canonical,
    nativePreservesCaller: fs.realpathSync.native(canonical) === canonical,
    callbackEqualsPromise: callbackRoot === asyncRoot,
    asyncDirectory: (await fsp.stat(canonical)).isDirectory(),
    rootCaseEqual: canonical.toLowerCase() === asyncRoot.toLowerCase(),
    rootSlashEqual: canonical.replaceAll('\\', '/') === asyncRoot.replaceAll('\\', '/'),
    fileNativeEqual: fs.realpathSync.native(file) === asyncFile,
    filePromisePreservesCaller: file === asyncFile,
    fileCallbackPreservesCaller: file === await new Promise((done, reject) => fs.realpath(file, (error, value) => error ? reject(error) : done(value))),
    fileCaseEqual: file.toLowerCase() === asyncFile.toLowerCase(),
    asyncRootNamespaced: asyncRoot.startsWith('\\\\?\\'),
    syncRootNamespaced: canonical.startsWith('\\\\?\\')
  };
  stage = 'FILE';
  handle = await fsp.open(file, 'r');
  const before = await handle.stat({ bigint: true });
  const pathStat = await fsp.stat(file, { bigint: true });
  const syncStat = fs.statSync(file, { bigint: true });
  const data = Buffer.alloc(15);
  const read = await handle.read(data, 0, data.length, 0);
  const after = await handle.stat({ bigint: true });
  report.file = {
    regular: before.isFile(), sizeType: typeof before.size, expectedRead: read.bytesRead === 15,
    handleVsAsyncPath: Object.fromEntries(fields.map(key => [key, before[key] === pathStat[key]])),
    handleVsSyncPath: Object.fromEntries(fields.map(key => [key, before[key] === syncStat[key]])),
    stableAfterRead: Object.fromEntries(fields.map(key => [key, before[key] === after[key]]))
  };
  await handle.close(); handle = undefined;
  stage = 'GIT';
  const env = projectGitEnvironment();
  execFileSync('git', ['init', '--quiet', canonical], { env, timeout: 4000, windowsHide: true, stdio: 'pipe' });
  execFileSync('git', ['-C', canonical, '-c', 'user.name=Fixture', '-c', 'user.email=fixture@example.invalid',
    'commit', '--allow-empty', '-qm', 'base'], { env, timeout: 4000, windowsHide: true, stdio: 'pipe' });
  const gitMetadata = await fsp.lstat(join(canonical, '.git'));
  report.gitMetadataDirectory = gitMetadata.isDirectory();
  const rawGit = {};
  await new Promise(done => {
    const child = execFile('git', ['--no-optional-locks', '--no-replace-objects', '--no-lazy-fetch', '-C', canonical,
      'rev-parse', '--path-format=absolute', '--show-toplevel', '--verify', 'HEAD^{commit}'],
    { env, encoding: 'utf8', timeout: 4000, maxBuffer: 16384, windowsHide: true, shell: false }, (error, output) => {
      rawGit.callbackError = error ? safeCode(error) : null;
      try {
        const parts = output.replace(/\r?\n$/, '').split(/\r?\n/);
        rawGit.lines = parts.length;
        rawGit.absoluteRoot = typeof parts[0] === 'string' && isAbsolute(parts[0]);
        rawGit.rootMatches = !!parts[0] && fs.realpathSync.native(parts[0]) === fs.realpathSync.native(canonical);
        rawGit.commitShape = !!parts[1] && /^(?:[a-f0-9]{40}|[a-f0-9]{64})$/.test(parts[1]);
      } catch (error) { rawGit.parseFailure = safeCode(error); }
    });
    child.once('close', (code, signal) => { rawGit.closeCode = code; rawGit.signalNull = signal === null;
      rawGit.signalType = typeof signal; done(); });
  });
  report.git = rawGit;
  stage = 'API';
  const sync = readProjectHead(canonical), asynchronous = await readProjectHeadAsync(canonical);
  const fingerprint = await fingerprintExecutable(file).catch(() => null);
  const currentFile = fs.statSync(file, { bigint: true });
  report.api = { syncBaseline: sync !== null, asyncBaseline: asynchronous !== null,
    equalBaseline: sync !== null && sync === asynchronous,
    fingerprint: fingerprint !== null,
    correctDigest: fingerprint?.hash === createHash('sha256').update('approved-binary').digest('hex'),
    legacyIdentityPreserved: !!fingerprint && fingerprint.dev === String(currentFile.dev)
      && fingerprint.ino === String(currentFile.ino) && fingerprint.size === String(currentFile.size)
      && fingerprint.modified === String(currentFile.mtimeNs) && fingerprint.changed === String(currentFile.ctimeNs) };
  if (!report.api.equalBaseline || !report.api.correctDigest || !report.api.legacyIdentityPreserved) process.exitCode = 1;
} catch (error) {
  report.setupFailure = { stage, code: safeCode(error) };
  process.exitCode = 1;
} finally {
  if (handle) { try { await handle.close(); } catch { report.closeUncertain = true; process.exitCode = 1; } }
  if (folder && identity) {
    try {
      const current = fs.lstatSync(folder);
      if (current.isDirectory() && !current.isSymbolicLink() && current.dev === identity.dev && current.ino === identity.ino
        && dirname(fs.realpathSync.native(folder)) === parent && /^sa-native-preflight-[a-z0-9]+$/i.test(folder.slice(folder.lastIndexOf('\\') + 1))) {
        fs.rmSync(folder, { recursive: true, force: true }); report.cleanedOwnedFixture = true;
      } else { report.cleanupUncertain = true; process.exitCode = 1; }
    } catch { report.cleanupUncertain = true; process.exitCode = 1; }
  }
  emit();
}
