import { protectedStartDiagnostics, protectedStartDiagnosticError } from '../../dist/main/protected-start-diagnostics.js';
import { spawn } from 'node:child_process';
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import process from 'node:process';

const directory = process.argv[3];
if (!directory) throw new Error('Missing disposable fixture directory');
const diagnostics = protectedStartDiagnostics('wrapper');
let diagnosticPhase = 'BOOTSTRAP';
function diagnostic(event, fields = {}) { diagnostics.emit(event, { phase: diagnosticPhase, ...fields }); }
diagnostic('bootstrap');
if (diagnostics.enabled) {
  process.on('uncaughtExceptionMonitor', error => diagnostic('uncaught', protectedStartDiagnosticError(error)));
  process.on('exit', code => diagnostic('exit', { code }));
}
diagnosticPhase = 'SPAWN_DESCENDANT';
const child = spawn(process.execPath, ['-e', 'setInterval(() => {}, 1000)'], { stdio: 'ignore', windowsHide: true });
diagnostic('spawn_returned', { childPidPresent: Number.isSafeInteger(child.pid) });
if (!child.pid) throw new Error('Fixture child unavailable');
diagnosticPhase = 'WRITE_MARKERS';
writeFileSync(join(directory, 'parent.pid'), String(process.pid), { flag: 'wx' });
writeFileSync(join(directory, 'child.pid'), String(child.pid), { flag: 'wx' });
diagnosticPhase = 'IMPORT_APP_SERVER';
diagnostic('import_begin');
await import('../../../../packages/codex-adapter/tests/fixtures/execution-app-server.mjs');
diagnostic('import_end');
