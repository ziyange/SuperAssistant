/* eslint-disable no-unused-vars -- Native port signatures describe the tested boundary. */
import { createHash, generateKeyPairSync, sign } from 'node:crypto';
import { Buffer } from 'node:buffer';
import { execFileSync } from 'node:child_process';
import process from 'node:process';
import console from 'node:console';
import { createRequire } from 'node:module';
import { copyFileSync, linkSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, unlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { expect, test } from 'vitest';

async function withCleanup(body: () => void | Promise<void>, cleanup: () => void | Promise<void>): Promise<void> {
  const errors: unknown[] = [];
  try { await body(); } catch (error) { errors.push(error); }
  try { await cleanup(); } catch (error) { errors.push(error); }
  if (errors.length === 1) throw errors[0];
  if (errors.length > 1) throw new AggregateError(errors, 'Test and owned resource cleanup failed');
}


test('a runtime file is pinned to actual bytes and rejects writes until its native capsule closes', async () => {
  const root = mkdtempSync(join(tmpdir(), 'sa-runtime-pin-'));
  const path = join(root, 'entry.mjs');
  const bytes = 'export const answer = 42;\n';
  writeFileSync(path, bytes);
  const digest = createHash('sha256').update(bytes).digest('hex');
  const addon = createRequire(import.meta.url)(resolve('apps/desktop/native/build/Release/process_owner.node'));
  let file: { check(): boolean; close(): boolean; verifySignature(expected: string): boolean } | undefined;
  await withCleanup(async () => {
    expect(() => { file = addon.pinRuntimeFile(root, 'entry.mjs', digest, bytes.length); }).not.toThrow();
    expect(file!.check()).toBe(true);
    expect(file!.check.call({})).toBe(false);
    expect(file!.close.call({})).toBe(false);
    expect(file!.check()).toBe(true);
    expect(() => writeFileSync(path, 'changed')).toThrow();
    expect(file!.verifySignature('0'.repeat(64))).toBe(false);
    expect(addon.verifyRuntimeFile({}, root, 'entry.mjs', digest)).toBe(false);
    expect(file!.close()).toBe(true);
    expect(file!.check()).toBe(false);
    writeFileSync(path, 'changed');
    expect(() => addon.pinRuntimeFile(root, 'entry.mjs', digest, bytes.length)).toThrow();
    const sameSize = bytes.replace('42', '43');
    expect(sameSize.length).toBe(bytes.length);
    writeFileSync(path, sameSize);
    expect(() => addon.pinRuntimeFile(root, 'entry.mjs', digest, bytes.length)).toThrow();
    file = addon.pinRuntimeFile(root, 'entry.mjs', createHash('sha256').update(sameSize).digest('hex'), bytes.length);
    expect(file!.check()).toBe(true);
  }, async () => {
    if (file && !file.close()) throw new Error('Native file cleanup incomplete');
    rmSync(root, { recursive: true, force: true });
  });
});

type InstallationApi = typeof import('../../src/main/trusted-runtime-installation.js');
const installationApi = (): InstallationApi => createRequire(import.meta.url)(resolve('apps/desktop/dist/main/trusted-runtime-installation.js'));
function signedFixture(certificateSha256: string) {
  const root = mkdtempSync(join(tmpdir(), 'sa-signed-runtime-'));
  const { publicKey, privateKey } = generateKeyPairSync('ed25519');
  copyFileSync(process.execPath, join(root, 'runtime.exe'));
  writeFileSync(join(root, 'entry.mjs'), 'export const fixture = true;\n');
  const entries = ['runtime.exe', 'entry.mjs'].map(path => {
    const bytes = readFileSync(join(root, path));
    return { path, sha256: createHash('sha256').update(bytes).digest('hex'), size: bytes.length };
  });
  const manifest = Buffer.from(JSON.stringify({ version: 1, entries }));
  const signature = sign(null, manifest, privateKey);
  const policy = { manifestPublicKey: publicKey.export({ type: 'spki', format: 'pem' }).toString(),
    requiredPaths: ['runtime.exe', 'entry.mjs'], signedImages: [{ path: 'runtime.exe', certificateSha256 }] };
  return { root, entries, manifest, signature, policy, privateKey };
}
let signerDiagnosticReported = false;
function windowsSigner(): string {
  const parentStartedAt = Date.now();
  const script = String.raw`$o=${parentStartedAt}; $w=[System.Diagnostics.Stopwatch]::StartNew(); function Write-SignerPhase([string]$p){[Console]::Error.WriteLine(('SA_SIGNER_{0}:{1}:{2}' -f $p,$w.ElapsedMilliseconds,([DateTimeOffset]::UtcNow.ToUnixTimeMilliseconds()-$o)))}; Write-SignerPhase 'ENTRY'; Write-SignerPhase 'MODULE_BEGIN'; Import-Module -Name Microsoft.PowerShell.Security -ErrorAction Stop; Write-SignerPhase 'MODULE_RETURN'; Write-SignerPhase 'AUTH_BEGIN'; $s=Get-AuthenticodeSignature -LiteralPath $env:SA_SIGNATURE_FIXTURE; Write-SignerPhase 'AUTH_RETURN'; if($s.Status -ne 'Valid' -or $s.SignatureType -ne 'Authenticode'){throw 'Test embedded signature unavailable'}; Write-SignerPhase 'HASH_BEGIN'; $s.SignerCertificate.GetCertHashString([System.Security.Cryptography.HashAlgorithmName]::SHA256).ToLowerInvariant(); Write-SignerPhase 'HASH_RETURN'`;
  const started = process.hrtime.bigint();
  try {
    return execFileSync(join(process.env.SystemRoot ?? 'C:/Windows', 'System32/WindowsPowerShell/v1.0/powershell.exe'),
      ['-NoProfile', '-NonInteractive', '-Command', script], { encoding: 'utf8', windowsHide: true, timeout: 15000, stdio: 'pipe',
        env: { SystemRoot: process.env.SystemRoot, TEMP: process.env.TEMP, TMP: process.env.TMP,
          SA_SIGNATURE_FIXTURE: process.execPath,
          PSModulePath: join(process.env.SystemRoot ?? 'C:/Windows', 'System32/WindowsPowerShell/v1.0/Modules') }
      }).trim();
  } catch (error) {
    if (!signerDiagnosticReported) {
      signerDiagnosticReported = true;
      const failure: { code?: unknown; stderr?: unknown } = error && typeof error === 'object' ? error : {};
      const stderr = typeof failure.stderr === 'string' ? failure.stderr
        : Buffer.isBuffer(failure.stderr) ? failure.stderr.toString('utf8') : '';
      const stages = stderr.split(/\r?\n/).filter(line => /^SA_SIGNER_(?:ENTRY|MODULE_BEGIN|MODULE_RETURN|AUTH_BEGIN|AUTH_RETURN|HASH_BEGIN|HASH_RETURN):[0-9]{1,9}:-?[0-9]{1,9}$/.test(line)).slice(0, 7);
      console.error('SA_SIGNER_DIAGNOSTIC', JSON.stringify({
        code: failure.code === 'ETIMEDOUT' ? 'ETIMEDOUT' : 'OTHER',
        wallMs: Math.min(999999999, Number((process.hrtime.bigint() - started) / 1000000n)), stages
      }));
    }
    throw error;
  }
}
test('an independently signed complete manifest pins actual files and the expected Windows signer', async () => {
  const fixture = signedFixture(windowsSigner());
  let installation: ReturnType<InstallationApi['verifyTrustedRuntimeInstallation']> | undefined;
  await withCleanup(async () => {
    expect(() => { installation = installationApi().verifyTrustedRuntimeInstallation(fixture.root, fixture.manifest, fixture.signature, fixture.policy); }).not.toThrow();
    expect(installation!.isCurrent()).toBe(true);
    expect(installationApi().isVerifiedRuntimeInstallation(installation, installation!.binding)).toBe(true);
    expect(installationApi().isVerifiedRuntimeInstallation(installation, { ...installation!.binding, root: fixture.root + '-other' })).toBe(false);
    expect(installationApi().isVerifiedRuntimeInstallation(installation, { ...installation!.binding, manifestSha256: '0'.repeat(64) })).toBe(false);
    expect(installationApi().isVerifiedRuntimeInstallation(installation, { ...installation!.binding, policySha256: '0'.repeat(64) })).toBe(false);
    expect(() => writeFileSync(join(fixture.root, 'entry.mjs'), 'changed')).toThrow();
    expect(installation!.close()).toBe(true);
    expect(installation!.isCurrent()).toBe(false);
    expect(installationApi().isVerifiedRuntimeInstallation(installation, installation!.binding)).toBe(false);
    writeFileSync(join(fixture.root, 'entry.mjs'), 'changed');
    expect(() => installationApi().verifyTrustedRuntimeInstallation(fixture.root, fixture.manifest, fixture.signature, fixture.policy)).toThrow('Runtime installation unavailable');
  }, async () => {
    if (installation && !installation.close()) throw new Error('Installation cleanup incomplete');
    rmSync(fixture.root, { recursive: true, force: true });
  });
}, 30000);

test('a forged installation object cannot supply native installation evidence', () => {
  let result: boolean | undefined;
  expect(() => {
    result = installationApi().isVerifiedRuntimeInstallation(
      { isCurrent: () => true, close: () => true },
      { root: 'C:/forged', manifestSha256: '0'.repeat(64), policySha256: '0'.repeat(64) });
  }).not.toThrow();
  expect(result).toBe(false);
});

const rejectedInstallations = ['untrusted-key', 'wrong-pe-signer', 'unsigned-image', 'manifest-tamper', 'content-tamper',
  'missing-file', 'extra-file', 'traversal', 'duplicate-case', 'incomplete-required', 'manifest-whitespace'] as const;
let signerCache: string | undefined;
for (const variant of rejectedInstallations) {
  test('installation refuses ' + variant + ' without retaining file locks', () => {
    signerCache ??= windowsSigner();
    const fixture = signedFixture(signerCache);
    let manifest = fixture.manifest, signature = fixture.signature;
    const policy = { ...fixture.policy, requiredPaths: [...fixture.policy.requiredPaths],
      signedImages: fixture.policy.signedImages.map(image => ({ ...image })) };
    try {
      if (variant === 'untrusted-key') policy.manifestPublicKey = generateKeyPairSync('ed25519').publicKey.export({ type: 'spki', format: 'pem' }).toString();
      if (variant === 'wrong-pe-signer') policy.signedImages[0]!.certificateSha256 = '0'.repeat(64);
      if (variant === 'unsigned-image') policy.signedImages = [{ path: 'entry.mjs', certificateSha256: signerCache }];
      if (variant === 'manifest-tamper') { manifest = Buffer.from(manifest); manifest[0] = 0; }
      if (variant === 'content-tamper') writeFileSync(join(fixture.root, 'entry.mjs'), 'export const fixture = nope;\n');
      if (variant === 'missing-file') unlinkSync(join(fixture.root, 'entry.mjs'));
      if (variant === 'extra-file') writeFileSync(join(fixture.root, 'extra.mjs'), 'unexpected');
      if (variant === 'incomplete-required') policy.requiredPaths.push('missing-addon.node');
      if (variant === 'traversal' || variant === 'duplicate-case') {
        const entries = fixture.entries.map(entry => ({ ...entry }));
        if (variant === 'traversal') entries[1]!.path = '../entry.mjs';
        else entries.push({ ...entries[1]!, path: 'ENTRY.MJS' });
        manifest = Buffer.from(JSON.stringify({ version: 1, entries }));
        signature = sign(null, manifest, fixture.privateKey);
      }
      if (variant === 'manifest-whitespace') {
        manifest = Buffer.concat([Buffer.from(' '), manifest]);
        signature = sign(null, manifest, fixture.privateKey);
      }
      expect(() => installationApi().verifyTrustedRuntimeInstallation(fixture.root, manifest, signature, policy)).toThrow('Runtime installation unavailable');
      writeFileSync(join(fixture.root, 'entry.mjs'), 'cleanup witness');
      expect(readFileSync(join(fixture.root, 'entry.mjs'), 'utf8')).toBe('cleanup witness');
    } finally { rmSync(fixture.root, { recursive: true, force: true }); }
  }, 30000);
}
test('reparse directories and hardlink aliases cannot enter the pinned runtime closure', () => {
  const parent = mkdtempSync(join(tmpdir(), 'sa-runtime-alias-'));
  const root = join(parent, 'runtime'), outside = join(parent, 'outside');
  mkdirSync(root); mkdirSync(outside);
  const bytes = 'same bytes';
  writeFileSync(join(root, 'entry.mjs'), bytes); writeFileSync(join(outside, 'entry.mjs'), bytes);
  const digest = createHash('sha256').update(bytes).digest('hex');
  const native = createRequire(import.meta.url)(resolve('apps/desktop/native/build/Release/process_owner.node'));
  try {
    symlinkSync(outside, join(root, 'redirect'), 'junction');
    expect(() => native.pinRuntimeFile(root, 'redirect/entry.mjs', digest, bytes.length)).toThrow('Runtime installation unavailable');
    linkSync(join(root, 'entry.mjs'), join(root, 'alias.mjs'));
    expect(() => native.pinRuntimeFile(root, 'entry.mjs', digest, bytes.length)).toThrow('Runtime installation unavailable');
    expect(readFileSync(join(outside, 'entry.mjs'), 'utf8')).toBe(bytes);
  } finally { rmSync(parent, { recursive: true, force: true }); }
});
