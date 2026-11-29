import { createContext, useContext, type ReactNode } from 'react';
const DisplayZone = createContext<string | undefined>(undefined);
export function DisplayTimeProvider({ timeZone, children }: Readonly<{ timeZone: string; children: ReactNode }>) { return <DisplayZone.Provider value={timeZone}>{children}</DisplayZone.Provider>; }
export function formatDisplayTime(value: string, timeZone: string): string {
  const date = new Date(value);
  if (!Number.isFinite(date.getTime())) return '时间不可用';
  const parts = new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit', fractionalSecondDigits: 3, hourCycle: 'h23', numberingSystem: 'latn' }).formatToParts(date);
  const field = (type: string) => parts.find(part => part.type === type)?.value ?? '';
  return `${field('year')}-${field('month')}-${field('day')} ${field('hour')}:${field('minute')}:${field('second')}.${field('fractionalSecond')} (${timeZone})`;
}
export function DisplayTimestamp({ value }: Readonly<{ value: string }>) {
  const timeZone = useContext(DisplayZone);
  if (!timeZone) return <>{value}</>;
  if (!Number.isFinite(Date.parse(value))) return <span>时间不可用</span>;
  return <time dateTime={value}>{formatDisplayTime(value, timeZone)}</time>;
}
