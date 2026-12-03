import { protectedStartDiagnostics, protectedStartDiagnosticError } from './protected-start-diagnostics.js';
/* eslint-disable no-unused-vars -- fixture port parameter names document the test boundary. */
import { isDeepStrictEqual } from 'node:util';
import { clearTimeout, setTimeout } from 'node:timers';
import type { EncryptedProposalScope } from './encrypted-proposal-store.js';
import { ProtectedProposalAuthority } from './protected-proposal-authority.js';
import { GitWorktreeService } from './worktree-service.js';

type ReceiptWriter = Awaited<ReturnType<ProtectedProposalAuthority['prepareReceipt']>>;
type Receipt = Parameters<ReceiptWriter['record']>[0];
type FixtureClient = {
  initialize(): Promise<void>;
  start(cwd: string, objective: string): Promise<Receipt>;
  interrupt?(): Promise<boolean>;
  stop?(timeoutMs: number): Promise<'UNVERIFIED_TERMINATION' | 'UNKNOWN'>;
  dispose(): void;
};
type FixtureFactory = (version: string, onUnknown: () => boolean, record: (receipt: Receipt) => boolean, cwd: string) => FixtureClient;

async function bounded(operation: () => Promise<unknown>, timeoutMs: number): Promise<void> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    await Promise.race([
      Promise.resolve().then(operation).then(() => undefined, () => undefined),
      new Promise<void>(resolve => { timer = setTimeout(resolve, timeoutMs); })
    ]);
  } finally { if (timer) clearTimeout(timer); }
}

/** Test-only composition; its injected transport is not process custody or confinement proof. */
export class FixtureProtectedDispatch {
  private currentState: 'IDLE' | 'STARTING' | 'RUNNING' | 'UNKNOWN' | 'PERSISTENCE_FAILED' = 'IDLE';
  private session?: { scope: EncryptedProposalScope; client: FixtureClient; markUnknown: () => boolean };
  private cancellation: Promise<'UNKNOWN' | 'DISMISSED' | 'UNAVAILABLE' | 'ALREADY_CANCELLING'> | undefined;
  public get state(): 'IDLE' | 'STARTING' | 'RUNNING' | 'UNKNOWN' | 'PERSISTENCE_FAILED' { return this.currentState; }

  constructor(private readonly authority: ProtectedProposalAuthority, private readonly worktreeRoot: string,
    private readonly principalHash: string, private readonly createFixtureClient: FixtureFactory) {}

  cancel(scope: EncryptedProposalScope): Promise<'UNKNOWN' | 'DISMISSED' | 'UNAVAILABLE' | 'ALREADY_CANCELLING'> {
    const session = this.session;
    if (!session || !isDeepStrictEqual(scope, session.scope) || !session.client.interrupt || !session.client.stop) return Promise.resolve('UNAVAILABLE');
    if (this.cancellation) return this.cancellation;
    if (this.currentState !== 'RUNNING') return Promise.resolve('UNAVAILABLE');
    const run = async (): Promise<'UNKNOWN' | 'DISMISSED' | 'UNAVAILABLE' | 'ALREADY_CANCELLING'> => {
      const decision = await this.authority.requestCancellation(session.scope);
      if (decision !== 'STARTED') return decision;
      await bounded(() => session.client.interrupt!(), 5000);
      await bounded(() => session.client.stop!(15000), 15000);
      if (!session.markUnknown()) throw new Error('FIXTURE_QUARANTINE_FAILED');
      return 'UNKNOWN';
    };
    this.cancellation = run().finally(() => { this.cancellation = undefined; });
    return this.cancellation;
  }

  async start(scope: EncryptedProposalScope): Promise<{ attemptId: string; cwd: string; receipt: Receipt }> {
    const diagnostics = protectedStartDiagnostics('dispatch');
    if (this.currentState !== 'IDLE' || !/^[a-f0-9]{64}$/.test(this.principalHash)) throw new Error('FIXTURE_DISPATCH_UNAVAILABLE');
    const originalScope = Object.freeze({ ...scope });
    this.currentState = 'STARTING';
    let claimed: Awaited<ReturnType<ProtectedProposalAuthority['claimQueuedContext']>>;
    try { claimed = await this.authority.claimQueuedContext(originalScope); }
    catch (error) { diagnostics.emit('failed', { phase: 'CLAIM', ...protectedStartDiagnosticError(error) }); this.currentState = 'IDLE'; throw new Error('FIXTURE_DISPATCH_UNAVAILABLE'); }
    let writer: ReceiptWriter | undefined;
    let client: FixtureClient | undefined;
    let quarantined = false;
    let acceptingReceipt = false;
    let recordedReceipt: Receipt | undefined;
    let diagnosticPhase = 'WORKTREE';
    const markUnknown = (): boolean => {
      if (quarantined) return true;
      if (this.currentState === 'PERSISTENCE_FAILED') return false;
      let success = false;
      try { success = writer ? writer.markUnknown() : this.authority.quarantineClaim(originalScope, claimed.claimToken); } catch { /* preserve uncertainty */ }
      if (success) { quarantined = true; this.currentState = 'UNKNOWN'; }
      else this.currentState = 'PERSISTENCE_FAILED';
      return success;
    };
    try {
      diagnostics.emit('start');
      const worktree = new GitWorktreeService().create({
        projectId: claimed.projectId, taskId: claimed.taskId, projectPath: claimed.projectPath,
        worktreeRoot: this.worktreeRoot, baselineCommit: claimed.baselineCommit
      } as Parameters<GitWorktreeService['create']>[0]);
      diagnostics.emit('worktree_ready');
      diagnosticPhase = 'PREPARE_RECEIPT';
      writer = await this.authority.prepareReceipt(originalScope, claimed.claimToken, { cwd: worktree.path, principalHash: this.principalHash });
      diagnostics.emit('receipt_prepared');
      diagnosticPhase = 'VERIFY_INITIAL';
      if (!await this.authority.verifyClaimedContext(originalScope, claimed.claimToken)) throw new Error('FIXTURE_OUTCOME_UNKNOWN');
      diagnostics.emit('initial_verified');
      diagnosticPhase = 'CREATE_CLIENT';
      client = this.createFixtureClient(claimed.executableVersion, markUnknown, receipt => {
        if (!acceptingReceipt || quarantined || this.currentState !== 'STARTING' || !writer?.record(receipt)) return false;
        recordedReceipt = { ...receipt };
        return true;
      }, worktree.path);
      diagnostics.emit('client_created');
      diagnosticPhase = 'INITIALIZE';
      await client.initialize();
      if (quarantined || this.currentState !== 'STARTING') throw new Error('FIXTURE_OUTCOME_UNKNOWN');
      diagnostics.emit('initialized');
      diagnosticPhase = 'VERIFY_CURRENT';
      if (!await this.authority.verifyClaimedContext(originalScope, claimed.claimToken) || quarantined || this.currentState !== 'STARTING') {
        throw new Error('FIXTURE_OUTCOME_UNKNOWN');
      }
      acceptingReceipt = true;
      diagnostics.emit('current_verified');
      diagnosticPhase = 'START_TURN';
      const receipt = await client.start(worktree.path, claimed.objective);
      acceptingReceipt = false;
      diagnostics.emit('start_returned');
      diagnosticPhase = 'VALIDATE_RECEIPT';
      if (quarantined || this.currentState !== 'STARTING' || !recordedReceipt || !isDeepStrictEqual(receipt, recordedReceipt)) {
        throw new Error('FIXTURE_OUTCOME_UNKNOWN');
      }
      this.session = { scope: originalScope, client, markUnknown };
      this.currentState = 'RUNNING';
      diagnostics.emit('receipt_recorded');
      return { attemptId: claimed.attemptId, cwd: worktree.path, receipt };
    } catch (error) {
      const recorded = markUnknown();
      try { client?.dispose(); } catch { /* do not mask the uncertain result */ }
      diagnostics.emit('failed', { phase: diagnosticPhase, ...protectedStartDiagnosticError(error) });
      if (!recorded) throw new Error('FIXTURE_QUARANTINE_FAILED');
      throw new Error('FIXTURE_OUTCOME_UNKNOWN');
    }
  }
}
