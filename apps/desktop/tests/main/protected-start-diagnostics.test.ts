/* eslint-disable no-unused-vars -- controlled OS/Worker boundaries preserve the original callers. */
import { Buffer } from 'node:buffer';
import { randomUUID } from 'node:crypto';
import { chmodSync, lstatSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { tmpdir } from 'node:os';
import process from 'node:process';
import { URL } from 'node:url';
import { afterAll, afterEach, beforeAll, beforeEach, expect, test, vi } from 'vitest';

const state = vi.hoisted(() => ({
  workers: [] as { emit: (event: string, ...args: unknown[]) => boolean; threadId: number; terminate: ReturnType<typeof vi.fn> }[],
  ctorError: false, acl: true, realAcl: false, aclCalls: 0, gitError: false, gitOutput: '',
  gitOptions: undefined as { timeout?: number } | undefined,
  writeError: false, shortWrite: false, openError: false, writes: 0,
  loggerFd: -1, replacementFd: -1, fdReused: false, rootIdentityChanged: false, identityRoot: '',
  dispatchPhase: '', verified: 0, project: ''
}));
vi.mock('node:worker_threads', async importOriginal => {
  const actual = await importOriginal<typeof import('node:worker_threads')>();
  const { EventEmitter } = await import('node:events');
  class ControlledWorker extends EventEmitter {
    threadId: number;
    terminate = vi.fn(async () => 0);
    constructor() {
      super();
      if (state.ctorError) throw Object.assign(new Error('DO_NOT_LOG_WORKER'), { code: 'ENOMEM' });
      this.threadId = state.workers.length + 1;
      state.workers.push(this);
    }
  }
  return { ...actual, Worker: ControlledWorker, isMainThread: true, threadId: 0 };
});
vi.mock('node:child_process', async importOriginal => {
  const actual = await importOriginal<typeof import('node:child_process')>();
  return { ...actual, execFileSync: vi.fn((file: string, args: string[], options: { timeout?: number } = {}) => {
    if (file.endsWith('powershell.exe')) {
      state.aclCalls++;
      if (state.realAcl) return actual.execFileSync(file, args, options);
      return state.acl ? 'ALLOW' : 'DENY';
    }
    if (file !== 'git') throw new Error('Unexpected executable');
    state.gitOptions = options;
    if (state.gitError) throw Object.assign(new Error('DO_NOT_LOG_GIT'), { code: 'ETIMEDOUT', signal: 'SIGTERM', status: null, stdout: 'DO_NOT_LOG_STDOUT' });
    return state.gitOutput;
  }) };
});
vi.mock('node:fs', async importOriginal => {
  const actual = await importOriginal<typeof import('node:fs')>();
  return { ...actual,
    lstatSync: vi.fn((path: string, options?: { bigint?: boolean }) => {
      const stat = options?.bigint ? actual.lstatSync(path, { bigint: true }) : actual.lstatSync(path);
      if (!state.rootIdentityChanged || String(path) !== state.identityRoot) return stat;
      return new Proxy(stat, { get(target, property, receiver) {
        if (property === 'ino') return typeof target.ino === 'bigint' ? target.ino + 1n : target.ino + 1;
        const value = Reflect.get(target, property, receiver);
        return typeof value === 'function' ? value.bind(target) : value;
      } });
    }),
    openSync: vi.fn((path: string, flags: string | number, mode?: number) => {
      if (state.openError && String(path).endsWith('.jsonl')) throw Object.assign(new Error('DO_NOT_LOG_OPEN'), { code: 'ENOSPC' });
      const fd = actual.openSync(path, flags, mode);
      if (String(path).endsWith('.jsonl')) state.loggerFd = fd;
      return fd;
    }),
    fstatSync: vi.fn((fd: number, options: { bigint: true }) => actual.fstatSync(state.fdReused && fd === state.loggerFd ? state.replacementFd : fd, options)),
    closeSync: vi.fn((fd: number) => actual.closeSync(state.fdReused && fd === state.loggerFd ? state.replacementFd : fd)),
    writeSync: vi.fn((fd: number, data: string | Uint8Array) => {
      state.writes++;
      if (state.writeError) throw new Error('DO_NOT_LOG_WRITE');
      const bytes = typeof data === 'string' ? Buffer.from(data) : Buffer.from(data);
      if (state.shortWrite) return actual.writeSync(fd, bytes.subarray(0, Math.max(0, bytes.length - 1)));
      return actual.writeSync(fd, bytes);
    })
  };
});
vi.mock('../../src/main/worktree-service.js', () => ({ GitWorktreeService: class {
  create() {
    if (state.dispatchPhase === 'WORKTREE') throw Object.assign(new Error('DO_NOT_LOG_WORKTREE'), { code: 'EACCES' });
    return { path: state.project };
  }
} }));

const key = 'super-assistant:protected-start-diagnostics:v1';
const temporaryBase = realpathSync(tmpdir());
function fixtureDirectory(base = temporaryBase, allocate: (prefix: string) => string = mkdtempSync) {
  const canonicalBase = realpathSync(base);
  let owned: { path: string; dev: bigint; ino: bigint } | undefined;
  return {
    create() {
      if (owned) throw new Error('Preserve uncertain fixture ownership');
      const path = allocate(join(canonicalBase, 'persistent-diagnostics-fixture-'));
      const identity = lstatSync(path, { bigint: true });
      if (!identity.isDirectory() || identity.isSymbolicLink() || realpathSync(path) !== resolve(path)
          || dirname(realpathSync(path)) !== canonicalBase) throw new Error('Preserve uncertain fixture ownership');
      owned = { path, dev: identity.dev, ino: identity.ino };
      return path;
    },
    cleanup() {
      if (!owned) return;
      const { path, dev, ino } = owned;
      const current = lstatSync(path, { bigint: true });
      if (!current.isDirectory() || current.isSymbolicLink() || current.dev !== dev || current.ino !== ino
          || realpathSync(path) !== resolve(path) || dirname(realpathSync(path)) !== canonicalBase
          || realpathSync(base) !== canonicalBase) throw new Error('Preserve uncertain fixture ownership');
      rmSync(path, { recursive: true });
      owned = undefined;
    }
  };
}
const fixture = fixtureDirectory();
let parent: string;
let root: string;
const ownedWorkers: import('node:worker_threads').Worker[] = [];
const head = 'a'.repeat(40);
const fingerprint = { hash: 'a'.repeat(64), dev: '1', ino: '2', size: '42', modified: '3', changed: '4' };
type Row = { event: string; component: string; [key: string]: unknown };
function files(): string[] { return readdirSync(root).filter(name => /^protected-start-\d{3}\.jsonl$/.test(name)); }
function rows(): Row[] {
  return files().flatMap(name => readFileSync(join(root, name), 'utf8').split('\n').filter(Boolean).map(line => JSON.parse(line) as Row));
}
async function diagnostic() { return import('../../src/main/protected-start-diagnostics.js'); }

// Temporary readonly collector correction authorized by TASK-881; restored after one CI.
const ownerContextSourceV2 = String.raw`using System;
using System.Collections.Generic;
using System.ComponentModel;
using System.Runtime.InteropServices;
using System.Security.Principal;
public sealed class Task881FieldErrorV2 {
  public int informationClass;
  public int errorCode;
  public int capacity;
  public int needed;
  public string stage;
}
public sealed class Task881TokenSnapshotV2 {
  public string userSid;
  public string ownerSid;
  public string integritySid;
  public int? tokenType;
  public int? elevationType;
  public bool? elevated;
  public long? administratorAttributes;
  public string status = "UNAVAILABLE";
  public List<Task881FieldErrorV2> errors = new List<Task881FieldErrorV2>();
}
public static class Task881TokenReaderV2 {
  [StructLayout(LayoutKind.Sequential)] public struct GroupEntry { public IntPtr sid; public uint attributes; }
  [StructLayout(LayoutKind.Sequential)] public struct FirstGroup { public uint count; public GroupEntry first; }
  [DllImport("kernel32.dll", SetLastError=true)] static extern IntPtr OpenProcess(uint access, bool inherit, int processId);
  [DllImport("advapi32.dll", SetLastError=true)] static extern bool OpenProcessToken(IntPtr process, uint access, out IntPtr token);
  [DllImport("advapi32.dll", SetLastError=true)] static extern bool GetTokenInformation(IntPtr token, int kind, IntPtr data, int size, out int needed);
  [DllImport("kernel32.dll", SetLastError=true)] static extern bool CloseHandle(IntPtr handle);
  sealed class ReadFailure : Exception {
    public readonly Task881FieldErrorV2 detail;
    public ReadFailure(int kind, int code, int capacity, int needed, string stage) {
      detail = new Task881FieldErrorV2 { informationClass=kind, errorCode=code, capacity=capacity, needed=needed, stage=stage };
    }
  }
  sealed class QueryBuffer : IDisposable {
    public readonly IntPtr data;
    public readonly int length;
    public readonly int capacity;
    public QueryBuffer(IntPtr data, int length, int capacity) { this.data=data; this.length=length; this.capacity=capacity; }
    public void Dispose() { Marshal.FreeHGlobal(data); }
  }
  static QueryBuffer Information(IntPtr token, int kind, int capacity) {
    if (capacity < 4 || capacity > 65536) throw new ReadFailure(kind, 13, capacity, 0, "CAPACITY");
    IntPtr data = Marshal.AllocHGlobal(capacity);
    try {
      int needed;
      if (!GetTokenInformation(token, kind, data, capacity, out needed))
        throw new ReadFailure(kind, Marshal.GetLastWin32Error(), capacity, needed, "QUERY");
      if (needed < 4 || needed > capacity) throw new ReadFailure(kind, 13, capacity, needed, "LENGTH");
      return new QueryBuffer(data, needed, capacity);
    } catch { Marshal.FreeHGlobal(data); throw; }
  }
  static string ReadSid(QueryBuffer buffer, IntPtr sid, int kind) {
    long offset = sid.ToInt64() - buffer.data.ToInt64();
    if (offset < 0 || offset + 8 > buffer.length) throw new ReadFailure(kind, 13, buffer.capacity, buffer.length, "SID_BOUNDS");
    int length = 8 + 4 * Marshal.ReadByte(sid, 1);
    if (length > 68 || offset + length > buffer.length) throw new ReadFailure(kind, 13, buffer.capacity, buffer.length, "SID_LENGTH");
    return new SecurityIdentifier(sid).Value;
  }
  static string Sid(IntPtr token, int kind) {
    using (QueryBuffer buffer = Information(token, kind, 65536)) {
      if (buffer.length < IntPtr.Size) throw new ReadFailure(kind, 13, buffer.capacity, buffer.length, "POINTER");
      return ReadSid(buffer, Marshal.ReadIntPtr(buffer.data), kind);
    }
  }
  static int Number(IntPtr token, int kind) {
    using (QueryBuffer buffer = Information(token, kind, 4)) {
      if (buffer.length != 4) throw new ReadFailure(kind, 13, 4, buffer.length, "NUMBER");
      return Marshal.ReadInt32(buffer.data);
    }
  }
  static long AdministratorAttributes(IntPtr token) {
    using (QueryBuffer buffer = Information(token, 2, 65536)) {
      int count = Marshal.ReadInt32(buffer.data);
      int offset = (int)Marshal.OffsetOf(typeof(FirstGroup), "first");
      int stride = Marshal.SizeOf(typeof(GroupEntry));
      if (count < 0 || count > 1024 || offset + count * stride > buffer.length)
        throw new ReadFailure(2, 13, buffer.capacity, buffer.length, "GROUPS");
      for (int i = 0; i < count; i++) {
        IntPtr entry = IntPtr.Add(buffer.data, offset + i * stride);
        if (ReadSid(buffer, Marshal.ReadIntPtr(entry), 2) == "S-1-5-32-544")
          return unchecked((uint)Marshal.ReadInt32(entry, IntPtr.Size));
      }
      return -1;
    }
  }
  static void Capture(Task881TokenSnapshotV2 snapshot, int kind, Action read) {
    try { read(); }
    catch (ReadFailure error) { snapshot.errors.Add(error.detail); }
    catch (Exception error) { snapshot.errors.Add(new Task881FieldErrorV2 {
      informationClass=kind, errorCode=error.HResult, capacity=0, needed=0, stage="COLLECTOR" }); }
  }
  public static Task881TokenSnapshotV2 Read(int processId) {
    Task881TokenSnapshotV2 snapshot = new Task881TokenSnapshotV2();
    IntPtr process = OpenProcess(0x1000, false, processId);
    if (process == IntPtr.Zero) {
      snapshot.errors.Add(new Task881FieldErrorV2 { informationClass=0, errorCode=Marshal.GetLastWin32Error(), stage="OPEN_PROCESS" });
      return snapshot;
    }
    try {
      IntPtr token;
      if (!OpenProcessToken(process, 0x0008, out token)) {
        snapshot.errors.Add(new Task881FieldErrorV2 { informationClass=0, errorCode=Marshal.GetLastWin32Error(), stage="OPEN_TOKEN" });
        return snapshot;
      }
      try {
        Capture(snapshot, 1, () => snapshot.userSid = Sid(token, 1));
        Capture(snapshot, 4, () => snapshot.ownerSid = Sid(token, 4));
        Capture(snapshot, 25, () => snapshot.integritySid = Sid(token, 25));
        Capture(snapshot, 8, () => snapshot.tokenType = Number(token, 8));
        Capture(snapshot, 18, () => snapshot.elevationType = Number(token, 18));
        Capture(snapshot, 20, () => snapshot.elevated = Number(token, 20) != 0);
        Capture(snapshot, 2, () => snapshot.administratorAttributes = AdministratorAttributes(token));
        snapshot.status = snapshot.errors.Count == 0 ? "COMPLETE" : "PARTIAL";
      } finally { CloseHandle(token); }
    } finally { CloseHandle(process); }
    return snapshot;
  }
}
`;
function ownerContextProbeV2(): string {
  return `& {
$task881Context=[ordered]@{schema=2;directoryOwnerSid=$old.GetOwner([Security.Principal.SecurityIdentifier]).Value;effectiveUserSid=$sid.Value;impersonationLevel=[Security.Principal.WindowsIdentity]::GetCurrent().ImpersonationLevel.ToString();directoryRulesProtected=$old.AreAccessRulesProtected;nodeProcessId=${process.pid};powerShellProcessId=$PID;nodeToken=$null;powerShellToken=$null;compileError=0;nodeError=0;powerShellError=0;stage='COMPILE'}
try {
$task881Source=@'
${ownerContextSourceV2}
'@
Add-Type -TypeDefinition $task881Source -ErrorAction Stop
} catch {$task881Context.compileError=$_.Exception.HResult}
if($task881Context.compileError -eq 0){
try {$task881Context.nodeToken=[Task881TokenReaderV2]::Read(${process.pid})} catch {$task881Context.nodeError=$_.Exception.HResult}
try {$task881Context.powerShellToken=[Task881TokenReaderV2]::Read($PID)} catch {$task881Context.powerShellError=$_.Exception.HResult}
$task881Context.stage='PARTIAL'
if($task881Context.nodeToken.status -eq 'COMPLETE' -and $task881Context.powerShellToken.status -eq 'COMPLETE'){$task881Context.stage='COMPLETE'}
}
$task881Json=$task881Context|ConvertTo-Json -Compress -Depth 5
if($task881Json.Length -le 4096){[Console]::Error.WriteLine('SA_TASK881_OWNER_CONTEXT_V2 '+$task881Json)}else{[Console]::Error.WriteLine('SA_TASK881_OWNER_CONTEXT_V2 {"schema":2,"stage":"OUTPUT_LIMIT"}')}
};
`;
}

beforeAll(async () => {
  parent = fixture.create();
  if (process.platform === 'win32') {
    const { execFileSync } = await vi.importActual<typeof import('node:child_process')>('node:child_process');
    const script = "$ErrorActionPreference='Stop';[Console]::InputEncoding=[Text.UTF8Encoding]::new($false);$p=[Console]::In.ReadToEnd();$sid=[Security.Principal.WindowsIdentity]::GetCurrent().User;$old=[IO.Directory]::GetAccessControl($p);if($old.GetOwner([Security.Principal.SecurityIdentifier]).Value -ne $sid.Value){throw 'Fixture owner mismatch'};$a=New-Object Security.AccessControl.DirectorySecurity;$a.SetAccessRuleProtection($true,$false);foreach($id in @($sid.Value,'S-1-5-18','S-1-5-32-544')){$s=New-Object Security.Principal.SecurityIdentifier($id);$r=New-Object Security.AccessControl.FileSystemAccessRule($s,'FullControl','ContainerInherit,ObjectInherit','None','Allow');$a.AddAccessRule($r)};[IO.Directory]::SetAccessControl($p,$a)";
    const collectOwnerContext = process.env.GITHUB_ACTIONS === 'true' && process.env.GITHUB_REPOSITORY === 'ziyange/SuperAssistant'
      && process.env.GITHUB_REF === 'refs/heads/codex/phase-007-recovery-observation' && process.env.GITHUB_EVENT_NAME === 'push'
      && process.env.GITHUB_RUN_ATTEMPT === '1';
    const command = collectOwnerContext ? script.replace('if($old.GetOwner', ownerContextProbeV2() + 'if($old.GetOwner') : script;
    execFileSync(join(process.env.SystemRoot!, 'System32/WindowsPowerShell/v1.0/powershell.exe'), ['-NoLogo','-NoProfile','-NonInteractive','-Command',command], { input: parent, encoding: 'utf8', timeout: 5000, windowsHide: true });
  }
});
beforeEach(async () => {
  vi.resetModules();
  Object.assign(state, { workers: [], ctorError: false, acl: true, realAcl: false, aclCalls: 0, gitError: false, gitOptions: undefined,
    writeError: false, shortWrite: false, openError: false, writes: 0, loggerFd: -1, replacementFd: -1, fdReused: false, rootIdentityChanged: false, identityRoot: '', dispatchPhase: '', verified: 0 });
  const { setEnvironmentData } = await vi.importActual<typeof import('node:worker_threads')>('node:worker_threads');
  setEnvironmentData(key, undefined);
  root = join(parent, 'sa-task881-diagnostics-' + randomUUID().replaceAll('-', ''));
  mkdirSync(root, { mode: 0o700 });
  writeFileSync(join(root, 'protected-start-diagnostics.json'), '{"version":1}', { flag: 'wx', mode: 0o600 });
  vi.stubEnv('TEMP', root);
  state.project = join(root, 'project');
  mkdirSync(state.project); mkdirSync(join(state.project, '.git'));
  state.gitOutput = state.project + '\n' + head + '\n';
});
afterEach(async () => {
  for (const worker of ownedWorkers.splice(0)) { if (worker.threadId !== -1) await worker.terminate(); }
  (await diagnostic()).closeProtectedStartDiagnostics();
  const { setEnvironmentData } = await vi.importActual<typeof import('node:worker_threads')>('node:worker_threads');
  setEnvironmentData(key, undefined);
  vi.useRealTimers(); vi.unstubAllEnvs();
});
afterAll(() => fixture.cleanup());

test('fixture lifecycle: default allocation is independent of repository evidence directories', () => {
  const directory = fixtureDirectory();
  const path = directory.create();
  try { expect(dirname(realpathSync(path))).toBe(temporaryBase); }
  finally { directory.cleanup(); }
});
test('fixture lifecycle: allocation failure keeps the original error and cleanup is harmless', () => {
  const error = Object.assign(new Error('FIXTURE_CREATE_FAILED'), { code: 'ENOENT' });
  const directory = fixtureDirectory(root, () => { throw error; });
  expect(() => directory.create()).toThrow(error);
  expect(() => directory.cleanup()).not.toThrow();
});
test('fixture lifecycle: initialization failure only removes the owned directory', () => {
  const sentinel = join(root, 'unrelated'); writeFileSync(sentinel, 'preserve');
  const directory = fixtureDirectory(root);
  const path = directory.create();
  const error = new Error('FIXTURE_INITIALIZATION_FAILED');
  expect(() => { try { throw error; } finally { directory.cleanup(); } }).toThrow(error);
  expect(readdirSync(root)).not.toContain(path.split(/[\\/]/).at(-1));
  expect(readFileSync(sentinel, 'utf8')).toBe('preserve');
});
test('fixture lifecycle: changed identity is retained instead of recursively removed', () => {
  const directory = fixtureDirectory(root);
  const path = directory.create();
  state.rootIdentityChanged = true; state.identityRoot = path;
  try {
    expect(() => directory.cleanup()).toThrow('Preserve uncertain fixture ownership');
    expect(lstatSync(path).isDirectory()).toBe(true);
  } finally { state.rootIdentityChanged = false; directory.cleanup(); }
});
test('fixture lifecycle: separate owners get distinct exclusive directories', () => {
  const first = fixtureDirectory(root); const second = fixtureDirectory(root);
  const a = first.create(); const b = second.create();
  try {
    expect(a).not.toBe(b);
    writeFileSync(join(a, 'owned'), 'first');
    first.cleanup();
    expect(lstatSync(b).isDirectory()).toBe(true);
  } finally { second.cleanup(); }
});
test('fixture lifecycle: an unverified non-directory is preserved on initialization failure', () => {
  const path = join(root, 'unrelated-file'); writeFileSync(path, 'preserve');
  const directory = fixtureDirectory(root, () => path);
  expect(() => directory.create()).toThrow('Preserve uncertain fixture ownership');
  expect(() => directory.cleanup()).not.toThrow();
  expect(readFileSync(path, 'utf8')).toBe('preserve');
});

test('ordinary TEMP creates no logger file and does not query permissions', async () => {
  vi.stubEnv('TEMP', parent);
  (await diagnostic()).protectedStartDiagnostics('dispatch').emit('failed', { code: 'EACCES' });
  expect(files()).toEqual([]); expect(state.aclCalls).toBe(0);
});
test.each(['missing', 'extra', 'version'] as const)('explicit marker %s disables capture', async kind => {
  const marker = join(root, 'protected-start-diagnostics.json');
  if (kind === 'missing') rmSync(marker); else writeFileSync(marker, kind === 'extra' ? '{"version":1,"payload":"DO_NOT_LOG"}' : '{"version":2}');
  (await diagnostic()).protectedStartDiagnostics('dispatch').emit('start');
  expect(files()).toEqual([]); expect(state.aclCalls).toBe(0);
});
test('private root admits a real fixed event and only bounded metadata', async () => {
  const d = await diagnostic();
  d.protectedStartDiagnostics('dispatch').emit('failed', { phase: 'WORKTREE', code: 'EACCES', bytes: 10, payload: 'DO_NOT_LOG_PAYLOAD', path: 'DO_NOT_LOG_PATH' });
  expect(rows()).toEqual([expect.objectContaining({ component: 'dispatch', event: 'failed', phase: 'WORKTREE', code: 'EACCES', bytes: 10 })]);
  expect(JSON.stringify(rows())).not.toContain('DO_NOT_LOG');
});
test.each(['plain','unicode'] as const)('actual current-user permissions admit the %s private fixture root', async variant => {
  if (variant === 'unicode') {
    const prefix = join(parent, '诊断私有根'); mkdirSync(prefix);
    root = join(prefix, 'sa-task881-diagnostics-' + randomUUID().replaceAll('-', '')); mkdirSync(root, { mode: 0o700 });
    writeFileSync(join(root,'protected-start-diagnostics.json'), '{"version":1}', { mode: 0o600, flag: 'wx' }); vi.stubEnv('TEMP',root);
  }
  state.realAcl = true;
  (await diagnostic()).protectedStartDiagnostics('dispatch').emit('start');
  expect(rows()).toEqual([expect.objectContaining({ event: 'start' })]);
});
test('a denied private-root check creates no evidence or Worker configuration', async () => {
  state.acl = false;
  if (process.platform !== 'win32') chmodSync(root, 0o755);
  (await diagnostic()).protectedStartDiagnostics('dispatch').emit('start');
  const { getEnvironmentData } = await vi.importActual<typeof import('node:worker_threads')>('node:worker_threads');
  expect(files()).toEqual([]); expect(getEnvironmentData(key)).toBeUndefined();
});
test('unknown components and events cannot leak their raw text', async () => {
  const d = await diagnostic();
  d.protectedStartDiagnostics('DO_NOT_LOG_COMPONENT').emit('start');
  d.protectedStartDiagnostics('dispatch').emit('DO_NOT_LOG_EVENT');
  expect(rows()).toEqual([]);
});
test('getters and raw Error text are never evaluated or serialized', async () => {
  const d = await diagnostic(); let invoked = 0;
  const fields = { payload: 'DO_NOT_LOG_PAYLOAD', get code() { invoked++; throw new Error('DO_NOT_LOG_GETTER'); }, bytes: Number.MAX_VALUE };
  const error = Object.defineProperty(new Error('DO_NOT_LOG_MESSAGE'), 'code', { get() { invoked++; throw new Error('DO_NOT_LOG_ERROR'); } });
  expect(() => d.protectedStartDiagnostics('dispatch').emit('failed', fields)).not.toThrow();
  expect(d.protectedStartDiagnosticError(error)).toEqual({ code: 'OTHER', signal: 'OTHER', status: null, cause: 'OTHER' });
  expect(invoked).toBe(0); expect(JSON.stringify(rows())).not.toContain('DO_NOT_LOG');
});
test('hostile descriptors cannot escape into the original caller', async () => {
  const d = await diagnostic();
  const hostile = new Proxy({}, { getOwnPropertyDescriptor() { throw new Error('DO_NOT_LOG_PROXY'); } });
  expect(() => d.protectedStartDiagnostics('dispatch').emit('failed', hostile)).not.toThrow();
  expect(() => d.protectedStartDiagnosticError(hostile)).not.toThrow();
});
test('finite Error codes retain diagnosis while raw details are discarded', async () => {
  const d = await diagnostic();
  expect(d.protectedStartDiagnosticError(Object.assign(new Error('DO_NOT_LOG_MESSAGE'), { code: 'ETIMEDOUT', signal: 'SIGTERM', status: 1, path: 'DO_NOT_LOG_PATH' })))
    .toEqual({ code: 'ETIMEDOUT', signal: 'SIGTERM', status: 1, cause: 'OTHER' });
});
test('exclusive log allocation preserves an occupied file', async () => {
  writeFileSync(join(root, 'protected-start-000.jsonl'), 'existing', { flag: 'wx' });
  (await diagnostic()).protectedStartDiagnostics('dispatch').emit('start');
  expect(readFileSync(join(root, 'protected-start-000.jsonl'), 'utf8')).toBe('existing');
  expect(files()).toHaveLength(2);
});
test('a full 256-file root never overwrites or allocates a 257th file', async () => {
  for (let i = 0; i < 256; i++) writeFileSync(join(root, 'protected-start-' + String(i).padStart(3,'0') + '.jsonl'), 'existing', { flag: 'wx' });
  (await diagnostic()).protectedStartDiagnostics('dispatch').emit('start');
  expect(files()).toHaveLength(256);
  expect(files().every(name => readFileSync(join(root, name), 'utf8') === 'existing')).toBe(true);
});
test('record and byte caps stop capture with an explicit limit event', async () => {
  const log = (await diagnostic()).protectedStartDiagnostics('dispatch');
  for (let i = 0; i < 400; i++) log.emit('start', { worker: i });
  const captured = rows();
  expect(captured).toHaveLength(96); expect(captured.at(-1)).toMatchObject({ event: 'capture_limit' });
  const dense = (await diagnostic()).protectedStartDiagnostics('fingerprint-worker');
  for (let i = 0; i < 400; i++) dense.emit('failed', { phase: 'VALIDATE_RECEIPT', code: 'ERR_CHILD_PROCESS_STDIO_MAXBUFFER',
    cause: 'PROTECTED_AUTHORITY_UNAVAILABLE', signal: 'SIGTERM', worker: 2147483647, bytes: 1048576, status: 4294967295,
    timeoutMs: 6000, hasResult: true, settled: false, isNull: false, isBuffer: true, terminated: false, childPidPresent: false });
  const bounded = rows().filter(row => row.component === 'fingerprint-worker');
  expect(bounded.length).toBeLessThan(96); expect(bounded.at(-1)).toMatchObject({ event: 'capture_limit', limit: 'bytes' });
  expect(files().every(name => Buffer.byteLength(readFileSync(join(root,name))) <= 16384)).toBe(true);
});
test.each(['open', 'write', 'short'] as const)('%s failure never propagates and disables the sink', async mode => {
  if (mode === 'open') state.openError = true;
  const log = (await diagnostic()).protectedStartDiagnostics('dispatch');
  state.writeError = mode === 'write'; state.shortWrite = mode === 'short';
  expect(() => log.emit('start')).not.toThrow();
  const writes = state.writes;
  expect(() => log.emit('start')).not.toThrow(); expect(state.writes).toBe(writes);
});
test('root replacement stops writes through the old descriptor', async () => {
  const d = await diagnostic(), log = d.protectedStartDiagnostics('dispatch'); log.emit('start');
  const before = files(); expect(before).toHaveLength(1);
  state.identityRoot = root; state.rootIdentityChanged = true;
  try {
    expect(() => log.emit('start')).not.toThrow(); expect(log.enabled).toBe(false);
    expect(readFileSync(join(root, before[0]!), 'utf8').trim().split('\n')).toHaveLength(1);
    const late = d.protectedStartDiagnostics('git-baseline'); late.emit('start');
    expect(late.enabled).toBe(false); expect(files()).toEqual(before);
  } finally { state.rootIdentityChanged = false; }
});
test.each(['emit','close'] as const)('FD reuse during %s preserves the replacement business descriptor', async mode => {
  const fs = await vi.importActual<typeof import('node:fs')>('node:fs');
  const d = await diagnostic(), log = d.protectedStartDiagnostics('dispatch');
  const original = state.loggerFd;
  expect(log.enabled).toBe(true); expect(original).toBeGreaterThanOrEqual(0);
  const replacement = fs.openSync(join(root,'business.txt'), 'wx', 0o600);
  state.replacementFd = replacement; state.fdReused = true;
  try {
    if (mode === 'emit') log.emit('start'); else d.closeProtectedStartDiagnostics();
    expect(fs.writeSync(replacement, Buffer.from('business'))).toBe(8);
    expect(readFileSync(join(root,'business.txt'), 'utf8')).toBe('business');
  } finally {
    state.fdReused = false;
    for (const fd of [original,replacement]) { if (fd >= 0) { try { fs.closeSync(fd); } catch { /* captured test-owned handles only */ } } }
  }
});
test('an actual Node Worker inherits only the validated capture configuration', async () => {
  const d = await diagnostic(); d.protectedStartDiagnostics('dispatch').emit('start');
  const { Worker } = await vi.importActual<typeof import('node:worker_threads')>('node:worker_threads');
  const url = new URL('../../dist/main/protected-start-diagnostics.js', import.meta.url).href;
  const worker = new Worker("const{workerData}=require('node:worker_threads');import(workerData).then(m=>{m.protectedStartDiagnostics('git-baseline').emit('start');m.closeProtectedStartDiagnostics()});", { eval: true, workerData: url, execArgv: [] });
  ownedWorkers.push(worker);
  await new Promise<void>((resolve, reject) => { worker.once('error', reject); worker.once('exit', code => code === 0 ? resolve() : reject(new Error('Controlled Worker failed'))); });
  expect(rows()).toEqual(expect.arrayContaining([expect.objectContaining({ component: 'git-baseline', event: 'start', threadId: expect.any(Number) })]));
  expect(rows().find(row => row.component === 'git-baseline')!.threadId).toBeGreaterThan(0);
});

test.each([0, 1])('baseline message waits for exit %s and retains original result', async code => {
  const { readProjectHeadAsync } = await import('../../src/main/async-project-baseline.js');
  let settled = false; const op = readProjectHeadAsync(state.project).finally(() => { settled = true; });
  const worker = state.workers.at(-1)!;
  worker.emit('message', head); await Promise.resolve(); expect(settled).toBe(false);
  const id = worker.threadId; worker.threadId = -1;
  worker.emit('exit', code); expect(await op).toBe(code === 0 ? head : null);
  expect(rows()).toEqual(expect.arrayContaining([expect.objectContaining({ component: 'baseline-worker', event: 'message', hasResult: true }), expect.objectContaining({ component: 'baseline-worker', event: 'exit', worker: id, code })]));
});
test('baseline error keeps null and records finite error identity', async () => {
  const { readProjectHeadAsync } = await import('../../src/main/async-project-baseline.js');
  const op = readProjectHeadAsync(state.project); const worker = state.workers.at(-1)!;
  worker.emit('error', Object.assign(new Error('DO_NOT_LOG_WORKER'), { code: 'ENOMEM' }));
  expect(await op).toBeNull(); worker.emit('exit', 1);
  expect(rows()).toEqual(expect.arrayContaining([expect.objectContaining({ event: 'error', code: 'ENOMEM' })]));
});
test('baseline still times out at exactly 6000ms after a message without exit', async () => {
  const { readProjectHeadAsync } = await import('../../src/main/async-project-baseline.js');
  vi.useFakeTimers();
  let settled = false; const op = readProjectHeadAsync(state.project).finally(() => { settled = true; }); const worker = state.workers.at(-1)!;
  worker.emit('message', head); await vi.advanceTimersByTimeAsync(5999); expect(settled).toBe(false);
  await vi.advanceTimersByTimeAsync(1); expect(await op).toBeNull(); expect(worker.terminate).toHaveBeenCalledTimes(1); worker.emit('exit',1);
  expect(rows()).toEqual(expect.arrayContaining([expect.objectContaining({ event: 'timeout', timeoutMs: 6000, hasResult: true })]));
});
test.each(['baseline', 'fingerprint'] as const)('%s constructor failure retains its original rejection', async mode => {
  state.ctorError = true;
  if (mode === 'baseline') expect(await (await import('../../src/main/async-project-baseline.js')).readProjectHeadAsync(state.project)).toBeNull();
  else await expect((await import('../../src/main/local-goal-draft.js')).fingerprintExecutable(state.project)).rejects.toThrow('GOAL_UNAVAILABLE');
  expect(rows()).toEqual(expect.arrayContaining([expect.objectContaining({ event: 'create_error', code: 'ENOMEM' })]));
});
test.each([0, 1])('fingerprint waits for exit %s without changing its result', async code => {
  const { fingerprintExecutable } = await import('../../src/main/local-goal-draft.js');
  const op = fingerprintExecutable(state.project); const checked = code ? expect(op).rejects.toThrow('GOAL_UNAVAILABLE') : expect(op).resolves.toEqual(fingerprint);
  const worker = state.workers.at(-1)!; const id = worker.threadId; worker.emit('message', fingerprint); worker.threadId = -1; worker.emit('exit', code); await checked;
  expect(rows()).toEqual(expect.arrayContaining([expect.objectContaining({ component: 'fingerprint-worker', event: 'exit', worker: id, code, hasResult: true })]));
});
test('fingerprint still times out at exactly 5000ms without masking the error', async () => {
  const { fingerprintExecutable } = await import('../../src/main/local-goal-draft.js');
  vi.useFakeTimers();
  let settled = false; const op = fingerprintExecutable(state.project); const checked = expect(op).rejects.toThrow('GOAL_UNAVAILABLE').finally(() => { settled = true; });
  const worker = state.workers.at(-1)!; worker.emit('message', fingerprint);
  await vi.advanceTimersByTimeAsync(4999); expect(settled).toBe(false);
  await vi.advanceTimersByTimeAsync(1); await checked; worker.emit('exit',1);
  expect(rows()).toEqual(expect.arrayContaining([expect.objectContaining({ event: 'timeout', timeoutMs: 5000, hasResult: true })]));
});
test('Git failure keeps the 4000ms boundary and null result without raw error data', async () => {
  state.gitError = true;
  const { readProjectHead } = await import('../../src/main/project-git-baseline.js');
  expect(readProjectHead(state.project)).toBeNull(); expect(state.gitOptions?.timeout).toBe(4000);
  expect(rows()).toEqual(expect.arrayContaining([expect.objectContaining({ component: 'git-baseline', event: 'failed', code: 'ETIMEDOUT', signal: 'SIGTERM' })]));
  expect(JSON.stringify(rows())).not.toContain('DO_NOT_LOG');
});
test('valid Git result remains unchanged with a complete stage trail', async () => {
  const { readProjectHead } = await import('../../src/main/project-git-baseline.js');
  expect(readProjectHead(state.project)).toBe(head);
  expect(rows().map(row => row.event)).toEqual(['start','git_start','git_returned','valid']);
});
test('claim rejection remains IDLE and never enters native client creation', async () => {
  const { FixtureProtectedDispatch } = await import('../../src/main/fixture-protected-dispatch.js');
  const authority = { async claimQueuedContext() { throw new Error('PROTECTED_AUTHORITY_UNAVAILABLE'); } };
  const dispatch = new FixtureProtectedDispatch(authority as unknown as ConstructorParameters<typeof FixtureProtectedDispatch>[0], root, 'a'.repeat(64), () => { throw new Error('Unexpected native client'); });
  await expect(dispatch.start({ workspaceId: 'w', projectId: 'p', proposalVersionId: 'proposal' })).rejects.toThrow('FIXTURE_DISPATCH_UNAVAILABLE');
  expect(dispatch.state).toBe('IDLE');
  expect(rows()).toEqual(expect.arrayContaining([expect.objectContaining({ component: 'dispatch', event: 'failed', phase: 'CLAIM', cause: 'PROTECTED_AUTHORITY_UNAVAILABLE' })]));
});
test.each(['WORKTREE','PREPARE_RECEIPT','VERIFY_INITIAL','CREATE_CLIENT','INITIALIZE','VERIFY_CURRENT','START_TURN','VALIDATE_RECEIPT'] as const)(
  'dispatch %s failure records its phase and keeps UNKNOWN quarantine', async phase => {
    state.dispatchPhase = phase;
    const writer = { record: () => true, markUnknown: () => true, dispose() {} };
    const authority = { async claimQueuedContext() { return { claimToken: 'claim', projectId: 'p', taskId: 't', projectPath: state.project, baselineCommit: head, executableVersion: '0.121.0', attemptId: 'original', objective: 'goal' }; },
      async prepareReceipt() { if (phase === 'PREPARE_RECEIPT') throw new Error('DO_NOT_LOG_RECEIPT'); return writer; },
      async verifyClaimedContext() { state.verified++; return !((phase === 'VERIFY_INITIAL' && state.verified === 1) || (phase === 'VERIFY_CURRENT' && state.verified === 2)); }, quarantineClaim: () => true };
    const { FixtureProtectedDispatch } = await import('../../src/main/fixture-protected-dispatch.js');
    const factory = () => {
      if (phase === 'CREATE_CLIENT') throw new Error('DO_NOT_LOG_CLIENT');
      return { async initialize() { if (phase === 'INITIALIZE') throw new Error('DO_NOT_LOG_INITIALIZE'); }, async start() { if (phase === 'START_TURN') throw new Error('DO_NOT_LOG_TURN'); return { threadId: 'thread', turnId: 'turn', cwd: state.project, principalHash: 'a'.repeat(64) }; }, dispose() {} };
    };
    const dispatch = new FixtureProtectedDispatch(authority as unknown as ConstructorParameters<typeof FixtureProtectedDispatch>[0], root, 'a'.repeat(64), factory);
    await expect(dispatch.start({ workspaceId: 'w', projectId: 'p', proposalVersionId: 'proposal' })).rejects.toThrow('FIXTURE_OUTCOME_UNKNOWN');
    expect(dispatch.state).toBe('UNKNOWN');
    expect(rows()).toEqual(expect.arrayContaining([expect.objectContaining({ component: 'dispatch', event: 'failed', phase })]));
    expect(JSON.stringify(rows())).not.toContain('DO_NOT_LOG');
  }
);


test('authority diagnostic whitelist retains finite checkpoints without private fields', async () => {
  const d = await diagnostic();
  const phases = ["AUTH_PROJECT", "AUTH_FINGERPRINT_INITIAL", "AUTH_ENVELOPE", "AUTH_PAYLOAD", "AUTH_BASELINE", "AUTH_FINGERPRINT_CURRENT", "AUTH_CONTEXT", "AUTH_SNAPSHOT", "AUTH_BINDING", "AUTH_TAG", "AUTH_REPLAY", "AUTH_LEASE", "AUTH_CLAIM", "AUTH_LEASE_FENCE", "AUTH_CONSENT", "AUTH_COMMIT", "RECEIPT_INPUT", "RECEIPT_PROOF", "RECEIPT_RECHECK", "RECEIPT_PAYLOAD", "RECEIPT_CODEC", "RECEIPT_BINDING"];
  const log = d.protectedStartDiagnostics('authority');
  expect(log.enabled, 'the fixed authority component is required').toBe(true);
  for (const phase of phases) log.emit('failed', { phase, code: 'ETIMEDOUT', message: 'DO_NOT_LOG_MESSAGE', payload: 'DO_NOT_LOG_PAYLOAD', path: 'DO_NOT_LOG_PATH' });
  log.emit('failed', { phase: 'DO_NOT_LOG_PHASE', stack: 'DO_NOT_LOG_STACK' });
  d.protectedStartDiagnostics('DO_NOT_LOG_COMPONENT').emit('failed');
  expect(rows().map(row => row.phase)).toEqual([...phases, undefined]);
  expect(rows().every(row => row.component === 'authority' && row.event === 'failed')).toBe(true);
  expect(JSON.stringify(rows())).not.toContain('DO_NOT_LOG');
});
