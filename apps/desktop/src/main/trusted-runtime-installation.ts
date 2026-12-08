/* eslint-disable no-unused-vars -- Main-only native port signatures. */
import { Buffer } from 'node:buffer';
import { createHash, createPublicKey, verify } from 'node:crypto';
import { opendirSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import process from 'node:process';

export type InstallationPolicy = Readonly<{
  manifestPublicKey: string;
  requiredPaths: readonly string[];
  signedImages: readonly Readonly<{ path: string; certificateSha256: string }>[];
}>;
export type InstallationBinding = Readonly<{ root: string; manifestSha256: string; policySha256: string }>;
export interface VerifiedRuntimeInstallation { readonly binding: InstallationBinding; isCurrent(): boolean; close(): boolean; }
const verifiedInstallations = new WeakMap<object, InstallationBinding>();
const verifiedMembers = new WeakMap<object, ReadonlyMap<string, string>>();
/** Main-only member role lookup from the independently authenticated closure. */
export function verifiedRuntimeMember(value: unknown, relative: string): Readonly<{ path: string; sha256: string }> | null {
  if (!value || typeof value !== 'object') return null;
  const identity = verifiedInstallations.get(value), members = verifiedMembers.get(value);
  const sha256 = members?.get(relative);
  if (!identity || !sha256 || !isVerifiedRuntimeInstallation(value, identity)) return null;
  return Object.freeze({ path: join(identity.root, relative), sha256 });
}
export function isVerifiedRuntimeInstallation(value: unknown, expected: InstallationBinding): boolean {
  if (!value || typeof value !== 'object') return false;
  const binding = verifiedInstallations.get(value);
  if (!binding) return false;
  try {
    return binding.root === expected.root && binding.manifestSha256 === expected.manifestSha256
      && binding.policySha256 === expected.policySha256 && (value as VerifiedRuntimeInstallation).isCurrent() === true;
  } catch { return false; }
}
type Entry = Readonly<{ path: string; sha256: string; size: number }>;
type PinnedFile = { check(): boolean; close(): boolean; verifySignature(signer: string): boolean };
type NativeFiles = {
  pinRuntimeFile(root: string, relative: string, digest: string, size: number): PinnedFile;
  verifyRuntimeFile(file: PinnedFile, root: string, relative: string, digest: string): boolean;
};
const unavailable = () => new Error('Runtime installation unavailable');
function relativePath(value: unknown): value is string {
  return typeof value === 'string' && value.length > 0 && value.length <= 2048
    && value.split('/').every(part => /^[A-Za-z0-9_@.-]+$/.test(part) && part !== '.' && part !== '..'
      && !part.endsWith('.') && !/^(CON|PRN|AUX|NUL|COM[1-9]|LPT[1-9])(\.|$)/i.test(part));
}
function samePaths(a: readonly string[], b: readonly string[]): boolean {
  const left = [...a].sort(), right = [...b].sort();
  return left.length === right.length && left.every((path, index) => path === right[index]);
}
function scan(root: string): string[] {
  const files: string[] = []; let visited = 0;
  const deadline = Date.now() + 5000;
  const walk = (folder: string, relative: string, depth: number) => {
    if (depth > 32 || Date.now() >= deadline) throw unavailable();
    const directory = opendirSync(folder);
    try {
      for (let entry = directory.readSync(); entry; entry = directory.readSync()) {
        if (++visited > 1024 || Date.now() >= deadline) throw unavailable();
        const name = relative ? relative + '/' + entry.name : entry.name;
        if (!relativePath(name)) throw unavailable();
        if (entry.isDirectory()) walk(join(folder, entry.name), name, depth + 1);
        else if (entry.isFile()) { files.push(name); if (files.length > 512) throw unavailable(); }
        else throw unavailable();
      }
    } finally { directory.closeSync(); }
  };
  walk(root, '', 0);
  return files;
}
function closeFiles(files: readonly PinnedFile[]): boolean {
  let complete = true;
  for (const file of files) { try { if (file.close() !== true) complete = false; } catch { complete = false; } }
  return complete;
}
/** Requires a trusted main/bootstrap and independent public policy.
 * Does not authenticate the currently executing unsigned application.
 * This preparatory verifier is not wired to a production execution route.
 */
export function verifyTrustedRuntimeInstallation(root: string, manifest: Buffer, signature: Buffer, policy: InstallationPolicy): VerifiedRuntimeInstallation {
  const pinned: PinnedFile[] = [];
  try {
    if (process.platform !== 'win32' || typeof root !== 'string' || !Buffer.isBuffer(manifest)
        || manifest.length === 0 || manifest.length > 1048576 || !Buffer.isBuffer(signature) || signature.length !== 64
        || !policy || typeof policy.manifestPublicKey !== 'string' || policy.manifestPublicKey.length > 16384) throw unavailable();
    const key = createPublicKey(policy.manifestPublicKey);
    if (key.asymmetricKeyType !== 'ed25519' || !verify(null, manifest, key, signature)) throw unavailable();
    const parsed: unknown = JSON.parse(manifest.toString('utf8'));
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) throw unavailable();
    const object = parsed as Record<string, unknown>;
    if (Object.keys(object).join(',') !== 'version,entries' || object.version !== 1
        || !Array.isArray(object.entries) || object.entries.length < 1 || object.entries.length > 512
        || !Buffer.from(JSON.stringify(object)).equals(manifest)) throw unavailable();
    const entries: Entry[] = []; let total = 0;
    for (const item of object.entries) {
      if (!item || typeof item !== 'object' || Array.isArray(item)) throw unavailable();
      const entry = item as Record<string, unknown>;
      if (Object.keys(entry).join(',') !== 'path,sha256,size' || !relativePath(entry.path)
          || typeof entry.sha256 !== 'string' || !/^[0-9a-f]{64}$/.test(entry.sha256)
          || typeof entry.size !== 'number' || !Number.isSafeInteger(entry.size) || entry.size <= 0 || entry.size > 268435456) throw unavailable();
      total += entry.size;
      if (total > 1073741824) throw unavailable();
      entries.push(Object.freeze({ path: entry.path, sha256: entry.sha256, size: entry.size }));
    }
    const paths = entries.map(entry => entry.path);
    if (new Set(paths.map(path => path.toLowerCase())).size !== paths.length
        || !Array.isArray(policy.requiredPaths) || policy.requiredPaths.length < 1 || !policy.requiredPaths.every(relativePath)
        || new Set(policy.requiredPaths.map(path => path.toLowerCase())).size !== policy.requiredPaths.length
        || policy.requiredPaths.some(path => !paths.includes(path))
        || !Array.isArray(policy.signedImages) || policy.signedImages.length < 1 || policy.signedImages.length > paths.length) throw unavailable();
    const signed = policy.signedImages.map(image => {
      if (!image || !relativePath(image.path) || !paths.includes(image.path) || !policy.requiredPaths.includes(image.path)
          || typeof image.certificateSha256 !== 'string' || !/^[0-9a-f]{64}$/.test(image.certificateSha256)) throw unavailable();
      return Object.freeze({ path: image.path, certificateSha256: image.certificateSha256 });
    });
    if (new Set(signed.map(image => image.path)).size !== signed.length || !samePaths(scan(root), paths)) throw unavailable();
    const binding: unknown = createRequire(import.meta.url)('../native/process_owner.node');
    if (!binding || typeof binding !== 'object' || !('pinRuntimeFile' in binding) || typeof binding.pinRuntimeFile !== 'function'
        || !('verifyRuntimeFile' in binding) || typeof binding.verifyRuntimeFile !== 'function') throw unavailable();
    const native = binding as NativeFiles;
    for (const entry of entries) {
      const file = native.pinRuntimeFile(root, entry.path, entry.sha256, entry.size);
      pinned.push(file);
      if (!native.verifyRuntimeFile(file, root, entry.path, entry.sha256)) throw unavailable();
      const expected = signed.find(image => image.path === entry.path);
      if (expected && file.verifySignature(expected.certificateSha256) !== true) throw unavailable();
    }
    if (!samePaths(scan(root), paths) || !pinned.every(file => file.check() === true)) throw unavailable();
    let closing = false;
    const identity = Object.freeze({ root, manifestSha256: createHash('sha256').update(manifest).digest('hex'),
      policySha256: createHash('sha256').update(JSON.stringify({ manifestPublicKey: policy.manifestPublicKey,
        requiredPaths: [...policy.requiredPaths], signedImages: signed })).digest('hex') });
    const installation = Object.freeze({
      binding: identity,
      isCurrent(): boolean {
        if (closing) return false;
        try {
          return samePaths(scan(root), paths)
            && entries.every((entry, index) => {
              const file = pinned[index];
              return file !== undefined && native.verifyRuntimeFile(file, root, entry.path, entry.sha256) === true;
            });
        } catch { return false; }
      },
      close(): boolean { closing = true; return closeFiles(pinned); }
    });
    verifiedInstallations.set(installation, identity);
    verifiedMembers.set(installation, new Map(entries.map(entry => [entry.path, entry.sha256])));
    return installation;
  } catch {
    if (!closeFiles(pinned)) throw new Error('Runtime installation cleanup incomplete');
    throw unavailable();
  }
}
