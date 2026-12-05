/* global process, setImmediate */
import { createInterface } from 'node:readline';
import { appendFileSync } from 'node:fs';

const mode = process.argv[2] ?? 'normal', trace = process.argv[3];
let cwd = '', started = false, answered = false;
const requestId = mode === 'string-id' ? 'input-request' : 501;
const question = { id: 'choice', header: 'Continue', question: 'Continue within the approved task scope?', isOther: false, isSecret: mode === 'secret', options: [{ label: 'Allow', description: 'Continue the existing task' }, { label: 'Deny', description: 'Return a refusal' }] };
const send = message => {
  const bytes = JSON.stringify(message) + '\n';
  if (mode === 'fragmented') { const half = Math.floor(bytes.length / 2); process.stdout.write(bytes.slice(0, half)); setImmediate(() => process.stdout.write(bytes.slice(half))); }
  else process.stdout.write(bytes);
};
const input = () => ({ id: requestId, method: mode === 'unknown-type' ? 'item/commandExecution/requestApproval' : 'item/tool/requestUserInput', params: { threadId: mode === 'wrong-thread' ? 'foreign' : 'thread-1', turnId: 'turn-1', itemId: 'input-1', questions: [question] } });
for await (const line of createInterface({ input: process.stdin })) {
  const message = JSON.parse(line), { id, method, params } = message;
  const reply = result => send({ id, result });
  if (method === 'initialize') reply({ userAgent: 'fixture/0.121.0' });
  else if (method === 'initialized') { /* notification */ }
  else if (method === 'account/read') reply({ requiresOpenaiAuth: true, account: { type: 'chatgpt', email: 'fixture@example.invalid', planType: 'plus' } });
  else if (method === 'thread/start') {
    cwd = params.cwd;
    reply({ thread: { id: 'thread-1', cwd, cliVersion: '0.121.0', turns: [] }, cwd, approvalPolicy: 'on-request', approvalsReviewer: 'user', sandbox: { type: 'workspaceWrite', writableRoots: [cwd], readOnlyAccess: { type: 'fullAccess' }, networkAccess: false, excludeTmpdirEnvVar: true, excludeSlashTmp: true } });
  } else if (method === 'turn/start' && !started) {
    started = true; reply({ turn: { id: 'turn-1', status: 'inProgress' } });
    setImmediate(() => {
      send(input());
      if (mode === 'premature-ack') send({ method: 'serverRequest/resolved', params: { threadId: 'thread-1', requestId } });
      if (mode === 'duplicate') send(input());
      if (mode === 'conflict') send({ ...input(), params: { ...input().params, questions: [{ ...question, question: 'Changed content' }] } });
    });
  } else if (!method && id === requestId && message.result) {
    if (answered || Object.keys(message.result).join(',') !== 'answers' || Object.keys(message.result.answers).join(',') !== 'choice'
      || !Array.isArray(message.result.answers.choice.answers) || message.result.answers.choice.answers.length !== 1
      || !['Allow', 'Deny'].includes(message.result.answers.choice.answers[0])) process.exit(4);
    answered = true; if (trace) appendFileSync(trace, JSON.stringify({ event: 'answer', option: message.result.answers.choice.answers[0] }) + '\n');
    if (mode === 'lost-ack') process.exit(0);
    send({ method: 'serverRequest/resolved', params: { threadId: mode === 'wrong-ack' ? 'foreign' : 'thread-1', requestId } });
    if (trace) appendFileSync(trace, JSON.stringify({ event: 'continued' }) + '\n');
  } else if (method === 'turn/interrupt') reply({});
  else send({ id, error: { code: -32602, message: 'fixture rejected request' } });
}
