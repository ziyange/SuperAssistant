/* global window */
import { useCallback, useEffect, useRef, useState } from 'react';
import type { CodexCheckProjection, CodexRegistrationProjection, DisplaySettingsProjection } from '../shared/ipc-contract.js';
import { DisplayTimestamp } from './display-time.js';

type State = { status: 'LOADING' | 'READY' | 'ERROR'; settings?: DisplaySettingsProjection; saving: boolean; notice: string };
export function useDisplaySettings() {
  const [state, setState] = useState<State>({ status: 'LOADING', saving: false, notice: '' });
  const latest = useRef<DisplaySettingsProjection | undefined>(undefined);
  const request = useRef(0), mounted = useRef(false), saving = useRef(false);
  const accept = useCallback((settings: DisplaySettingsProjection) => {
    if (settings.revision < (latest.current?.revision ?? 0)) return latest.current!;
    latest.current = settings; return settings;
  }, []);
  const reload = useCallback(async () => {
    const ticket = ++request.current;
    setState(previous => ({ ...previous, status: 'LOADING', notice: '' }));
    try {
      const api = window.superAssistant;
      if (!api?.getDisplaySettings) throw Error();
      const response = await api.getDisplaySettings();
      if (!('displaySettings' in response)) throw Error();
      if (mounted.current && ticket === request.current) setState({ status: 'READY', settings: accept(response.displaySettings), saving: saving.current, notice: '' });
    } catch { if (mounted.current && ticket === request.current) setState(previous => ({ ...previous, status: 'ERROR', notice: '显示设置无法加载；当前暂用 UTC 显示。' })); }
  }, [accept]);
  useEffect(() => { mounted.current = true; void reload(); return () => { mounted.current = false; ++request.current; }; }, [reload]);
  const save = async (timeZone: string) => {
    if (saving.current || !latest.current) return;
    saving.current = true;
    ++request.current;
    setState(previous => ({ ...previous, saving: true, notice: '' }));
    try {
      const api = window.superAssistant;
      if (!api?.setDisplaySettings) throw Error();
      const response = await api.setDisplaySettings({ timeZone, expectedRevision: latest.current.revision });
      if (!('displaySettingsResult' in response)) throw Error();
      const result = response.displaySettingsResult;
      if (mounted.current) setState({ status: 'READY', settings: accept(result.settings), saving: false, notice: result.status === 'SAVED' ? '显示时区已保存。' : result.status === 'UNCHANGED' ? '显示时区未改变。' : '设置已被其他窗口修改，已加载最新值；请核对后重试。' });
    } catch { if (mounted.current) setState(previous => ({ ...previous, status: 'ERROR', saving: false, notice: '暂时无法确认保存结果，请重新加载核对。' })); }
    finally { saving.current = false; }
  };
  return { ...state, reload, save };
}
type Controller = ReturnType<typeof useDisplaySettings>;
export function Settings({ controller, codex, registration, onManageAgent, onManageProjects }: Readonly<{ controller: Controller; codex?: CodexCheckProjection | undefined; registration?: CodexRegistrationProjection | undefined; onManageAgent: () => void; onManageProjects: () => void }>) {
  const { settings, status, saving, notice } = controller;
  const [selected, setSelected] = useState(settings?.timeZone ?? 'UTC');
  useEffect(() => { if (settings) setSelected(settings.timeZone); }, [settings]);
  return <section aria-label="Settings"><h2>显示设置</h2><p>此桌面用户配置仅影响时间显示；原始业务时间始终以 UTC 保存。</p>{status !== 'READY' && <p role={status === 'ERROR' ? 'alert' : 'status'}>{status === 'LOADING' ? '正在加载显示设置；暂用 UTC 显示。' : '显示设置不可用；暂用 UTC 显示。'}</p>}{notice && <p role="status">{notice}</p>}{status === 'READY' && settings && <><p>{settings.source === 'DEFAULT' ? '尚未保存，使用默认 UTC。' : `已保存版本 ${settings.revision}，显示时区 ${settings.timeZone}。`}</p><label>显示时区<select value={selected} disabled={saving} onChange={event => setSelected(event.target.value)}>{settings.availableTimeZones.map(zone => <option key={zone} value={zone}>{zone}</option>)}</select></label><button type="button" disabled={saving} onClick={() => void controller.save(selected)}>{saving ? '正在保存…' : '保存显示时区'}</button><h3>显示设置变更记录</h3>{settings.truncated && <p>仅显示最近 20 条，历史记录仍保留。</p>}{settings.history.length === 0 ? <p>暂无显示设置变更。</p> : <ol>{settings.history.map(item => <li key={item.revision}>版本 {item.previousRevision} → {item.revision}：{item.beforeTimeZone} → {item.timeZone}，{item.actor} · <DisplayTimestamp value={item.changedAt}/></li>)}</ol>}</>}<button type="button" disabled={saving || status === 'LOADING'} onClick={() => void controller.reload()}>重新加载显示设置</button><h2>运行时与项目</h2><p>{codex?.state === 'CHECKED' ? `Codex ${codex.version}：${codex.connection} / ${codex.availability}` : registration?.state === 'RECHECK_REQUIRED' ? `Codex ${registration.version} 已登记，需重新检查。` : registration?.state === 'NOT_REGISTERED' ? '尚未登记 Codex。' : 'Codex 状态暂时无法加载。'}</p><button type="button" onClick={onManageAgent}>管理 Codex 与功能</button><button type="button" onClick={onManageProjects}>管理项目</button></section>;
}
