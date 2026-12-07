/* eslint-disable no-unused-vars -- Main-only native port signatures. */
import { Buffer } from 'node:buffer';
import { createRequire } from 'node:module';
import process from 'node:process';

type NativeOwner = {
  write(bytes: Buffer): Promise<void>;
  read(): Promise<Buffer | null>;
  stop(): Promise<string>;
  inspect(): Readonly<Record<string, unknown>>;
  cleanup(): boolean;
};
type Binding = {
  readonly policyId: 'LPAC_REGISTRY_READ_CONSOLE_V1';
  startConfined(executable: string, root: string, attempt: string): NativeOwner;
  verifyConfined(owner: NativeOwner, attempt: string): boolean;
};
const constructionToken = Symbol('native-confined-owner');
/** Native instance continuity only: not trusted installation, Grant or terminal authority. */
export class NativeConfinedOwner {
  readonly #binding: Binding;
  readonly #owner: NativeOwner;
  readonly #attempt: string;
  #stopping: Promise<'TERMINATED_UNVERIFIED' | 'UNKNOWN'> | undefined;
  #stopped = false;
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
  isCurrentFor(attempt: string): boolean {
    try { return !this.#stopping && attempt === this.#attempt && this.#binding.verifyConfined(this.#owner, this.#attempt) === true; }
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
