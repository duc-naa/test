import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { nativeBindings } from '../native-bindings.mjs';

const source = readFileSync(new URL('../native-game.mjs', import.meta.url), 'utf8');
const start = source.indexOf("  if (command === 'setAttackMode') {");
const end = source.indexOf("  if (['minimap'", start);
assert.ok(start > 0 && end > start);
const execute = new Function('command', 'query', 'binding', 'call', 'invoke', 'bridge', 'battle', 'session', source.slice(start, end));

function fixture(binding = nativeBindings.a026b4ffbf72) {
  const picks = binding.enums.autoQuickPicks;
  const saver = picks.find(p => p.name === 'Saver');
  const selected = new Set(), calls = [];
  const settings = { available: true, accepts: true };
  const call = (assembly, key, ...args) => {
    calls.push({ assembly, key, args });
    if (key === 120) return settings.available;
    if (key === 'autoQuickLit') return selected.has(args[1]);
    assert.equal(key, 'autoQuickApply');
    assert.notEqual(args[1], saver.id, 'Saver must never use generic AutoQuick.Apply');
    if (selected.has(args[1])) selected.delete(args[1]); else selected.add(args[1]);
  };
  const invoke = (assembly, token, root) => {
    calls.push({ assembly, key: 'UI saver entry', token, root });
    assert.equal(assembly, 'UI');
    assert.equal(token, binding.features.saver.methods['UiRoot.EnterBatterySaver']);
    assert.equal(root, 99);
    if (settings.accepts) selected.add(saver.id);
  };
  const battle = () => ({ enabled: true, modes: picks.map(p => ({ id: p.id, name: p.name, selected: selected.has(p.id) })) });
  return { saver, selected, calls, settings,
    apply: mode => execute('setAttackMode', { mode }, binding, call, invoke, { root: 99 }, battle, 17) };
}

test('Saver follows verified UI entry on every build that exposes it, independent of enum IDs', () => {
  let supported = 0;
  for (const binding of Object.values(nativeBindings)) {
    const f = fixture(binding);
    if (!f.saver) continue; // Older game builds have no Saver quick-pick.
    supported++;
    const result = f.apply(f.saver.id);
    assert.equal(result.appliedMode.selected, true);
    assert.equal(result.appliedMode.name, 'Saver');
    assert.equal(result.enabled, true);
    assert.equal(f.calls.filter(c => c.key === 'UI saver entry').length, 1);
    assert.equal(f.calls.filter(c => c.key === 'autoQuickApply').length, 0);
  }
  assert.equal(supported, 3);
});

test('applying Saver again keeps it on without re-entering or affecting attack choices', () => {
  const f = fixture(); f.selected.add(1);
  f.apply(f.saver.id);
  assert.equal(f.apply(f.saver.id).appliedMode.selected, true);
  assert.ok(f.selected.has(1));
  assert.equal(f.calls.filter(c => c.key === 'UI saver entry').length, 1);
});

test('ordinary picks keep the existing generic handler and toggle behavior', () => {
  const f = fixture(), pick = nativeBindings.a026b4ffbf72.enums.autoQuickPicks.find(p => p.name === 'PhapBao');
  assert.equal(f.apply(pick.id).appliedMode.selected, true);
  assert.equal(f.apply(pick.id).appliedMode.selected, false);
  assert.ok(f.calls.every(c => c.key !== 'UI saver entry'));
});

test('game refusal produces an error rather than reporting Saver off as successful application', () => {
  const f = fixture(); f.settings.accepts = false;
  assert.throws(() => f.apply(f.saver.id), /chưa xác nhận bật chế độ tiết kiệm pin/);
});

test('unavailable and invalid selections cannot dispatch UI entry', () => {
  const f = fixture(); f.settings.available = false;
  assert.throws(() => f.apply(f.saver.id), /không dùng được/);
  for (const id of [-1, 999, NaN, '5']) assert.throws(() => f.apply(id), /không hợp lệ/);
  assert.ok(f.calls.every(c => c.key !== 'UI saver entry'));
});

test('missing optional saver binding fails safely, without falling back to a no-op', () => {
  const binding = structuredClone(nativeBindings.a026b4ffbf72); delete binding.features.saver;
  const f = fixture(binding);
  assert.throws(() => f.apply(f.saver.id), /thiếu binding giao diện game/);
  assert.ok(f.calls.every(c => c.key !== 'autoQuickApply'));
});
