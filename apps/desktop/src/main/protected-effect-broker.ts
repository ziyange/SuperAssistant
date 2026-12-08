import { Buffer } from 'node:buffer';
import { createHash } from 'node:crypto';
import type { EncryptedProposalScope } from './encrypted-proposal-store.js';
import { ProtectedProposalAuthority, type ProtectedFileEffects } from './protected-proposal-authority.js';
import { nativeBrokerIdentity, type NativeConfinedOwner, type NativeEffectRoot } from './native-confined-owner.js';
import { brokerTransportOwner, McpFailure, ProtectedBrokerTransport, type McpRequest } from './protected-broker-transport.js';
import type { InstallationBinding } from './trusted-runtime-installation.js';

const token = Symbol('protected-effect-broker');
type DrainBinding = Readonly<{ owner: NativeConfinedOwner; effects: ProtectedFileEffects; installation: InstallationBinding }>;
export type ProtectedBrokerDrain = Readonly<{ kind: 'PROTECTED_BROKER_DRAINED' }>;
const drains = new WeakMap<object, DrainBinding>();
/** This is IO-drain provenance, never a terminal or Lease-release decision. */
export function readProtectedBrokerDrain(value: unknown): DrainBinding | null {
  return value && typeof value === 'object' ? drains.get(value) ?? null : null;
}
const unavailable = () => new McpFailure(-32000, 'Protected operation unavailable');
function object(value: unknown): Record<string, unknown> | null {
  return value && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : null;
}
/** Implements only the live codex-file-write v1 Grant. Other capabilities retain separate authorization gates. */
export class ProtectedEffectBroker {
  readonly #authority: ProtectedProposalAuthority;
  readonly #effects: ProtectedFileEffects;
  readonly #transport: ProtectedBrokerTransport;
  readonly #owner: NativeConfinedOwner;
  readonly #root: NativeEffectRoot;
  readonly #installation: InstallationBinding;
  readonly #requests = new Map<string, { digest: string; result: Promise<unknown> }>();
  readonly #pending = new Set<Promise<unknown>>();
  #initialized = false;
  #ready = false;
  #stopping = false;
  #uncertain = false;
  #drain: Promise<ProtectedBrokerDrain | null> | undefined;
  #tail = Promise.resolve();
  private constructor(secret: symbol, authority: ProtectedProposalAuthority, effects: ProtectedFileEffects,
    transport: ProtectedBrokerTransport, owner: NativeConfinedOwner, root: NativeEffectRoot, installation: InstallationBinding) {
    if (secret !== token) throw new Error('PROTECTED_EFFECT_DENIED');
    this.#authority = authority; this.#effects = effects; this.#transport = transport; this.#owner = owner;
    this.#root = root; this.#installation = installation;
  }
  static async create(authority: ProtectedProposalAuthority, scope: EncryptedProposalScope, claimToken: string,
    transport: ProtectedBrokerTransport): Promise<ProtectedEffectBroker> {
    const owner = brokerTransportOwner(transport), identity = owner && nativeBrokerIdentity(owner);
    if (!owner || !identity) throw new Error('PROTECTED_EFFECT_DENIED');
    const effects = await ProtectedProposalAuthority.prototype.prepareFileEffects.call(authority, scope, claimToken, owner);
    let root: NativeEffectRoot | undefined;
    try {
      if (brokerTransportOwner(transport) !== owner) throw new Error('PROTECTED_EFFECT_DENIED');
      root = authority.fileEffectRoot(effects);
      const broker = new ProtectedEffectBroker(token, authority, effects, transport, owner, root, identity.installation.binding);
      Object.freeze(broker);
      transport.serve(request => broker.handle(request), () => broker.fail());
      return broker;
    } catch (error) {
      if (!authority.closeFileEffects(effects)) authority.quarantineFileEffects(effects);
      authority.stopFileEffects(effects);
      throw error;
    }
  }
  private fail(): void {
    if (this.#uncertain) return;
    this.#uncertain = true; this.#stopping = true;
    this.#authority.quarantineFileEffects(this.#effects);
    this.#authority.stopFileEffects(this.#effects);
  }
  private async handle(request: McpRequest): Promise<unknown> {
    if (this.#stopping || this.#uncertain) throw unavailable();
    if (request.method === 'ping') return {};
    if (request.method === 'initialize') {
      const params = object(request.params);
      if (this.#initialized || request.id === undefined || !params || typeof params.protocolVersion !== 'string'
          || !object(params.capabilities) || !object(params.clientInfo)) throw new McpFailure(-32602, 'Invalid initialization');
      this.#initialized = true;
      return { protocolVersion: '2025-06-18', capabilities: { tools: { listChanged: false } },
        serverInfo: { name: 'Super Assistant protected file broker', version: '1' } };
    }
    if (request.method === 'notifications/initialized' && request.id === undefined && this.#initialized) {
      this.#ready = true; return null;
    }
    if (!this.#ready) throw new McpFailure(-32002, 'Server not initialized');
    if (request.method === 'tools/list') return { tools: [{ name: 'sa_file_write',
      description: 'Write UTF-8 content to a relative regular file in the approved task worktree.',
      inputSchema: { type: 'object', properties: { requestId: { type: 'string' }, relativePath: { type: 'string' }, content: { type: 'string' } },
        required: ['requestId', 'relativePath', 'content'], additionalProperties: false } }] };
    if (request.method !== 'tools/call') throw new McpFailure(-32601, 'Method not found');
    const params = object(request.params), args = object(params?.arguments);
    if (request.id === undefined || params?.name !== 'sa_file_write' || !args
        || Object.keys(args).sort().join(',') !== 'content,relativePath,requestId'
        || typeof args.requestId !== 'string' || !/^[a-z0-9_-]{1,128}$/i.test(args.requestId)
        || typeof args.relativePath !== 'string' || args.relativePath.length > 2048
        || typeof args.content !== 'string' || Buffer.byteLength(args.content, 'utf8') > 1048576
        || Buffer.from(args.content, 'utf8').toString('utf8') !== args.content) throw new McpFailure(-32602, 'Tool arguments or authorization unavailable');
    const { requestId, relativePath, content } = args;
    const digest = createHash('sha256').update(JSON.stringify([relativePath, content])).digest('hex');
    const existing = this.#requests.get(requestId);
    if (existing) {
      if (existing.digest !== digest) throw new McpFailure(-32602, 'Request identity conflict');
      return existing.result;
    }
    if (this.#requests.size >= 256 || this.#pending.size >= 8) throw new McpFailure(-32000, 'Broker capacity reached');
    // Reserve before yielding. Neither completed nor failed identities are evicted.
    const work = this.#tail.then(async () => {
      if (this.#stopping) throw unavailable();
      const bytes = Buffer.from(content, 'utf8');
      try {
        const written = await this.#authority.writeFileEffect(this.#effects, this.#root, relativePath, bytes);
        return { content: [{ type: 'text', text: JSON.stringify({ requestId, ...written }) }], isError: false };
      } catch (error) {
        if (error instanceof Error && error.message === 'PROTECTED_EFFECT_UNKNOWN') this.fail();
        throw unavailable();
      } finally { bytes.fill(0); }
    });
    // Accepted requests stay bounded at eight, while proof IO and synchronous
    // writes are serialized for this original Attempt rather than racing fences.
    this.#tail = work.then(() => undefined, () => undefined);
    this.#requests.set(requestId, { digest, result: work }); this.#pending.add(work);
    void work.then(() => this.#pending.delete(work), () => this.#pending.delete(work));
    return work;
  }
  stopAccepting(): Promise<ProtectedBrokerDrain | null> {
    if (this.#drain) return this.#drain;
    this.#stopping = true;
    this.#authority.stopFileEffects(this.#effects);
    this.#drain = (async () => {
      await Promise.allSettled([...this.#pending]);
      const filesClosed = this.#authority.closeFileEffects(this.#effects);
      const channelClosed = await this.#transport.close();
      if (!filesClosed || !channelClosed || this.#uncertain) { this.fail(); return null; }
      const proof = Object.freeze({ kind: 'PROTECTED_BROKER_DRAINED' as const });
      drains.set(proof, Object.freeze({ owner: this.#owner, effects: this.#effects, installation: this.#installation }));
      return proof;
    })().catch(() => { this.fail(); return null; });
    return this.#drain;
  }
}
