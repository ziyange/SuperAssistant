/* eslint-disable no-unused-vars -- parameter names document the renderer port. */
import { useEffect, useRef, useState } from 'react';
import type { DecisionRendererProjection, IpcResponse } from '../shared/ipc-contract.js';

export type DecisionCenterModel = { -readonly [P in keyof DecisionRendererProjection]: DecisionRendererProjection[P] };

type ReviewPhase = 'IDLE' | 'PENDING' | 'RECORDED' | 'SYNC_ERROR' | 'DISMISSED' | 'UNAVAILABLE';
export interface DecisionReviewController {
  pending: boolean;
  available: boolean;
  phase(decision: DecisionCenterModel): ReviewPhase;
  review(decisionId: string): Promise<void>;
  refresh(decisionId: string): Promise<void>;
}

export function sameDecisionIdentity(left: DecisionCenterModel, right: DecisionCenterModel): boolean {
  return left.decisionId === right.decisionId && left.taskId === right.taskId && left.question === right.question && left.level === right.level;
}
const identity = (decision: DecisionCenterModel) => JSON.stringify([decision.decisionId, decision.taskId, decision.question, decision.level]);

/** UI request state only; the native controller and database remain authoritative. */
export function useDecisionReviews(
  decisions: readonly DecisionCenterModel[],
  apply: (expected: DecisionCenterModel, observed: DecisionCenterModel) => void,
  port: { reviewDecision?: ((id: string) => Promise<IpcResponse>) | undefined; getDecision?: ((id: string) => Promise<IpcResponse>) | undefined } | undefined
): DecisionReviewController {
  const latest = useRef({ decisions, apply, port });
  latest.current = { decisions, apply, port };
  const active = useRef(false), busy = useRef(false), recorded = useRef(new Set<string>());
  const [pending, setPending] = useState(false);
  const [phases, setPhases] = useState<Record<string, ReviewPhase>>({});
  useEffect(() => { active.current = true; return () => { active.current = false; }; }, []);
  const mark = (decision: DecisionCenterModel, phase: ReviewPhase) => {
    if (active.current) setPhases(previous => ({ ...previous, [identity(decision)]: phase }));
  };
  async function read(expected: DecisionCenterModel): Promise<void> {
    try {
      const get = latest.current.port?.getDecision;
      if (!get) throw Error('DECISION_READ_UNAVAILABLE');
      const response = await get(expected.decisionId);
      if (!active.current) return;
      const current = latest.current.decisions.find(item => item.decisionId === expected.decisionId);
      if (!current || !sameDecisionIdentity(current, expected) || !('decision' in response)
        || !sameDecisionIdentity(response.decision, expected) || response.decision.status !== 'RESOLVED') throw Error('DECISION_READ_UNAVAILABLE');
      latest.current.apply(expected, response.decision);
      mark(expected, 'RECORDED');
    } catch { mark(expected, 'SYNC_ERROR'); }
  }
  async function run(decisionId: string, refresh: boolean): Promise<void> {
    if (!active.current || busy.current) return;
    const expected = latest.current.decisions.find(item => item.decisionId === decisionId);
    if (!expected) return;
    const key = identity(expected);
    if (refresh && !recorded.current.has(key)) return;
    const review = latest.current.port?.reviewDecision;
    if (!recorded.current.has(key) && (!review || expected.status !== 'OPEN')) return;
    busy.current = true; setPending(true);
    try {
      if (!recorded.current.has(key)) {
        mark(expected, 'PENDING');
        const response = await review!(decisionId);
        if (!('decisionReview' in response)) { mark(expected, 'UNAVAILABLE'); return; }
        if (response.decisionReview !== 'RECORDED') { mark(expected, response.decisionReview); return; }
        recorded.current.add(key);
        mark(expected, 'RECORDED');
      }
      if (active.current) await read(expected);
    } catch { mark(expected, 'UNAVAILABLE'); }
    finally { busy.current = false; if (active.current) setPending(false); }
  }
  return {
    pending, available: typeof port?.reviewDecision === 'function',
    phase: decision => decision.status === 'RESOLVED' ? 'RECORDED' : phases[identity(decision)] ?? 'IDLE',
    review: id => run(id, false), refresh: id => run(id, true)
  };
}

export function DecisionCenter({ decision, reviewDecision, controller }: Readonly<{ decision: DecisionCenterModel; controller?: DecisionReviewController | undefined; reviewDecision?: ((decisionId: string) => Promise<IpcResponse>) | undefined }>) {
  const [state, setState] = useState<'IDLE' | 'PENDING' | 'RECORDED' | 'DISMISSED' | 'UNAVAILABLE'>('IDLE');
  const review = () => {
    if (!reviewDecision || state === 'PENDING' || state === 'RECORDED') return;
    setState('PENDING');
    void reviewDecision(decision.decisionId).then(result => {
      setState('decisionReview' in result ? result.decisionReview : 'UNAVAILABLE');
    }).catch(() => setState('UNAVAILABLE'));
  };
  const phase = decision.status === 'RESOLVED' ? 'RECORDED' : controller?.phase(decision) ?? state;
  const answered = decision.status === 'RESOLVED' || phase === 'RECORDED' || phase === 'SYNC_ERROR';
  return <section aria-label="Decision"><h2>Decision</h2><p>{decision.question}</p><p>Risk: {decision.level}</p>
    <p>{answered ? 'Decision recorded; execution may still be waiting or reconciling.' : 'Waiting for your decision. AI recommendation is not authorization.'}</p>
    {!answered && (controller ? controller.available : reviewDecision) && <button type="button" disabled={controller ? controller.pending : state === 'PENDING'} onClick={controller ? () => void controller.review(decision.decisionId) : review}>Review decision</button>}
    {phase === 'RECORDED' && <p role="status">{decision.resumeDelivery === 'DELIVERED' ? '答案已投递至原请求；正在等待经验证的执行进度。'
      : decision.resumeDelivery === 'RECONCILING' ? '答案已记录；投递结果待对账，不会自动重发。'
      : decision.resumeDelivery === 'DELIVERING' ? '答案已记录；正在投递至原请求。'
      : decision.resumeDelivery === 'QUEUED' ? '答案已记录并排队；尚未确认投递。' : 'Answer recorded; execution has not resumed.'}</p>}
    {phase === 'SYNC_ERROR' && <><p role="alert">答案已记录，但状态同步失败。请刷新决策状态。</p><button type="button" disabled={controller?.pending} onClick={() => void controller?.refresh(decision.decisionId)}>刷新决策状态</button></>}
    {phase === 'DISMISSED' && <p role="status">Decision review cancelled.</p>}
    {phase === 'UNAVAILABLE' && <p role="alert">Decision could not be recorded.</p>}
  </section>;
}
