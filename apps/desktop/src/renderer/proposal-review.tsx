/* eslint-disable no-unused-vars -- callback parameter names describe the renderer contract. */
import { useEffect, useRef, useState } from 'react';
import type { GoalDraftInput, IpcResponse, ProjectRendererProjection, ProposalContextProjection, ReadProposalContext } from '../shared/ipc-contract.js';

const prerequisiteMessage: Record<ProposalContextProjection['status'], string> = {
  PROJECT_UNAVAILABLE: 'The selected Project is unavailable.',
  CODEX_REQUIRED: 'Assign a registered Codex to this Project in Project Center.',
  FUNCTION_REQUIRED: 'No active Codex Function is registered for this Project.',
  LIVE_VERIFICATION_REQUIRED: 'Live verification is still required before any Proposal can be confirmed.'
};

function ProjectPrerequisites({ projectId, readContext }: Readonly<{ projectId: string; readContext: ReadProposalContext }>) {
  const [result, setResult] = useState<ProposalContextProjection['status'] | 'ERROR'>();
  useEffect(() => {
    let active = true;
    void (async () => {
      try {
        const response = await readContext(projectId);
        if (active) setResult('proposalContext' in response ? response.proposalContext.status : 'ERROR');
      } catch {
        if (active) setResult('ERROR');
      }
    })();
    return () => { active = false; };
  }, [projectId, readContext]);
  if (result === 'ERROR') return <p role="alert">Project prerequisites could not be checked.</p>;
  return <p role="status">{result ? prerequisiteMessage[result] : 'Checking Project prerequisites…'}</p>;
}

export function ProposalPreparation({ projects, readContext, createDraft, reviewDraft, authorizeDraft, onAuthorized, loading = false, error }: Readonly<{
  projects: readonly Pick<ProjectRendererProjection, 'id' | 'name' | 'status'>[];
  readContext?: ReadProposalContext | undefined;
  createDraft?: ((input: GoalDraftInput) => Promise<IpcResponse>) | undefined;
  reviewDraft?: ((id: string) => Promise<IpcResponse>) | undefined;
  authorizeDraft?: ((id: string) => Promise<IpcResponse>) | undefined;
  onAuthorized?: (() => void) | undefined;
  loading?: boolean;
  error?: string | undefined;
}>) {
  const [selected, setSelected] = useState('');
  const [objective, setObjective] = useState('');
  const [criterion, setCriterion] = useState('');
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');
  const pending = useRef(false);
  const generation = useRef(0);
  const authorizationDraft = useRef<string | undefined>(undefined);
  const [authorized, setAuthorized] = useState(false);
  const eligible = projects.filter(project => project.status === 'ACTIVE');
  const activeId = eligible.some(project => project.id === selected) ? selected : '';
  useEffect(() => {
    generation.current++; authorizationDraft.current = undefined; setNotice(''); setAuthorized(false);
    return () => { generation.current++; };
  }, [activeId, objective, criterion]);
  const authorize = async () => {
    if (pending.current || authorized || !activeId || !createDraft || !authorizeDraft || !objective.trim() || !criterion.trim()) return;
    const epoch = generation.current;
    pending.current = true; setBusy(true); setNotice('请在原生窗口审阅完整权限并决定是否授权。');
    try {
      if (!authorizationDraft.current) {
        const response = await createDraft({ projectId: activeId, objective, criterion });
        if (epoch !== generation.current) return;
        if (!('proposalDraft' in response) || response.proposalDraft.status !== 'CREATED') throw Error('unavailable');
        authorizationDraft.current = response.proposalDraft.draftId;
      }
      const result = await authorizeDraft(authorizationDraft.current);
      if (epoch !== generation.current) return;
      if ('proposalAuthorization' in result && result.proposalAuthorization.status === 'QUEUED') {
        setAuthorized(true);
        setNotice(`已授权排队：Task ${result.proposalAuthorization.taskId}；Attempt ${result.proposalAuthorization.attemptId}。尚未启动，正在等待可信执行边界；可在 Task Center 撤回未启动任务。`);
        onAuthorized?.();
      } else setNotice('授权未完成或结果不可用；请到 Task Center 重新读取权威记录，勿重复创建任务。');
    } catch { if (epoch === generation.current) setNotice('授权结果不可用；请到 Task Center 重新读取权威记录。'); }
    finally { pending.current = false; if (epoch === generation.current) setBusy(false); }
  };
  const submit = async () => {
    if (pending.current || !activeId || !createDraft || !reviewDraft || !objective.trim() || !criterion.trim()) return;
    pending.current = true;
    setBusy(true);
    setNotice('');
    try {
      const response = await createDraft({ projectId: activeId, objective, criterion });
      if (!('proposalDraft' in response) || response.proposalDraft.status !== 'CREATED') throw new Error('DRAFT_UNAVAILABLE');
      const reviewed = await reviewDraft(response.proposalDraft.draftId);
      setNotice('proposalReview' in reviewed && reviewed.proposalReview === 'REVIEWED_ONLY'
        ? 'Reviewed only: no execution has been authorized or started.'
        : 'Review was not completed; no execution was authorized.');
    } catch { setNotice('Draft or review unavailable; no execution was authorized.'); }
    finally { pending.current = false; setBusy(false); }
  };
  return <section aria-label="Proposal preparation">
    <h2>Proposal preparation</h2>
    {loading ? <p role="status">Loading Projects…</p> : error ? <p role="alert">Project catalog is unavailable.</p> :
      eligible.length === 0 ? <p>Register or activate a Project in Project Center.</p> : <>
        <label>Project for proposal <select disabled={busy} value={activeId} onChange={event => setSelected(event.target.value)}>
          <option value="">Select a Project</option>
          {eligible.map(project => <option key={project.id} value={project.id}>{project.name}</option>)}
        </select></label>
        {activeId && (readContext
          ? <ProjectPrerequisites key={activeId} projectId={activeId} readContext={readContext} />
          : <p role="alert">Project prerequisites could not be checked.</p>)}
        <label>Goal <textarea disabled={busy} maxLength={1000} value={objective} onChange={event => setObjective(event.target.value)} /></label>
        <label>Acceptance criterion <textarea disabled={busy} maxLength={1000} value={criterion} onChange={event => setCriterion(event.target.value)} /></label>
        <p>Proposed scope: file writes; commands, network, external writes and credentials are forbidden. Execution limit: five minutes. Review expires after fifteen minutes.</p>
        <p>原生授权只创建排队任务，实际启动仍须通过可信执行检查。</p>
        <p>Do not enter passwords, tokens or other secrets.</p>
        <button type="button" disabled={busy || !activeId || !objective.trim() || !criterion.trim() || !createDraft || !reviewDraft} onClick={() => void submit()}>Create and review draft</button>
        <button type="button" disabled={busy || authorized || !activeId || !objective.trim() || !criterion.trim() || !createDraft || !authorizeDraft} onClick={() => void authorize()}>创建并原生授权</button>
        {notice && <p role="status">{notice}</p>}
      </>}
    {!authorizeDraft && <button type="button" disabled>Confirm proposal</button>}
  </section>;
}

export function ProposalReview({ objective, classification, preflight, onConfirm }: Readonly<{ objective: string; classification: 'READ_ONLY' | 'SIDE_EFFECTING'; preflight: 'READY' | 'STALE'; onConfirm: () => void }>) {
  if (classification === 'READ_ONLY') return <section aria-label="Proposal Review"><h2>Proposal Review</h2><p>{objective}</p><p>No authorization required</p></section>;
  const ready = preflight === 'READY';
  return <section aria-label="Proposal Review"><h2>Proposal Review</h2><p>{objective}</p>{!ready && <p>Preflight must be refreshed</p>}<button type="button" disabled={!ready} onClick={onConfirm}>Confirm proposal</button></section>;
}
