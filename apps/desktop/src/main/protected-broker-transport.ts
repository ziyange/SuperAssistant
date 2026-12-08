/* eslint-disable no-unused-vars -- Main-only MCP boundary signatures. */
import { Buffer } from 'node:buffer';
import { TextDecoder } from 'node:util';
import { nativeBrokerIdentity, type NativeConfinedOwner } from './native-confined-owner.js';

const token = Symbol('protected-broker-transport');
const transports = new WeakMap<object, NativeConfinedOwner>();
export type McpRequest = Readonly<{ jsonrpc: '2.0'; id?: string | number; method: string; params?: unknown }>;
export class McpFailure extends Error {
  constructor(readonly code: number, message: string) { super(message); }
}
export function brokerTransportOwner(value: unknown): NativeConfinedOwner | null {
  if (!value || typeof value !== 'object') return null;
  const owner = transports.get(value);
  if (!owner) return null;
  try { return (value as ProtectedBrokerTransport).isCurrent() ? owner : null; } catch { return null; }
}
/** Bounded UTF-8 JSONL transport; it never supplies Grant or terminal authority. */
export class ProtectedBrokerTransport {
  readonly #owner: NativeConfinedOwner;
  #buffer: Buffer;
  #closing = false;
  #failed = false;
  #served = false;
  #loop: Promise<void> | undefined;
  #close: Promise<boolean> | undefined;
  #writes = Promise.resolve();
  #queuedWrites = 0;
  readonly #jobs = new Set<Promise<void>>();
  #failure: (() => void) | undefined;
  private constructor(secret: symbol, owner: NativeConfinedOwner, first: Buffer) {
    if (secret !== token) throw new Error('Protected broker unavailable');
    this.#owner = owner; this.#buffer = first;
  }
  static async accept(owner: NativeConfinedOwner): Promise<ProtectedBrokerTransport> {
    if (!nativeBrokerIdentity(owner)) throw new Error('Protected broker unavailable');
    const first = await owner.readBroker();
    if (!first.length || !owner.isBrokerCurrent()) throw new Error('Protected broker unavailable');
    const transport = new ProtectedBrokerTransport(token, owner, Buffer.from(first));
    transports.set(transport, owner); Object.freeze(transport); return transport;
  }
  isCurrent(): boolean { return !this.#closing && !this.#failed && this.#owner.isBrokerCurrent(); }
  serve(handler: (request: McpRequest) => Promise<unknown>, failed: () => void): void {
    if (!brokerTransportOwner(this) || this.#served) throw new Error('Protected broker unavailable');
    this.#served = true; this.#failure = failed;
    this.#loop = this.run(handler).catch(error => {
      if (!this.#closing || !error || typeof error !== 'object' || !('code' in error) || error.code !== 'BROKER_CLOSED') this.fail();
    });
  }
  private fail(): void {
    if (this.#failed) return;
    this.#failed = true;
    try { this.#failure?.(); } catch { /* Failure stays sticky even if quarantine itself is unavailable. */ }
    void this.#owner.closeBroker();
  }
  private async reply(id: string | number | null, result: unknown, error?: McpFailure): Promise<void> {
    if (this.#closing || this.#failed) return;
    if (this.#queuedWrites >= 16) { this.fail(); return; }
    const bytes = Buffer.from(JSON.stringify(error
      ? { jsonrpc: '2.0', id, error: { code: error.code, message: error.message } }
      : { jsonrpc: '2.0', id, result }) + '\n');
    if (bytes.length > 1048576) { this.fail(); return; }
    this.#queuedWrites++;
    const operation = this.#writes.then(async () => {
      if (!this.#closing && !this.#failed) await this.#owner.writeBroker(bytes);
    });
    this.#writes = operation.catch(error => {
      if (!this.#closing || !error || typeof error !== 'object' || !('code' in error) || error.code !== 'BROKER_CLOSED') this.fail();
    }).finally(() => { this.#queuedWrites--; });
    await this.#writes;
  }
  private async dispatch(frame: Buffer, handler: (request: McpRequest) => Promise<unknown>): Promise<void> {
    let value: unknown;
    try { value = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(frame)); }
    catch { await this.reply(null, null, new McpFailure(-32700, 'Parse error')); return; }
    if (!value || typeof value !== 'object' || Array.isArray(value)) {
      await this.reply(null, null, new McpFailure(-32600, 'Invalid Request')); return;
    }
    const row = value as Record<string, unknown>;
    const hasId = Object.hasOwn(row, 'id');
    const validId = typeof row.id === 'string' ? row.id.length > 0 && row.id.length <= 128
      : typeof row.id === 'number' && Number.isSafeInteger(row.id);
    if (row.jsonrpc !== '2.0' || typeof row.method !== 'string' || row.method.length > 128
        || (hasId && !validId) || Object.keys(row).some(key => !['jsonrpc', 'id', 'method', 'params'].includes(key))) {
      await this.reply(null, null, new McpFailure(-32600, 'Invalid Request')); return;
    }
    const request = row as McpRequest;
    try {
      const result = await handler(request);
      if (hasId) await this.reply(request.id!, result);
    } catch (error) {
      if (hasId) await this.reply(request.id!, null, error instanceof McpFailure ? error : new McpFailure(-32000, 'Protected operation unavailable'));
    }
  }
  private async run(handler: (request: McpRequest) => Promise<unknown>): Promise<void> {
    while (!this.#closing && !this.#failed) {
      let newline = this.#buffer.indexOf(10);
      while (newline >= 0 && !this.#closing && !this.#failed) {
        if (newline === 0 || newline >= 1048576 || this.#buffer.subarray(0, newline).includes(0)) throw new Error('Invalid MCP frame');
        const frame = Buffer.from(this.#buffer.subarray(0, newline));
        this.#buffer = this.#buffer.subarray(newline + 1);
        // Admission is bounded before async authorization or file preparation.
        if (this.#jobs.size >= 8) await this.dispatch(frame, async () => { throw new McpFailure(-32000, 'Broker capacity reached'); });
        else {
          const job = this.dispatch(frame, handler).catch(() => this.fail());
          this.#jobs.add(job); void job.then(() => this.#jobs.delete(job), () => this.#jobs.delete(job));
        }
        newline = this.#buffer.indexOf(10);
      }
      if (this.#buffer.length >= 1048576) throw new Error('MCP frame too large');
      if (!this.#closing && !this.#failed) {
        const next = await this.#owner.readBroker();
        if (next.length) this.#buffer = Buffer.concat([this.#buffer, next]);
      }
    }
  }
  close(): Promise<boolean> {
    if (this.#close) return this.#close;
    this.#closing = true;
    this.#close = (async () => {
      const closed = await this.#owner.closeBroker();
      await this.#loop;
      await Promise.all([...this.#jobs]); await this.#writes;
      this.#buffer.fill(0); this.#buffer = Buffer.alloc(0);
      return closed && !this.#failed;
    })().catch(() => false);
    return this.#close;
  }
}
