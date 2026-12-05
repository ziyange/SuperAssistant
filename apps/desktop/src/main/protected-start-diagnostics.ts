/* eslint-disable no-unused-vars -- the main-only diagnostic port documents the boundary. */
import { Buffer } from 'node:buffer';
import { execFileSync } from 'node:child_process';
import { closeSync, constants, fstatSync, lstatSync, openSync, readFileSync, realpathSync, writeSync } from 'node:fs';
import { basename, isAbsolute, join, resolve } from 'node:path';
import { performance } from 'node:perf_hooks';
import process from 'node:process';
import { getEnvironmentData, isMainThread, setEnvironmentData, threadId } from 'node:worker_threads';

const KEY = 'super-assistant:protected-start-diagnostics:v1';
const MARKER = 'protected-start-diagnostics.json';
const COMPONENTS = new Set(['dispatch','baseline-worker','fingerprint-worker','git-baseline','producer','wrapper','authority','fingerprint-read','baseline-read']);
const EVENTS = new Set(['start','worktree_ready','receipt_prepared','initial_verified','client_created','initialized',
  'current_verified','start_returned','receipt_recorded','created','message','exit','timeout','create_error','error',
  'git_start','git_returned','valid','reject','failed','producer_boot','native_start_begin','native_start_returned',
  'write_begin','write_done','write_failed','read_begin','read_done','read_failed','stop_begin','stop_done','stop_failed',
  'bootstrap','spawn_returned','import_begin','import_end','uncaught','read_ready','closed','result']);
const CODES = new Set(['ENOENT','EACCES','EPERM','ENOMEM','EMFILE','ENFILE','EAGAIN','ETIMEDOUT','ECONNRESET','EPIPE',
  'ERR_MODULE_NOT_FOUND','ERR_WORKER_OUT_OF_MEMORY','ERR_REQUIRE_ESM','ERR_CHILD_PROCESS_STDIO_MAXBUFFER','SQLITE_BUSY','SQLITE_LOCKED','OTHER']);
const SIGNALS = new Set(['SIGTERM','SIGKILL','SIGABRT','SIGINT','OTHER']);
const CAUSES = new Set(['WORKTREE_BASELINE_UNVERIFIED','PROTECTED_RECEIPT_UNAVAILABLE','PROTECTED_AUTHORITY_UNAVAILABLE',
  'Process ownership unavailable','Codex execution outcome unavailable.','OTHER']);
const PHASES = new Set(['CLAIM','WORKTREE','PREPARE_RECEIPT','VERIFY_INITIAL','CREATE_CLIENT','INITIALIZE','VERIFY_CURRENT','START_TURN',
  'VALIDATE_RECEIPT','INPUT','CANONICAL','METADATA','FORMAT','ROOT','BOOTSTRAP','SPAWN_DESCENDANT','WRITE_MARKERS','IMPORT_APP_SERVER',
  'AUTH_PROJECT','AUTH_FINGERPRINT_INITIAL','AUTH_ENVELOPE','AUTH_PAYLOAD','AUTH_BASELINE','AUTH_FINGERPRINT_CURRENT','AUTH_CONTEXT','AUTH_SNAPSHOT','AUTH_BINDING','AUTH_TAG','AUTH_REPLAY','AUTH_LEASE','AUTH_CLAIM','AUTH_LEASE_FENCE','AUTH_CONSENT','AUTH_COMMIT','RECEIPT_INPUT','RECEIPT_PROOF','RECEIPT_RECHECK','RECEIPT_PAYLOAD','RECEIPT_CODEC','RECEIPT_BINDING']);
type Scalar = string | number | boolean | null;
type Root = { path: string; dev: string; ino: string; markerDev: string; markerIno: string };
type Logger = Readonly<{ enabled: boolean; emit: (event: string, fields?: unknown) => void }>;
const OFF: Logger = Object.freeze({ enabled: false, emit() {} });
let session: { root: Root; loggers: Map<string, Logger>; close: (() => void)[] } | undefined;
let attempted = false;
let closed = false;

function own(value: unknown, key: string): unknown {
  if (!value || typeof value !== 'object') return undefined;
  const property = Object.getOwnPropertyDescriptor(value, key);
  return property && 'value' in property ? property.value : undefined;
}
export function protectedStartDiagnosticError(error: unknown): Record<string, Scalar> {
  const result: Record<string, Scalar> = { code: 'OTHER', signal: 'OTHER', status: null, cause: 'OTHER' };
  try {
    const code = own(error, 'code'), signal = own(error, 'signal'), status = own(error, 'status'), message = own(error, 'message');
    if (typeof code === 'string' && code.length <= 48 && CODES.has(code)) result.code = code;
    if (typeof signal === 'string' && SIGNALS.has(signal)) result.signal = signal;
    if (typeof status === 'number' && Number.isSafeInteger(status) && status >= -2147483648 && status <= 4294967295) result.status = status;
    if (typeof message === 'string' && message.length <= 64 && CAUSES.has(message)) result.cause = message;
  } catch { /* Hostile properties cannot change the original error. */ }
  return result;
}
function fields(value: unknown): Record<string, Scalar> {
  const safe: Record<string, Scalar> = {};
  for (const key of ['hasResult','settled','isNull','isBuffer','terminated','childPidPresent']) {
    const item = own(value, key); if (typeof item === 'boolean') safe[key] = item;
  }
  for (const [key, min, max] of [['bytes',-1,1048576],['worker',-1,2147483647],['code',-2147483648,4294967295],['status',-2147483648,4294967295],['timeoutMs',0,60000]] as const) {
    const item = own(value, key);
    if (item === null && key === 'status') safe[key] = null;
    else if (typeof item === 'number' && Number.isSafeInteger(item) && item >= min && item <= max) safe[key] = item;
  }
  for (const [key, values] of [['phase',PHASES],['code',CODES],['signal',SIGNALS],['cause',CAUSES]] as const) {
    const item = own(value, key); if (typeof item === 'string' && item.length <= 64 && values.has(item)) safe[key] = item;
  }
  return safe;
}
function stable(root: Root): boolean {
  const directory = lstatSync(root.path, { bigint: true }), marker = lstatSync(join(root.path, MARKER), { bigint: true });
  return directory.isDirectory() && !directory.isSymbolicLink() && marker.isFile() && !marker.isSymbolicLink()
    && String(directory.dev) === root.dev && String(directory.ino) === root.ino
    && String(marker.dev) === root.markerDev && String(marker.ino) === root.markerIno && realpathSync(root.path) === root.path;
}
function privateRoot(path: string): boolean {
  if (process.platform !== 'win32') {
    const stat = lstatSync(path);
    return typeof process.getuid === 'function' && stat.uid === process.getuid() && (stat.mode & 0o077) === 0;
  }
  const system = process.env.SystemRoot;
  if (!system || !/^[a-z]:[\\/]/i.test(system)) return false;
  // Read only, literal stdin path. No cmdlet/module, profile, policy or ACL modification.
  const script = "$ErrorActionPreference='Stop';[Console]::InputEncoding=[Text.UTF8Encoding]::new($false);$p=[Console]::In.ReadToEnd();$s=[Security.Principal.WindowsIdentity]::GetCurrent().User.Value;$a=[IO.Directory]::GetAccessControl($p);$ok=$a.GetOwner([Security.Principal.SecurityIdentifier]).Value -eq $s;foreach($r in $a.GetAccessRules($true,$true,[Security.Principal.SecurityIdentifier])){if($r.AccessControlType -eq 'Allow' -and $r.IdentityReference.Value -notin @($s,'S-1-5-18','S-1-5-32-544')){$ok=$false}};if($ok){[Console]::Out.Write('ALLOW')}else{[Console]::Out.Write('DENY')}";
  return execFileSync(join(system, 'System32/WindowsPowerShell/v1.0/powershell.exe'), ['-NoLogo','-NoProfile','-NonInteractive','-Command',script],
    { input: path, encoding: 'utf8', timeout: 2000, maxBuffer: 64, windowsHide: true, shell: false, stdio: ['pipe','pipe','pipe'] }).trim() === 'ALLOW';
}
function captureRoot(): Root | undefined {
  const path = process.env.TEMP;
  if (!path || path.length > 4096 || !isAbsolute(path) || path.startsWith('\\\\') || path.startsWith('//')
      || !/^sa-task881-diagnostics-[a-f0-9]{32}$/.test(basename(path)) || resolve(path) !== path || realpathSync(path) !== path) return undefined;
  const directory = lstatSync(path, { bigint: true }), markerPath = join(path, MARKER), marker = lstatSync(markerPath, { bigint: true });
  if (!directory.isDirectory() || directory.isSymbolicLink() || !marker.isFile() || marker.isSymbolicLink() || marker.size > 64n) return undefined;
  const approval: unknown = JSON.parse(readFileSync(markerPath, 'utf8'));
  if (!approval || typeof approval !== 'object' || Object.keys(approval).join(',') !== 'version' || own(approval, 'version') !== 1) return undefined;
  const root: Root = { path, dev: String(directory.dev), ino: String(directory.ino), markerDev: String(marker.dev), markerIno: String(marker.ino) };
  if (isMainThread) {
    if (!privateRoot(path) || !stable(root)) return undefined;
    setEnvironmentData(KEY, Object.freeze({ ...root }));
  } else {
    const inherited: unknown = getEnvironmentData(KEY);
    if (!Object.entries(root).every(([key, value]) => own(inherited, key) === value) || !stable(root)) return undefined;
  }
  return root;
}

/** Internal diagnostic configuration never supplies execution or recovery authority. */
export function protectedStartDiagnostics(component: string): Logger {
  let pendingFd: number | undefined;
  let pendingFile: string | undefined;
  try {
    if (closed || typeof component !== 'string' || component.length > 24 || !COMPONENTS.has(component)) return OFF;
    if (!session) {
      if (attempted) return OFF;
      // Ordinary runtime does not touch the filesystem or inspect permissions.
      if (!/^sa-task881-diagnostics-[a-f0-9]{32}$/.test(basename(process.env.TEMP ?? ''))) return OFF;
      attempted = true;
      const root = captureRoot(); if (!root) return OFF;
      session = { root, loggers: new Map(), close: [] };
    }
    const existing = session.loggers.get(component); if (existing) return existing;
    const root = session.root; if (!stable(root)) return OFF;
    let fd: number | undefined, filename = '';
    for (let slot = 0; slot < 256; slot++) {
      filename = join(root.path, 'protected-start-' + String(slot).padStart(3,'0') + '.jsonl');
      try { fd = openSync(filename, constants.O_CREAT | constants.O_EXCL | constants.O_WRONLY | constants.O_APPEND, 0o600); break; }
      catch (error) { if (own(error, 'code') !== 'EEXIST') break; }
    }
    if (fd === undefined) { session.loggers.set(component, OFF); return OFF; }
    pendingFd = fd;
    pendingFile = filename;
    const descriptor = fd, identity = fstatSync(descriptor, { bigint: true });
    if (!identity.isFile()) throw new Error('Diagnostic descriptor unavailable');
    let stopped = false, count = 0, size = 0;
    const started = performance.now();
    const stop = () => {
      if (stopped) return;
      stopped = true;
      try {
        const current = fstatSync(descriptor, { bigint: true });
        if (current.isFile() && current.dev === identity.dev && current.ino === identity.ino) closeSync(descriptor);
      } catch { /* Ambiguous or recycled descriptors belong to their current owner. */ }
    };
    session.close.push(stop);
    pendingFd = undefined;
    const emit = (event: string, data?: unknown) => {
      if (stopped || typeof event !== 'string' || event.length > 32 || !EVENTS.has(event)) return;
      try {
        const current = lstatSync(filename, { bigint: true });
        const open = fstatSync(descriptor, { bigint: true });
        if (!stable(root) || !current.isFile() || current.isSymbolicLink() || current.dev !== identity.dev || current.ino !== identity.ino
            || !open.isFile() || open.dev !== identity.dev || open.ino !== identity.ino) { stop(); return; }
        const record = { component, event, processId: process.pid, threadId, elapsedMs: Math.max(0, Math.round(performance.now() - started)), ...fields(data) };
        let line = Buffer.from(JSON.stringify(record) + '\n');
        if (line.length > 512) return;
        const limit = count >= 95 ? 'records' : size + line.length > 16384 - 512 ? 'bytes' : undefined;
        if (limit) line = Buffer.from(JSON.stringify({ component, event: 'capture_limit', processId: process.pid, threadId, elapsedMs: record.elapsedMs, limit }) + '\n');
        if (writeSync(descriptor, line) !== line.length) { stop(); return; }
        count++; size += line.length;
        if (limit) stop();
      } catch { stop(); }
    };
    const logger = Object.freeze({ get enabled() { return !stopped; }, emit }); session.loggers.set(component, logger);
    return logger;
  } catch {
    if (pendingFd !== undefined && pendingFile) {
      try {
        const current = fstatSync(pendingFd, { bigint: true }), expected = lstatSync(pendingFile, { bigint: true });
        if (current.isFile() && !expected.isSymbolicLink() && expected.isFile() && current.dev === expected.dev && current.ino === expected.ino) closeSync(pendingFd);
      } catch { /* Preserve an uncertain descriptor for process teardown rather than close another owner. */ }
    }
    session?.loggers.set(component, OFF);
    return OFF;
  }
}
export function closeProtectedStartDiagnostics(): void {
  closed = true;
  if (isMainThread) { try { setEnvironmentData(KEY, undefined); } catch { /* no effect on shutdown */ } }
  for (const close of session?.close ?? []) { try { close(); } catch { /* diagnostics never mask the original result */ } }
}
