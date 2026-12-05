import { ArtifactView, type ArtifactViewModel } from './artifact-view.js';
import { DecisionCenter, type DecisionCenterModel, type DecisionReviewController } from './decision-center.js';
import { AcceptancePanel, type AcceptancePanelModel } from './acceptance-panel.js';
import { TaskProgress } from './task-progress.js';

export interface TaskDetailModel { goal: string; state: string; projectName: string; agentName: string; activity: readonly string[]; artifacts: readonly ArtifactViewModel[]; decisions?: readonly DecisionCenterModel[]; acceptance?: AcceptancePanelModel; }

export function TaskDetail({ task, artifacts, progress, decisionReview }: Readonly<{ decisionReview?: DecisionReviewController | undefined; task: TaskDetailModel; artifacts?: import('react').ReactNode; progress?: import('react').ReactNode }>) {
  return <section aria-label="Task detail"><h2>{task.goal}</h2><p>{task.state}</p><p>{task.projectName} · {task.agentName}</p>{task.state === 'RUNNING / RECONCILING' ? <p>Previous execution outcome is being determined. No duplicate execution will start.</p> : null}{task.state === 'CANCELLING' ? <p>Cancellation remains active until the process stops and leases release.</p> : null}{progress ?? <TaskProgress activity={task.activity} />}{task.acceptance ? <AcceptancePanel acceptance={task.acceptance} /> : null}{task.decisions?.map((decision) => <DecisionCenter key={decision.decisionId} decision={decision} controller={decisionReview} />)}<section aria-label="Artifacts"><h3>Artifacts</h3>{artifacts ?? (task.artifacts.length === 0 ? <p>No artifacts available.</p> : task.artifacts.map((artifact) => <ArtifactView key={artifact.checksum} artifact={artifact} />))}</section></section>;
}
