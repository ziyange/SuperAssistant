import { createHash, createHmac } from 'node:crypto';

export type UserInputView = Readonly<{ sessionHash: string; requestHash: string; payloadHash: string;
  header: string; question: string; options: readonly Readonly<{ label: string; description: string }>[] }>;
export type UserInputRequest = Readonly<{ id: string | number; threadId: string; questionId: string; view: UserInputView }>;
const record = (value: unknown): value is Record<string, unknown> => value !== null && typeof value === 'object' && !Array.isArray(value);
const keys = (value: Record<string, unknown>, names: string) => Object.keys(value).sort().join(',') === names;
const text = (value: unknown, max: number): value is string => typeof value === 'string' && value.trim() === value && value.length > 0
  && value.length <= max && !/[\p{Cc}\p{Cf}]/u.test(value);
export const requestId = (value: unknown): value is string | number => typeof value === 'number' ? Number.isSafeInteger(value)
  : typeof value === 'string' && /^[a-z0-9_-]{1,128}$/i.test(value);

/** Pinned rust-v0.121.0 subset: one explicit binary question, never an execution approval. */
export function parseUserInput(message: Record<string, unknown>, threadId: string, turnId: string, key: Uint8Array): UserInputRequest {
  const p = message.params;
  if (message.method !== 'item/tool/requestUserInput' || !requestId(message.id) || !record(p)
    || !keys(p, 'itemId,questions,threadId,turnId') || p.threadId !== threadId || p.turnId !== turnId
    || !text(p.itemId, 128) || !Array.isArray(p.questions) || p.questions.length !== 1) throw Error('INPUT_UNAVAILABLE');
  const q: unknown = p.questions[0];
  if (!record(q) || !keys(q, 'header,id,isOther,isSecret,options,question') || !text(q.id, 128) || !text(q.header, 200)
    || !text(q.question, 8000) || q.isOther !== false || q.isSecret !== false || !Array.isArray(q.options) || q.options.length !== 2) throw Error('INPUT_UNAVAILABLE');
  const options = q.options.map((option: unknown, index: number) => {
    if (!record(option) || !keys(option, 'description,label') || option.label !== ['Allow', 'Deny'][index] || !text(option.description, 2000)) throw Error('INPUT_UNAVAILABLE');
    return Object.freeze({ label: option.label as string, description: option.description });
  });
  const mac = (domain: string, value: unknown) => createHmac('sha256', key).update(domain + ':' + JSON.stringify(value)).digest('hex');
  return Object.freeze({ id: message.id, threadId, questionId: q.id, view: Object.freeze({
    sessionHash: createHash('sha256').update(key).digest('hex'), requestHash: mac('request-v1', message.id),
    payloadHash: mac('input-v1', p), header: q.header, question: q.question, options: Object.freeze(options)
  }) });
}
