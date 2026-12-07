import { Settings, useDisplaySettings } from './settings.js';
import { DisplayTimeProvider } from './display-time.js';
/* global window */
import { useEffect, useRef, useState } from 'react';
import { Navigation, type Destination } from './navigation.js';
import { Onboarding } from './onboarding.js';
import { AgentCenter } from './agent-center.js';
import { ProjectCenter } from './project-center.js';
import type { ProjectCard } from './project-center.js';
import { ProposalPreparation } from './proposal-review.js';
import { TaskCenter } from './task-center.js';
import type { TaskCard } from './task-center.js';
import type { TaskPageMetadata } from '../shared/ipc-contract.js';
import { DecisionCenter, sameDecisionIdentity, useDecisionReviews, type DecisionCenterModel } from './decision-center.js';
import { DegradedState } from './degraded-state.js';
import type { CodexCheckProjection, CodexRegistrationProjection } from '../shared/ipc-contract.js';
import { TeamWorkspace } from './team-workspace.js';
import { TeamMembers } from './team-members.js';
import { TeamApprovals } from './team-approvals.js';
import { TeamGovernance } from './team-governance.js';
import type { TeamWorkspaceProjection } from '../main/team-client.js';

export function App() {
  const [current, setCurrent] = useState<Destination>('super-assistant');
  const [completed, setCompleted] = useState(false);
  const [onboardingRead, setOnboardingRead] = useState<'LOADING' | 'READY' | 'ERROR'>('LOADING');
  const [onboardingRevision, setOnboardingRevision] = useState(0);
  const display = useDisplaySettings();
  const [tasks, setTasks] = useState<readonly TaskCard[]>([]);
  const [taskRevision, setTaskRevision] = useState(0);
  const [taskPage,setTaskPage]=useState<TaskPageMetadata>();
  const [pageLoading,setPageLoading]=useState(false);
  const [pageError,setPageError]=useState<string>();
  const pageBusy=useRef(false),taskGeneration=useRef(0);
  const pageRequest=useRef(0);
  const [taskRead, setTaskRead] = useState<'LOADING' | 'READY' | 'TASK_ERROR' | 'DECISION_ERROR'>('LOADING');
  const [withdrawnTaskIds, setWithdrawnTaskIds] = useState<readonly string[]>([]);
  const [projects, setProjects] = useState<readonly ProjectCard[]>([]);
  const [projectLoading, setProjectLoading] = useState(false);
  const [projectError, setProjectError] = useState<string>();
  const [projectNotice, setProjectNotice] = useState<string>();
  const [codex, setCodex] = useState<CodexCheckProjection>();
  const [codexRegistration, setCodexRegistration] = useState<CodexRegistrationProjection>();
  const [codexChecking, setCodexChecking] = useState(false);
  const [decisions, setDecisions] = useState<readonly DecisionCenterModel[]>([]);
  const decisionHints = useRef(new Map<string, { observed: DecisionCenterModel; version: number }>());
  const decisionClock = useRef(0), decisionDirectoryStarts = useRef(new Map<string, number>());
  const currentDecisions = useRef(decisions); currentDecisions.current = decisions;
  const mergeHints = (items: readonly DecisionCenterModel[], taskIds: ReadonlySet<string>, started: number) => {
    const merged = new Map(items.map(item => [item.decisionId, item]));
    for (const [id, hint] of decisionHints.current) {
      if (hint.version <= started) continue;
      const observed = hint.observed;
      const old = merged.get(id);
      if (taskIds.has(observed.taskId) && (!old || sameDecisionIdentity(old, observed))) merged.set(id, observed);
    }
    return [...merged.values()];
  };
  useEffect(() => {
    const api = window.superAssistant;
    if (!api?.onDecisionChanged || !api.getDecision) return;
    let active = true;
    const sequence = new Map<string, number>();
    const dispose = api.onDecisionChanged(id => {
      if (!/^[a-z0-9_-]{1,128}$/i.test(id)) return;
      const version = ++decisionClock.current, generation = taskGeneration.current; sequence.set(id, version);
      const expected = currentDecisions.current.find(item => item.decisionId === id);
      void api.getDecision(id).then(response => {
        if (!active || sequence.get(id) !== version || generation !== taskGeneration.current) return;
        if (!('decision' in response) || response.decision.decisionId !== id) throw Error('DECISION_READ_UNAVAILABLE');
        const observed = response.decision;
        const current = currentDecisions.current.find(item => item.decisionId === id);
        if (version < (decisionHints.current.get(id)?.version ?? 0)
          || version <= (decisionDirectoryStarts.current.get(observed.taskId) ?? 0)
          || (current && !sameDecisionIdentity(current, observed)) || (expected && !sameDecisionIdentity(expected, observed))) return;
        decisionHints.current.set(id, { observed, version });
        setDecisions(previous => [...previous.filter(item => item.decisionId !== id), observed]);
        setTasks(previous => previous.map(task => task.taskId === observed.taskId ? { ...task,
          decisions: [...(task.decisions ?? []).filter(item => item.decisionId !== id), observed] } : task));
      }).catch(() => {
        if (active && sequence.get(id) === version && generation === taskGeneration.current
          && version >= (decisionHints.current.get(id)?.version ?? 0)) setTaskRead('DECISION_ERROR');
      });
    });
    return () => { active = false; dispose(); };
  }, []);
  const [team, setTeam] = useState<TeamWorkspaceProjection>({ state: 'DEGRADED', members: [], approvals: [] });
  const decisionReview = useDecisionReviews(decisions, (expected, observed) => {
    decisionHints.current.set(observed.decisionId, { observed, version: ++decisionClock.current });
    const update = (item: DecisionCenterModel) => sameDecisionIdentity(item, expected) ? observed : item;
    setDecisions(previous => previous.map(update));
    setTasks(previous => previous.map(task => task.taskId === expected.taskId ? { ...task, decisions: task.decisions?.map(update) ?? [] } : task));
  }, window.superAssistant);

  useEffect(() => {
    let active = true;
    setOnboardingRead('LOADING');
    void (async () => {
      if (!window.superAssistant?.getOnboarding) throw Error();
      const response = await window.superAssistant.getOnboarding();
      if (!('onboarding' in response)) throw Error();
      if (active) { setCompleted(response.onboarding.completed); setOnboardingRead('READY'); }
    })().catch(() => { if (active) setOnboardingRead('ERROR'); });
    return () => { active = false; };
  }, [onboardingRevision]);

  useEffect(() => {
    const api = window.superAssistant;
    if (!api?.listProjects) { setProjectError('Project catalog is unavailable.'); return; }
    setProjectLoading(true);
    void api.listProjects().then((response) => {
      if (!('projects' in response) || response.status === 'ERROR') { setProjectError('Project catalog is unavailable.'); return; }
      setProjects(response.projects);
    }).catch(() => setProjectError('Project catalog is unavailable.')).finally(() => setProjectLoading(false));
  }, []);

  const chooseProject = () => {
    const api = window.superAssistant;
    if (!api?.chooseProject || projectLoading) { setProjectError('Project catalog is unavailable.'); return; }
    setProjectLoading(true);
    setProjectError(undefined);
    setProjectNotice(undefined);
    void api.chooseProject().then((response) => {
      if (!('projects' in response) || response.status === 'ERROR') { setProjectError('Project path could not be validated.'); return; }
      setProjects(response.projects);
      setProjectNotice(response.status === 'CANCELLED' ? 'Project selection cancelled.' : 'Project registered.');
    }).catch(() => setProjectError('Project path could not be validated.')).finally(() => setProjectLoading(false));
  };

  const assignCodex = (projectId: string) => {
    const api = window.superAssistant;
    if (!api?.assignProjectCodex || projectLoading) { setProjectError('Codex assignment is unavailable.'); return; }
    setProjectLoading(true);
    setProjectError(undefined);
    setProjectNotice(undefined);
    void api.assignProjectCodex(projectId).then(response => {
      if (!('projects' in response) || response.status !== 'ASSIGNED') { setProjectError('Codex assignment is unavailable.'); return; }
      setProjects(response.projects);
      setProjectNotice('Codex configured for Project.');
    }).catch(() => setProjectError('Codex assignment is unavailable.')).finally(() => setProjectLoading(false));
  };

  const checkCodex = () => {
    if (codexChecking) return;
    const check = window.superAssistant?.checkCodex;
    if (!check) { setCodex({ state: 'UNAVAILABLE' }); return; }
    setCodexChecking(true);
    void check().then(response => setCodex('codex' in response ? response.codex : { state: 'UNAVAILABLE' }))
      .catch(() => setCodex({ state: 'UNAVAILABLE' })).finally(() => {
        setCodexChecking(false);
        setTaskRevision(previous => previous + 1);
      });
  };

  useEffect(() => {
    let currentRead = true;
    setCodexRegistration(undefined);
    const read = window.superAssistant?.getCodexRegistration;
    if (!read) { setCodexRegistration({ state: 'UNAVAILABLE' }); return; }
    void read().then(response => {
      if (currentRead) setCodexRegistration('codexRegistration' in response ? response.codexRegistration : { state: 'UNAVAILABLE' });
    }).catch(() => { if (currentRead) setCodexRegistration({ state: 'UNAVAILABLE' }); });
    return () => { currentRead = false; };
  }, [taskRevision]);

  useEffect(() => { void window.superAssistant?.getTeamWorkspace?.('default-workspace').then(response => { if ('team' in response) setTeam(response.team); }); }, []);

  useEffect(() => {
    let currentRead = true;
    const api = window.superAssistant;
    taskGeneration.current++;
    pageRequest.current++;
    pageBusy.current=false;setPageLoading(false);setPageError(undefined);setTaskPage(undefined);
    setTaskRead('LOADING');
    setDecisions([]);
    void (async () => {
      if (!api?.listTasks) throw new Error('TASK_READ_UNAVAILABLE');
      const list = await api.listTasks();
      if (!currentRead) return;
      if (!('tasks' in list)) throw new Error('TASK_READ_UNAVAILABLE');
      const cards = list.tasks.map(task => ({ ...task, artifacts: [], decisions: [] }));
      setTasks(cards);
      setTaskPage(list.taskPage);
      setTaskRead('READY');
      try {
        const protectedIds=new Set(cards.filter(task=>task.protectedMetadataOnly).map(task=>task.taskId));
        const ids=(list.taskPage?.decisionTaskIds??cards.filter(task=>!task.protectedMetadataOnly).map(task=>task.taskId)).filter(id=>!protectedIds.has(id));
        const decisionRead = ++decisionClock.current;
        for (const id of ids) decisionDirectoryStarts.current.set(id, decisionRead);
        const groups = await Promise.all(ids.map(async taskId => {
          const result = await api.listDecisions(taskId);
          if (!('decisions' in result)) throw new Error('DECISION_READ_UNAVAILABLE');
          return result.decisions;
        }));
        if (!currentRead) return;
        const initialIds=new Set(ids);
        setDecisions(previous=>[...previous.filter(decision=>!initialIds.has(decision.taskId)),...mergeHints(groups.flat(),initialIds,decisionRead)]);
        const byTask=new Map(ids.map((id,index)=>[id,groups[index]??[]]));
        setTasks(previous=>previous.map(card=>byTask.has(card.taskId)?{...card,decisions:mergeHints(byTask.get(card.taskId)??[],new Set([card.taskId]),decisionRead)}:card));
      } catch { if (currentRead) setTaskRead('DECISION_ERROR'); }
    })().catch(() => { if (currentRead) { setTasks([]); setTaskRead('TASK_ERROR'); } });
    return () => { currentRead = false; taskGeneration.current++; };
  }, [taskRevision]);

  async function loadMoreTasks() {
    const api=window.superAssistant,cursor=taskPage?.nextTaskId,generation=taskGeneration.current;
    if (!api || !cursor || pageBusy.current) return;
    const request=++pageRequest.current;
    pageBusy.current=true;setPageLoading(true);setPageError(undefined);
    try {
      const result=await api.listTasks(cursor);
      if (generation!==taskGeneration.current) return;
      if (!('tasks' in result) || !result.taskPage || result.taskPage.total!==taskPage?.total || result.taskPage.nextTaskId===cursor) throw Error('TASK_PAGE_UNAVAILABLE');
      const cards=result.tasks.map(task=>({...task,artifacts:[],decisions:[]}));
      setTasks(previous=>{const known=new Set(previous.map(task=>task.taskId));return [...previous,...cards.filter(task=>!known.has(task.taskId))];});
      setTaskPage(result.taskPage);
      pageBusy.current=false;setPageLoading(false);
      try {
        const decisionRead = ++decisionClock.current;
        for (const task of cards) decisionDirectoryStarts.current.set(task.taskId, decisionRead);
        const groups=await Promise.all(cards.map(async task=>{if(task.protectedMetadataOnly)return [];const value=await api.listDecisions(task.taskId);if(!('decisions'in value))throw Error();return value.decisions;}));
        if (generation!==taskGeneration.current) return;
        const byTask=new Map(cards.map((task,index)=>[task.taskId,groups[index]??[]]));
        setTasks(previous=>previous.map(task=>byTask.has(task.taskId)?{...task,decisions:mergeHints(byTask.get(task.taskId)??[],new Set([task.taskId]),decisionRead)}:task));
        setDecisions(previous=>{const known=new Set(previous.map(d=>d.decisionId));return [...previous,...mergeHints(groups.flat(),new Set(cards.map(task=>task.taskId)),decisionRead).filter(d=>!known.has(d.decisionId))];});
      } catch {if(generation===taskGeneration.current)setTaskRead('DECISION_ERROR');}
    } catch {if(generation===taskGeneration.current)setPageError('任务页读取失败，请重试或重新读取目录。');}
    finally {if(generation===taskGeneration.current&&request===pageRequest.current){pageBusy.current=false;setPageLoading(false);}}
  }

  return <DisplayTimeProvider timeZone={display.status === 'READY' ? display.settings?.timeZone ?? 'UTC' : 'UTC'}><main><Navigation current={current} onNavigate={destination=>{if(destination==='super-assistant' && current!==destination)setTaskRevision(value=>value+1);setCurrent(destination);}} /><h1>{current === 'super-assistant' ? 'Super Assistant' : current}</h1>{current !== 'settings' && display.status !== 'READY' && <p role="status">{display.status === 'LOADING' ? '正在加载显示时区；暂用 UTC。' : '显示时区不可用；暂用 UTC，可在 Settings 重试。'}</p>}{current === 'agent-center' ? <AgentCenter connection={codex?.state === 'CHECKED' ? codex.connection : 'UNAVAILABLE'} availability={codex?.state === 'CHECKED' ? codex.availability : 'PAUSED'} version={codex?.state === 'CHECKED' ? codex.version : codexRegistration?.state === 'RECHECK_REQUIRED' ? codexRegistration.version : 'unknown'} functions={codexRegistration?.state === 'RECHECK_REQUIRED' ? codexRegistration.functions.map(fn => `${fn.name} \u00b7 v${fn.version}`) : []} catalogState={codexRegistration === undefined ? 'LOADING' : codexRegistration.state === 'UNAVAILABLE' ? 'UNAVAILABLE' : 'READY'} onCheck={checkCodex} checking={codexChecking} observedAt={codex?.state === 'CHECKED' ? codex.observedAt : undefined} notice={codex?.state === 'CANCELLED' ? 'Codex selection cancelled.' : codex?.state === 'UNAVAILABLE' ? 'Codex check unavailable.' : codex === undefined && codexRegistration?.state === 'RECHECK_REQUIRED' ? 'Codex registration requires a new check.' : undefined} /> : current === 'project-center' ? <><ProjectCenter readMonitoring={window.superAssistant?.getMonitoringStatus} projects={projects} readAuditExports={window.superAssistant?.listAuditExports} createAuditExport={window.superAssistant?.createAuditExport} readChanges={window.superAssistant?.listProjectChanges} onAdd={chooseProject} onAssignCodex={assignCodex} codexRegistered={codex?.state === 'CHECKED' || codexRegistration?.state === 'RECHECK_REQUIRED'} loading={projectLoading} error={projectError} notice={projectNotice} /><TeamWorkspace team={team} /><TeamMembers members={team.members} /><TeamApprovals approvals={team.approvals} /><TeamGovernance team={team} /></> : current === 'task-center' ? <>{taskRead === 'TASK_ERROR' ? <><p role="alert">Task status could not be loaded.</p><button type="button" onClick={()=>setTaskRevision(value=>value+1)}>重新读取任务目录</button></> : taskRead === 'LOADING' ? <p role="status">Loading task status…</p> : <TaskCenter decisionReview={decisionReview} readTask={window.superAssistant?.getTask} total={taskPage?.total} hasMore={!!taskPage?.nextTaskId} loadingMore={pageLoading} pageError={pageError} onLoadMore={()=>void loadMoreTasks()} onReload={()=>setTaskRevision(value=>value+1)} revision={taskRevision} tasks={tasks.map(task => withdrawnTaskIds.includes(task.taskId) ? { ...task, state: 'CANCELLED' } : task)} readArtifacts={window.superAssistant?.listArtifacts} readAcceptance={window.superAssistant?.listAcceptance} readHistory={window.superAssistant?.listHistory} cancelRunningTask={window.superAssistant?.cancelRunningTask} cancelQueuedTask={window.superAssistant?.cancelQueuedTask} onQueuedCancelled={taskId => setWithdrawnTaskIds(previous => previous.includes(taskId) ? previous : [...previous, taskId])} />}{taskRead === 'DECISION_ERROR' && <p role="alert">Decision status could not be loaded.</p>}</> : current === 'super-assistant' ? <>{onboardingRead === 'READY' && !completed && <Onboarding completed={false} onAddProject={() => setCurrent('project-center')} onConnectCodex={() => setCurrent('agent-center')} />}{onboardingRead === 'LOADING' && <p role="status">正在加载首次使用状态…</p>}{onboardingRead === 'ERROR' && <><p role="alert">首次使用状态无法加载，请重试。</p><button type="button" onClick={() => setOnboardingRevision(value => value + 1)}>重新加载首次使用状态</button></>}{(taskRead === 'DECISION_ERROR' || taskRead === 'TASK_ERROR') && <p role="alert">Decision status could not be loaded.</p>}{taskRead === 'TASK_ERROR' && <button type="button" onClick={()=>setTaskRevision(value=>value+1)}>重新读取任务目录</button>}<DegradedState codex={codex} registration={codexRegistration} checking={codexChecking} taskRead={taskRead} tasks={tasks.map(task=>withdrawnTaskIds.includes(task.taskId)?{...task,state:'CANCELLED'}:task)} total={taskPage?.total} hasMore={!!taskPage?.nextTaskId} onRefresh={()=>setTaskRevision(value=>value+1)} onManageAgent={()=>setCurrent('agent-center')} onManageTasks={()=>setCurrent('task-center')} /><ProposalPreparation projects={projects} loading={projectLoading} error={projectError} readContext={window.superAssistant?.getProposalContext} createDraft={window.superAssistant?.createProposalDraft} reviewDraft={window.superAssistant?.reviewProposal} authorizeDraft={window.superAssistant?.authorizeProposal} onAuthorized={()=>setTaskRevision(value=>value+1)} />{decisions.map((decision) => <DecisionCenter key={decision.decisionId} decision={decision} controller={decisionReview} />)}</> : <Settings controller={display} codex={codex} registration={codexRegistration} onManageAgent={() => setCurrent('agent-center')} onManageProjects={() => setCurrent('project-center')} />}</main></DisplayTimeProvider>;
}
