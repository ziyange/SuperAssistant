/* eslint-disable no-unused-vars -- Main-only native port signatures. */
import { Buffer } from 'node:buffer';
import { createRequire } from 'node:module';
import { createHash } from 'node:crypto';
import process from 'node:process';
import { execFileSync } from 'node:child_process';
import { lstatSync, realpathSync } from 'node:fs';
import { isAbsolute, join, resolve } from 'node:path';
import { isFullGitCommit, projectGitEnvironment } from './project-git-baseline.js';
import { verifiedRuntimeMember, type VerifiedRuntimeInstallation } from './trusted-runtime-installation.js';

type NativeOwner = {
  write(bytes: Buffer): Promise<void>;
  read(): Promise<Buffer | null>;
  stop(): Promise<string>;
  inspect(): Readonly<Record<string, unknown>>;
  cleanup(): boolean;
  brokerRead(): Promise<Buffer>;
  brokerWrite(bytes: Buffer): Promise<void>;
  brokerClose(): Promise<boolean>;
};
type NativeEffect = { write(relative: string, bytes: Buffer, remainingMs: number): void; check(): boolean; close(): boolean };
type NativeBaselineFile = { read(): Buffer; check(): boolean; close(): boolean };
type Binding = {
  readonly policyId: 'LPAC_REGISTRY_READ_CONSOLE_V1';
  startConfined(executable: string, root: string, attempt: string): NativeOwner;
  verifyConfined(owner: NativeOwner, attempt: string): boolean;
  startBrokerConfined(executable: string, root: string, attempt: string): NativeOwner;
  verifyBroker(owner: NativeOwner, attempt: string): boolean;
  pinEffectRoot(owner: NativeOwner, attempt: string, root: string): NativeEffect;
  pinBaselineFile(path: string): NativeBaselineFile;
};
const constructionToken = Symbol('native-confined-owner');
export const protectedBridgeMember = 'dist/native/protected_mcp_bridge.exe';
const brokerOwners = new WeakMap<object, Readonly<{ attemptId: string; principalHash: string; installation: VerifiedRuntimeInstallation }>>();
const effectRoots = new WeakMap<object, Readonly<{ owner: NativeConfinedOwner; attemptId: string; path: string }>>();
export function nativeBrokerIdentity(value: unknown) {
  if (!value || typeof value !== 'object') return null;
  const identity = brokerOwners.get(value);
  if (!identity) return null;
  try { return (value as NativeConfinedOwner).isCurrentFor(identity.attemptId) ? identity : null; }
  catch { return null; }
}
export function isNativeEffectRootFor(value: unknown, owner: NativeConfinedOwner, attemptId: string, path: string): value is NativeEffectRoot {
  if (!value || typeof value !== 'object') return false;
  const identity = effectRoots.get(value);
  if (!identity || identity.owner !== owner || identity.attemptId !== attemptId || identity.path !== path) return false;
  try { return (value as NativeEffectRoot).isCurrent(); } catch { return false; }
}
/** OS custody only. A caller still needs the authority's final immediate guard. */
export class NativeEffectRoot {
  readonly #effect: NativeEffect;
  private constructor(token: symbol, effect: NativeEffect) {
    if (token !== constructionToken) throw new Error('PROTECTED_EFFECT_DENIED');
    this.#effect = effect;
  }
  static fromOwner(token: symbol, effect: NativeEffect, owner: NativeConfinedOwner, attemptId: string, path: string): NativeEffectRoot {
    if (token !== constructionToken) throw new Error('PROTECTED_EFFECT_DENIED');
    const root = new NativeEffectRoot(token, effect);
    effectRoots.set(root, Object.freeze({ owner, attemptId, path }));
    Object.freeze(root); return root;
  }
  isCurrent(): boolean { return this.#effect.check() === true; }
  write(relative: string, bytes: Buffer, remainingMs: number): void { this.#effect.write(relative, bytes, remainingMs); }
  close(): boolean { try { return this.#effect.close() === true; } catch { return false; } }
}

/** Custody of the approved linked checkout, not a second task-state source.
 * Existing loose task refs are deliberately required. Packed-only refs and
 * configuration includes need a separate supported custody design. */
export class NativeBaselineCustody {
  readonly #owner: NativeConfinedOwner;
  readonly #root: NativeEffectRoot;
  readonly #files: NativeBaselineFile[] = [];
  #closed = false;
  private constructor(owner: NativeConfinedOwner, root: NativeEffectRoot) { this.#owner = owner; this.#root = root; }
  static capture(owner: NativeConfinedOwner, root: NativeEffectRoot,
    input: Readonly<{ attemptId: string; path: string; project: string; branch: string; commit: string }>): NativeBaselineCustody {
    if (!isNativeEffectRootFor(root, owner, input.attemptId, input.path) || !isFullGitCommit(input.commit)
        || !/^codex\/phase-001-[a-z0-9-]+$/.test(input.branch)) throw new Error('PROTECTED_EFFECT_DENIED');
    const custody = new NativeBaselineCustody(owner, root);
    const binding = createRequire(import.meta.url)('../native/process_owner.node') as Binding;
    const pin = (path: string): string => {
      if (custody.#files.length >= 16) throw new Error('PROTECTED_EFFECT_DENIED');
      const file = binding.pinBaselineFile(path); custody.#files.push(file);
      const bytes = file.read();
      try {
        const text = bytes.toString('utf8');
        if (!Buffer.from(text, 'utf8').equals(bytes) || Array.from(text).some(character => {
          const code = character.charCodeAt(0); return code === 127 || (code < 32 && ![9, 10, 13].includes(code));
        })) throw new Error('PROTECTED_EFFECT_DENIED');
        return text;
      } finally { bytes.fill(0); }
    };
    const line = (path: string): string => {
      const text = pin(path);
      if (!/^[^\r\n]+\r?\n?$/.test(text)) throw new Error('PROTECTED_EFFECT_DENIED');
      return text.replace(/\r?\n$/, '');
    };
    const canonical = (base: string, value: string): string => {
      const path = resolve(base, value);
      if (!isAbsolute(path) || realpathSync.native(path).toLowerCase() !== path.toLowerCase()) throw new Error('PROTECTED_EFFECT_DENIED');
      return path;
    };
    const gitLink = (worktree: string): string => {
      const text = line(join(worktree, '.git'));
      if (!text.startsWith('gitdir: ')) throw new Error('PROTECTED_EFFECT_DENIED');
      return canonical(worktree, text.slice(8));
    };
    try {
      const gitdir = gitLink(input.path);
      const common = canonical(gitdir, line(join(gitdir, 'commondir')));
      if (canonical(gitdir, line(join(gitdir, 'gitdir'))).toLowerCase() !== join(input.path, '.git').toLowerCase()
          || line(join(gitdir, 'HEAD')) !== 'ref: refs/heads/' + input.branch) throw new Error('PROTECTED_EFFECT_DENIED');
      const projectMarker = join(input.project, '.git');
      const metadata = lstatSync(projectMarker);
      const sourceGit = metadata.isDirectory() && !metadata.isSymbolicLink() ? canonical(input.project, '.git') : gitLink(input.project);
      const sourceCommon = sourceGit.toLowerCase() === common.toLowerCase() ? sourceGit
        : canonical(sourceGit, line(join(sourceGit, 'commondir')));
      if (sourceCommon.toLowerCase() !== common.toLowerCase()) throw new Error('PROTECTED_EFFECT_DENIED');
      const config = join(common, 'config'); pin(config);
      // Parse the pinned file with Git's grammar, without following includes.
      // A newly created optional config cannot become active under this config.
      const entries = execFileSync('git', ['config', '--file', config, '--no-includes', '--null', '--list'], {
        encoding: 'utf8', env: projectGitEnvironment(), timeout: 4000, maxBuffer: 16384, windowsHide: true, shell: false,
        stdio: ['ignore', 'pipe', 'ignore']
      }).split('\0').filter(Boolean);
      if (entries.some(entry => /^(include\.|includeif\.|extensions\.(worktreeconfig|refstorage)(?:\n|$))/i.test(entry))) throw new Error('PROTECTED_EFFECT_DENIED');
      if (line(join(common, 'refs', 'heads', input.branch)) !== input.commit || !custody.isCurrent()) throw new Error('PROTECTED_EFFECT_DENIED');
      Object.freeze(custody); return custody;
    } catch (cause) {
      const error = new Error('PROTECTED_EFFECT_DENIED', { cause });
      if (!custody.close()) Object.defineProperty(error, 'recovery', { value: custody });
      throw error;
    }
  }
  isCurrent(): boolean {
    try { return !this.#closed && this.#owner.isBrokerCurrent() && this.#root.isCurrent() && this.#files.every(file => file.check() === true); }
    catch { return false; }
  }
  owns(root: NativeEffectRoot): boolean { return root === this.#root && this.isCurrent(); }
  get root(): NativeEffectRoot { return this.#root; }
  close(): boolean {
    this.#closed = true;
    let closed = this.#root.close();
    for (const file of [...this.#files].reverse()) {
      try { if (!file.close()) closed = false; } catch { closed = false; }
    }
    return closed;
  }
}
/** Native instance continuity only: not trusted installation, Grant or terminal authority. */
export class NativeConfinedOwner {
  readonly #binding: Binding;
  readonly #owner: NativeOwner;
  readonly #attempt: string;
  #stopping: Promise<'TERMINATED_UNVERIFIED' | 'UNKNOWN'> | undefined;
  #stopped = false;
  #brokerClosing: Promise<boolean> | undefined;
  private constructor(token: symbol, binding: Binding, owner: NativeOwner, attempt: string) {
    if (token !== constructionToken) throw new Error('Confined owner unavailable');
    this.#binding = binding; this.#owner = owner; this.#attempt = attempt;
  }
  static start(executable: string, newRoot: string, attempt: string): NativeConfinedOwner {
    try {
      if (process.platform !== 'win32') throw new Error('Unsupported platform');
      const value: unknown = createRequire(import.meta.url)('../native/process_owner.node');
      if (!value || typeof value !== 'object' || !('startConfined' in value) || typeof value.startConfined !== 'function'
          || !('verifyConfined' in value) || typeof value.verifyConfined !== 'function'
          || !('policyId' in value) || value.policyId !== 'LPAC_REGISTRY_READ_CONSOLE_V1') throw new Error('Invalid addon');
      const binding = value as Binding;
      const instance = new NativeConfinedOwner(constructionToken, binding, binding.startConfined(executable, newRoot, attempt), attempt);
      Object.freeze(instance);
      return instance;
    } catch (cause) { throw new Error('Confined owner unavailable', { cause }); }
  }
  static async startBroker(installation: VerifiedRuntimeInstallation, newRoot: string, attempt: string): Promise<NativeConfinedOwner> {
    // The source table rejects duck-typed isCurrent/binding objects before native creation.
    const member = verifiedRuntimeMember(installation, protectedBridgeMember);
    if (!member) throw new Error('Confined owner unavailable');
    const binding = createRequire(import.meta.url)('../native/process_owner.node') as Binding;
    if (process.platform !== 'win32' || binding.policyId !== 'LPAC_REGISTRY_READ_CONSOLE_V1'
        || typeof binding.startBrokerConfined !== 'function' || typeof binding.verifyBroker !== 'function'
        || typeof binding.pinEffectRoot !== 'function') throw new Error('Confined owner unavailable');
    const raw = binding.startBrokerConfined(member.path, newRoot, attempt);
    const owner = new NativeConfinedOwner(constructionToken, binding, raw, attempt);
    try {
      const observed = raw.inspect();
      const members = Array.isArray(observed.members) ? observed.members : [];
      if (!members.some(entry => entry && typeof entry === 'object' && entry.kind === 'WORKLOAD' && entry.sha256 === member.sha256)
          || !verifiedRuntimeMember(installation, protectedBridgeMember)) throw new Error('Confined owner unavailable');
      const principalHash = createHash('sha256').update(JSON.stringify([
        attempt, observed.instanceId, observed.packageSid, observed.policyId, member.sha256,
        installation.binding.manifestSha256, installation.binding.policySha256
      ])).digest('hex');
      brokerOwners.set(owner, Object.freeze({ attemptId: attempt, principalHash, installation }));
      Object.freeze(owner); return owner;
    } catch (error) {
      // Keep genuine ownership available to the main caller if cleanup is unknown.
      const stopped = await owner.stop();
      if (stopped !== 'TERMINATED_UNVERIFIED' || !owner.cleanup()) {
        const failure = new Error('Confined owner cleanup incomplete', { cause: error });
        Object.defineProperty(failure, 'recovery', { value: owner });
        throw failure;
      }
      throw error;
    }
  }
  isCurrentFor(attempt: string): boolean {
    try {
      const broker = brokerOwners.get(this);
      return !this.#stopping && attempt === this.#attempt
        && (!broker || verifiedRuntimeMember(broker.installation, protectedBridgeMember) !== null)
        && this.#binding.verifyConfined(this.#owner, this.#attempt) === true;
    }
    catch { return false; }
  }
  inspect(): Readonly<Record<string, unknown>> {
    if (!this.isCurrentFor(this.#attempt)) throw new Error('Confined owner unavailable');
    return Object.freeze({ ...this.#owner.inspect() });
  }
  async write(bytes: Buffer): Promise<void> {
    if (!this.isCurrentFor(this.#attempt)) throw new Error('Confined owner unavailable');
    await this.#owner.write(bytes);
  }
  async read(): Promise<Buffer | null> { return this.#owner.read(); }
  async readBroker(): Promise<Buffer> {
    if (!nativeBrokerIdentity(this) || this.#brokerClosing) throw new Error('Protected broker unavailable');
    return this.#owner.brokerRead();
  }
  async writeBroker(bytes: Buffer): Promise<void> {
    if (!this.isBrokerCurrent()) throw new Error('Protected broker unavailable');
    await this.#owner.brokerWrite(bytes);
  }
  isBrokerCurrent(): boolean {
    try { return !!nativeBrokerIdentity(this) && !this.#brokerClosing && this.#binding.verifyBroker(this.#owner, this.#attempt) === true; }
    catch { return false; }
  }
  closeBroker(): Promise<boolean> {
    this.#brokerClosing ??= Promise.resolve().then(() => this.#owner.brokerClose()).then(value => value === true, () => false);
    return this.#brokerClosing;
  }
  pinEffectRoot(path: string): NativeEffectRoot {
    if (!this.isBrokerCurrent()) throw new Error('PROTECTED_EFFECT_DENIED');
    return NativeEffectRoot.fromOwner(constructionToken, this.#binding.pinEffectRoot(this.#owner, this.#attempt, path), this, this.#attempt, path);
  }
  stop(): Promise<'TERMINATED_UNVERIFIED' | 'UNKNOWN'> {
    this.#stopping ??= Promise.resolve().then(() => this.#owner.stop()).then(result => {
      this.#stopped = result === 'TERMINATED';
      return this.#stopped ? 'TERMINATED_UNVERIFIED' as const : 'UNKNOWN' as const;
    }, () => 'UNKNOWN' as const);
    return this.#stopping;
  }
  cleanup(): boolean {
    if (!this.#stopped) return false;
    try { return this.#owner.cleanup() === true; } catch { return false; }
  }
}
