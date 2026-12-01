import type { CodexCheckProjection, CodexRegistrationProjection, TaskRendererProjection } from '../shared/ipc-contract.js';
import { DisplayTimestamp } from './display-time.js';

const taskStates = new Set(['QUEUED', 'RUNNING', 'RUNNING / RECONCILING', 'CANCELLING', 'ACCEPTANCE_PENDING', 'COMPLETED', 'FAILED', 'CANCELLED']);
type Props = Readonly<{
  codex?: CodexCheckProjection | undefined;
  registration?: CodexRegistrationProjection | undefined;
  total?: number | undefined;
  hasMore?: boolean | undefined;
  checking: boolean;
  taskRead: 'LOADING' | 'READY' | 'TASK_ERROR' | 'DECISION_ERROR';
  tasks: readonly Pick<TaskRendererProjection, 'state'>[];
  onRefresh: () => void;
  onManageAgent: () => void;
  onManageTasks: () => void;
}>;

export function DegradedState(props: Props | Readonly<{reason:string}>) {
  if ('reason' in props) return <section aria-label="Degraded state" role="status"><p>{props.reason}</p><p>Read-only diagnostics remain available. No retry or new dispatch is authorized.</p></section>;
  return <CapabilityOverview {...props}/>;
}
function CapabilityOverview({ codex, registration, checking, taskRead, tasks, total, hasMore, onRefresh, onManageAgent, onManageTasks }: Props) {
  let registrationText: string;
  if (!registration) registrationText = '正在读取 Codex 登记。';
  else if (registration.state === 'NOT_REGISTERED') registrationText = '尚未登记 Codex，请在 Agent Center 连接。';
  else if (registration.state === 'UNAVAILABLE') registrationText = 'Codex 登记读取失败，连接情况未验证。';
  else registrationText = codex?.state === 'CHECKED' || checking ? '已有 Codex 登记；登记信息不代表实时健康。' : '已有 Codex 登记；本次启动后仍需重新检查。';
  let connection: string | undefined;
  if (checking) connection = '正在检查 Codex；先前观察不作为当前结果。';
  else if (codex && !registration) connection = '最近检查结果暂不展示，等待本次登记读取。';
  else if (codex?.state === 'CHECKED' && registration?.state !== 'RECHECK_REQUIRED') connection = '当前登记未确认，先前检查不作为当前连接结果。';
  else if (codex?.state === 'CHECKED') {
    const connections = { CONNECTED: '连接检查通过', AUTH_REQUIRED: '需要认证', VERSION_UNSUPPORTED: '版本不兼容', UNAVAILABLE: '连接不可用' };
    const availability = { AVAILABLE: '可用', PAUSED: '已暂停', UNAVAILABLE: '不可用' };
    connection = `最近检查：${connections[codex.connection]}；当时执行可用性：${availability[codex.availability]}。`;
  } else if (codex?.state === 'CANCELLED') connection = 'Codex 检查已取消，连接情况未验证。';
  else if (codex?.state === 'UNAVAILABLE') connection = 'Codex 检查不可用，连接情况未验证。';

  const partial = hasMore || total === undefined || total !== tasks.length;
  const readable = taskRead === 'READY' || taskRead === 'DECISION_ERROR';
  const reconciling = tasks.filter(task => task.state === 'RUNNING / RECONCILING').length;
  const cancelling = tasks.filter(task => task.state === 'CANCELLING').length;
  const unknown = tasks.some(task => !taskStates.has(task.state));
  return <section aria-label="能力与恢复概况"><h2>能力与恢复概况</h2>
    <div role="status"><p>{registrationText}</p>{connection && <p>{connection}</p>}
      {!checking && codex?.state === 'CHECKED' && registration?.state === 'RECHECK_REQUIRED' && <p>观察时间：<DisplayTimestamp value={codex.observedAt} />；历史观察，不代表实时健康或执行授权。</p>}
      {!readable ? <p>{taskRead === 'LOADING' ? '正在读取任务状态，尚不能判断恢复情况。' : '任务状态读取失败，恢复情况未知。'}</p>
        : <><p>已加载 {tasks.length} 项任务{total === undefined ? '；总数未读取' : `，共 ${total} 项`}。</p>{partial && <p>目录尚未完整读取，整体恢复情况未知；以下仅统计已加载任务。</p>}{unknown && <p>存在无法识别的任务状态，请到 Task Center 核对。</p>}
          {reconciling || cancelling ? <p>本次任务投影：{reconciling} 项待对账，{cancelling} 项取消中。</p>
            : !unknown && <p>本次任务投影未显示待对账或取消中的任务。</p>}
          <p>以上仅为本次读取的任务投影，不代表全部 Attempt 已完成对账；取消中不代表进程树已终止或租约已释放。</p>
          {taskRead === 'DECISION_ERROR' && <p>决策状态读取失败，请到 Task Center 核对。</p>}
        </>}
    </div>
    <p>正式授权执行尚未接通；连接检查和只读刷新不会授权执行、重试或重派。</p>
    <button type="button" onClick={onRefresh} disabled={taskRead === 'LOADING'}>刷新只读状态</button>
    <button type="button" onClick={onManageAgent}>查看 Codex 连接</button>
    <button type="button" onClick={onManageTasks}>查看任务状态</button>
  </section>;
}
