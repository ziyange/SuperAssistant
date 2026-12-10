const assert = require('node:assert/strict');
const { Buffer } = require('node:buffer');
const process = require('node:process');
const { spawnSync } = require('node:child_process');
const { existsSync, linkSync, mkdtempSync, mkdirSync, readFileSync, readdirSync, realpathSync, renameSync, rmSync, symlinkSync, truncateSync, writeFileSync } = require('node:fs');
const { tmpdir } = require('node:os');
const { join, resolve } = require('node:path');
const { test } = require('node:test');

const addon = require(resolve('apps/desktop/native/build/Release/process_owner.node'));
const bridge = resolve('apps/desktop/native/build/Release/protected_mcp_bridge.exe');
const testAddon = require(resolve('apps/desktop/native/build/Release/process_owner_test.node'));

for (const [kind, code] of [
  ['output-boundary', 'UNSAFE_OUTPUT_PATH'],
  ['wrong-version', 'ELECTRON_ZIP_VERSION_MISMATCH'],
  ['wrong-digest', 'ELECTRON_ZIP_DIGEST_MISMATCH'],
  ['hardlink', 'UNSAFE_ELECTRON_ZIP'],
  ['reparse', 'UNSAFE_RUNTIME_INPUT'],
  ['oversized', 'UNSAFE_ELECTRON_ZIP']
]) {
  test(`offline package ZIP ${kind} refuses before packaging or network access`, () => {
    const temp = realpathSync.native(tmpdir());
    const input = mkdtempSync(join(temp, 'sa-offline-zip-'));
    const output = mkdtempSync(join(temp, 'sa-package-output-'));
    try {
      const version = JSON.parse(readFileSync(resolve('package.json'), 'utf8')).devDependencies.electron;
      const filename = `electron-v${version}-win32-x64.zip`;
      let archive = join(input, kind === 'wrong-version' ? 'electron-v0.0.0-win32-x64.zip' : filename);
      writeFileSync(archive, 'synthetic invalid archive', { flag: 'wx' });
      if (kind === 'hardlink') linkSync(archive, join(input, 'second-link.zip'));
      if (kind === 'reparse') {
        const original = join(input, 'original'), alias = join(input, 'alias');
        mkdirSync(original); renameSync(archive, join(original, filename));
        symlinkSync(original, alias, 'junction'); archive = join(alias, filename);
      }
      if (kind === 'oversized') truncateSync(archive, 256 * 1024 * 1024 + 1);
      let destination = output;
      if (kind === 'output-boundary') { destination = join(input, 'unapproved-output'); mkdirSync(destination); }
      const result = spawnSync(process.execPath, [resolve('apps/desktop/scripts/package-fixture.mjs'),
        '--source', resolve('.'), '--output', destination, '--electron-zip', archive],
      { encoding: 'utf8', timeout: 5000, maxBuffer: 4096, windowsHide: true });
      assert.ifError(result.error);
      assert.equal(result.status, 1);
      assert.equal(result.stderr.trim(), code);
      assert.deepEqual(readdirSync(output), []);
    } finally {
      for (const [directory, prefix] of [[input, 'sa-offline-zip-'], [output, 'sa-package-output-']]) {
        const path = require('node:path');
        assert.equal(path.dirname(resolve(directory)), temp);
        assert.equal(path.basename(directory).startsWith(prefix), true);
        rmSync(directory, { recursive: true, force: true });
      }
    }
  });
}

test('baseline metadata is read through a bounded native pin and cannot change until released', () => {
  const parent = mkdtempSync(join(tmpdir(), 'sa-baseline-pin-'));
  const path = join(parent, 'HEAD'); writeFileSync(path, 'ref: refs/heads/owned\n');
  let pin;
  try {
    assert.equal(typeof addon.pinBaselineFile, 'function');
    pin = addon.pinBaselineFile(path);
    assert.equal(pin.read().toString('utf8'), 'ref: refs/heads/owned\n');
    assert.equal(pin.check(), true);
    assert.throws(() => writeFileSync(path, 'changed'));
    assert.throws(() => renameSync(path, join(parent, 'replaced')));
    assert.equal(pin.check.call({}), false);
    writeFileSync(join(parent, 'oversized'), Buffer.alloc(8193));
    assert.throws(() => addon.pinBaselineFile(join(parent, 'oversized')));
    assert.equal(pin.close(), true);
    writeFileSync(path, 'released');
    assert.equal(pin.check(), false);
  } finally {
    if (pin) assert.equal(pin.close(), true);
    rmSync(parent, { recursive: true, force: true });
  }
});

test('native effect root writes only through an original Owner and retains root custody until close', async () => {
  const parent = mkdtempSync(join(tmpdir(), 'sa-effect-root-'));
  const checkout = join(parent, 'checkout'); mkdirSync(checkout);
  const owner = addon.startBrokerConfined(bridge, join(parent, 'runtime'), 'attempt-effect-root');
  let root;
  try {
    assert.equal(typeof addon.pinEffectRoot, 'function', 'Handle-bound native effects must exist');
    const frame = Buffer.from('{"jsonrpc":"2.0","id":1,"method":"tools/list"}\n');
    const incoming = owner.brokerRead(); await owner.write(frame);
    assert.deepEqual(await incoming, frame);
    root = addon.pinEffectRoot(owner, 'attempt-effect-root', checkout);
    root.write('result.txt', Buffer.from('first\n'));
    assert.equal(readFileSync(join(checkout, 'result.txt'), 'utf8'), 'first\n');
    root.write('result.txt', Buffer.from('replacement\n'));
    assert.equal(readFileSync(join(checkout, 'result.txt'), 'utf8'), 'replacement\n');
    assert.equal(root.check(), true);
    assert.equal(root.close(), true);
    assert.throws(() => root.write('after.txt', Buffer.from('denied')));
  } finally {
    if (root) assert.equal(root.close(), true);
    assert.equal(await owner.stop(), 'TERMINATED');
    assert.equal(owner.cleanup(), true);
    rmSync(parent, { recursive: true, force: true });
  }
});

test('native mutation consumes the remaining window and uncertain close retains actual handles', async () => {
  const parent = mkdtempSync(join(tmpdir(), 'sa-native-window-close-'));
  const checkout = join(parent, 'checkout'); mkdirSync(checkout);
  const owner = testAddon.startBrokerConfined(bridge, join(parent, 'runtime'), 'attempt-window-close');
  let root;
  try {
    const frame = Buffer.from('{"jsonrpc":"2.0","id":1,"method":"ping"}\n');
    const first = owner.brokerRead(); await owner.write(frame); assert.deepEqual(await first, frame);
    root = testAddon.pinEffectRoot(owner, 'attempt-window-close', checkout);
    assert.equal(root.delayMutationForTest(), true);
    assert.throws(() => root.write('expired.txt', Buffer.from('no'), 5), /PROTECTED_EFFECT_DENIED/);
    assert.equal(existsSync(join(checkout, 'expired.txt')), false);
    assert.equal(root.check(), true);
    assert.equal(root.failCloseForTest(), true);
    assert.equal(root.close(), false);
    assert.equal(root.heldForTest(), true);
    assert.throws(() => renameSync(checkout, join(parent, 'replacement')));
    assert.equal(root.check(), false);
    assert.equal(root.close(), false, 'Known physical cleanup cannot erase the earlier uncertain close');
    assert.equal(root.heldForTest(), false);
  } finally {
    if (root) { root.close(); assert.equal(root.heldForTest(), false); }
    assert.equal(await owner.stop(), 'TERMINATED'); assert.equal(owner.cleanup(), true);
    rmSync(parent, { recursive: true, force: true });
  }
});

for (const kind of ['file', 'directory']) {
  test(`the actual NTFS short name of the .git ${kind} cannot be written`, async () => {
    // Use the current user's real system-profile Temp, where NTFS 8.3 controls
    // can be exercised independently of a runner's secondary-drive TEMP alias.
    assert.equal(typeof process.env.LOCALAPPDATA, 'string');
    const parent = mkdtempSync(join(realpathSync.native(join(process.env.LOCALAPPDATA, 'Temp')), 'sa-short-git-'));
    const checkout = join(parent, 'checkout'); mkdirSync(checkout);
    const metadata = join(checkout, '.git');
    if (kind === 'directory') mkdirSync(metadata);
    const target = kind === 'directory' ? join(metadata, 'config') : metadata;
    writeFileSync(target, 'immutable metadata\n');
    const owner = testAddon.startBrokerConfined(bridge, join(parent, 'runtime'), 'attempt-short-' + kind);
    let root;
    try {
      const frame = Buffer.from('{"jsonrpc":"2.0","id":1,"method":"tools/list"}\n');
      const incoming = owner.brokerRead(); await owner.write(frame); assert.deepEqual(await incoming, frame);
      root = testAddon.pinEffectRoot(owner, 'attempt-short-' + kind, checkout);
      const alias = root.gitShortNameForTest();
      assert.notEqual(alias.toLowerCase(), '.git', 'A genuine alternate short name is required, not a lexical duplicate');
      const before = readFileSync(target);
      assert.throws(() => root.write(kind === 'directory' ? alias + '/config' : alias, Buffer.from('unauthorized')), /PROTECTED_EFFECT_DENIED/);
      assert.deepEqual(readFileSync(target), before);
    } finally {
      if (root) assert.equal(root.close(), true);
      assert.equal(await owner.stop(), 'TERMINATED'); assert.equal(owner.cleanup(), true);
      rmSync(parent, { recursive: true, force: true });
    }
  });
}

test('a peer failure completed before JS delivery cannot be hidden by active close', async () => {
  const parent = mkdtempSync(join(tmpdir(), 'sa-peer-close-race-'));
  const owner = testAddon.startBrokerConfined(bridge, join(parent, 'runtime'), 'attempt-peer-close');
  let write, readResult;
  try {
    const frame = Buffer.from('{"jsonrpc":"2.0","id":1,"method":"tools/list"}\n');
    const first = owner.brokerRead(); await owner.write(frame); assert.deepEqual(await first, frame);
    readResult = owner.brokerRead().then(() => false, () => true);
    // Do not yield after queueing: native worker completion precedes JS delivery.
    write = owner.write(Buffer.from([0, 10])); void write.catch(() => undefined);
    assert.deepEqual(owner.brokerTestWaitExit(), { exited: true, readCompleted: true, failed: true });
    const closing = owner.brokerClose();
    assert.equal(await closing, false, 'Physical handle closure cannot erase a known peer failure');
    await write; assert.equal(await readResult, true);
  } finally {
    if (write) await write.catch(() => undefined);
    if (readResult) await readResult;
    assert.equal(await owner.stop(), 'TERMINATED'); assert.equal(owner.cleanup(), true);
    rmSync(parent, { recursive: true, force: true });
  }
});

test('a completed read discarded by owned close remains a known cancellation without hiding peer failure', async () => {
  const parent = mkdtempSync(join(tmpdir(), 'sa-completed-read-close-'));
  const owner = testAddon.startBrokerConfined(bridge, join(parent, 'runtime'), 'attempt-read-close');
  let read, write;
  try {
    const frame = Buffer.from('{"jsonrpc":"2.0","id":1,"method":"ping"}\n');
    const first = owner.brokerRead(); await owner.write(frame); assert.deepEqual(await first, frame);
    read = owner.brokerRead().then(() => 'DELIVERED', error => error.code ?? 'UNKNOWN');
    write = owner.write(frame); void write.catch(() => undefined);
    assert.equal(owner.brokerTestWaitRead(), true);
    const closing = owner.brokerClose();
    assert.equal(await read, 'BROKER_CLOSED');
    assert.equal(await closing, true);
    await write;
  } finally {
    if (read) await read;
    if (write) await write.catch(() => undefined);
    assert.equal(await owner.stop(), 'TERMINATED'); assert.equal(owner.cleanup(), true);
    rmSync(parent, { recursive: true, force: true });
  }
});

test('native relative writes reject escape, metadata, devices, hardlinks, junctions and forged capsules', async () => {
  const parent = mkdtempSync(join(tmpdir(), 'sa-effect-denials-'));
  const checkout = join(parent, 'checkout'), outside = join(parent, 'outside');
  mkdirSync(checkout); mkdirSync(outside); mkdirSync(join(checkout, '.git'));
  writeFileSync(join(outside, 'original.txt'), 'outside unchanged');
  writeFileSync(join(checkout, '.git', 'config'), 'metadata unchanged');
  linkSync(join(outside, 'original.txt'), join(checkout, 'hardlink.txt'));
  symlinkSync(outside, join(checkout, 'junction'), 'junction');
  const owner = addon.startBrokerConfined(bridge, join(parent, 'runtime'), 'attempt-effect-denials');
  let root;
  try {
    const frame = Buffer.from('{"jsonrpc":"2.0","id":1,"method":"tools/list"}\n');
    const incoming = owner.brokerRead(); await owner.write(frame); assert.deepEqual(await incoming, frame);
    assert.throws(() => addon.pinEffectRoot({}, 'attempt-effect-denials', checkout));
    assert.throws(() => addon.pinEffectRoot(owner, 'attempt-other', checkout));
    root = addon.pinEffectRoot(owner, 'attempt-effect-denials', checkout);
    assert.throws(() => addon.pinEffectRoot(owner, 'attempt-effect-denials', outside));
    assert.equal(root.check.call({}), false); assert.equal(root.close.call({}), false);
    assert.throws(() => root.write.call({}, 'result.txt', Buffer.from('no')));
    assert.throws(() => renameSync(checkout, join(parent, 'replacement')));
    for (const path of ['../escape.txt', '/absolute.txt', 'C:/absolute.txt', 'sub\\file', 'file:ads', '.git/config',
      '.GIT/config', 'sub/../escape.txt', 'a//b', 'CON', 'COM1.txt', 'LPT9', 'NUL.txt', 'trailing.', 'trailing ',
      'hardlink.txt', 'junction/original.txt', 'CONIN$', 'CONOUT$', 'CLOCK$']) {
      assert.throws(() => root.write(path, Buffer.from('unauthorized')), /PROTECTED_EFFECT_DENIED/, path);
    }
    assert.equal(readFileSync(join(outside, 'original.txt'), 'utf8'), 'outside unchanged');
    assert.equal(readFileSync(join(checkout, '.git', 'config'), 'utf8'), 'metadata unchanged');
    assert.equal(existsSync(join(parent, 'escape.txt')), false);
    assert.equal(root.check(), true);
  } finally {
    if (root) assert.equal(root.close(), true);
    assert.equal(await owner.stop(), 'TERMINATED'); assert.equal(owner.cleanup(), true);
    // Explicit extended syntax also removes an NT regular file with a reserved
    // Win32 name if a deliberately failing guard regression created one here.
    assert.equal(resolve(parent).startsWith(resolve(tmpdir()) + require('node:path').sep + 'sa-effect-denials-'), true);
    rmSync('\\\\?\\' + parent, { recursive: true, force: true });
  }
});

for (const [name, input, phase] of [
  ['blank', Buffer.from('\n'), 0x10000],
  ['NUL', Buffer.from([123, 0, 10]), 0x10000],
  ['invalid UTF-8', Buffer.from([0xc0, 0xaf, 10]), 0x10000],
  ['oversized', Buffer.alloc(1048577, 65), 0x10000],
]) {
  test(`bridge rejects ${name} before opening an endpoint`, () => {
    const result = spawnSync(bridge, ['\\\\.\\pipe\\LOCAL\\SuperAssistant.Broker.' + '0'.repeat(32)],
      { input, timeout: 5000, maxBuffer: 4096, windowsHide: true });
    assert.ifError(result.error);
    assert.equal(result.status & 0xffff0000, phase);
    assert.equal(result.stdout.length, 0);
  });
}
