import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { bossPayload } from '../boss-data.mjs';
import { BossPanel } from '../boss-ui.mjs';
import { BOSS_STATUS } from '../boss-model.mjs';

// Execute the real controller/travel implementation, replacing only external
// game/tab dependencies. No Chrome connection, fees or game actions occur.
const source = readFileSync(new URL('../game-control.mjs', import.meta.url), 'utf8')
  .replace(/^import .*;\r?\n/gm, '')
  .replace('export function controlGame', 'function controlGame');
const createController = new Function('nativeGame', 'requestShardState', 'catalog', 'bossPayload', `${source}\nreturn perform;`);

function fixture({ mapName = 'Origin', shard = 0, cost = 5, gold = '100', full = false, rejected = false } = {}) {
  const calls = [];
  const state = { mapName, shard, gold, name: 'Player', changingMap: false };
  const perform = createController(async (_send, command, query) => {
    calls.push({ command, query });
    if (command === 'snapshot') return { ...state };
    if (command === 'travelInfo') return { cost };
    if (command === 'peekShards') return { sent: true };
    if (command === 'travel' || command === 'changeShard') {
      if (!rejected) Object.assign(state, { mapName: 'Destination', shard: query.shard });
      return { sent: !rejected };
    }
    throw Error(`Unexpected game command: ${command}`);
  }, async (_tab, _send, _map, request) => {
    await request();
    return { at: Date.now(), total: 2, priority: 0, softCap: 10, hardCap: 20,
      rows: [0, 1].map(shard => ({ shard, players: full ? 20 : 1, flags: 4, mates: 0 })) };
  }, { mapIds: { 1: 'Origin', 2: 'Destination' } });
  return { calls, execute: query => perform(7, () => {}, 'bossNavigate', query) };
}

test('boss travel reaches map/khu, uses game fee and ignores legacy attack/target fields', async () => {
  const f = fixture();
  const result = await f.execute({ mapId: 2, zone: 2, monsterId: 999, enableAttack: true });
  assert.equal(result.hud.map, 'Destination');
  assert.equal(result.hud.zone, 'Khu 2');
  assert.match(result.feedback, /Đã xác nhận đến/);
  assert.match(result.feedback, /5 linh thạch/);
  assert.deepEqual(f.calls.find(c => c.command === 'travel').query, { mapId: 2, shard: 1 });
  assert.ok(!f.calls.some(c => ['minimap', 'mapMove', 'mapInteract', 'mapStop', 'setAttack'].includes(c.command)));
});

test('same map only changes khu and does not charge cross-map fee', async () => {
  const f = fixture({ mapName: 'Destination' });
  const result = await f.execute({ map: 'Destination', zone: 2 });
  assert.equal(result.hud.zone, 'Khu 2');
  assert.ok(f.calls.some(c => c.command === 'changeShard'));
  assert.ok(!f.calls.some(c => ['travel', 'travelInfo'].includes(c.command)));
});

test('already at target does not send movement or attack commands', async () => {
  const f = fixture({ mapName: 'Destination', shard: 1 });
  const result = await f.execute({ map: 'Destination', zone: 2 });
  assert.match(result.feedback, /đang ở đích/);
  assert.ok(f.calls.every(c => ['snapshot', 'peekShards'].includes(c.command)));
});

test('unknown map/khu, full khu and insufficient funds reject before sending travel', async () => {
  for (const [options, query, error] of [
    [{}, { mapId: 999, zone: 2 }, /bản đồ/],
    [{}, { mapId: 2 }, /khu/],
    [{ full: true }, { mapId: 2, zone: 2 }, /đầy/],
    [{ gold: '0' }, { mapId: 2, zone: 2 }, /Không đủ/]
  ]) {
    const f = fixture(options);
    await assert.rejects(f.execute(query), error);
    assert.ok(!f.calls.some(c => ['travel', 'changeShard'].includes(c.command)));
  }
});

test('game rejection never returns arrival success', async () => {
  const f = fixture({ rejected: true });
  await assert.rejects(f.execute({ mapId: 2, zone: 2 }), /chưa chấp nhận/);
});

test('boss panel dispatches only selected map/khu for current account', () => {
  const account = {};
  const calls = [];
  const panel = new BossPanel(() => ({ value: '2' }), () => account, (...args) => calls.push(args));
  const tracker = panel.ensureTracker(account);
  tracker.context.connected = true;
  const boss = { mapId: 2, mapName: 'Destination', khus: [1, 2], khuAnnounced: true, status: BOSS_STATUS.ACTIVE };
  panel.navigateToBoss(account, boss);
  assert.deepEqual(calls, [['bossNavigate', { mapId: 2, map: 'Destination', zone: 2 }]]);
  panel.navigateToBoss({}, boss);
  assert.equal(calls.length, 1, 'background account cannot dispatch through active account');
  panel.render = () => {};
  tracker.context.connected = false;
  panel.navigateToBoss(account, boss);
  tracker.context.connected = true;
  panel.navigateToBoss(account, { ...boss, status: BOSS_STATUS.UNKNOWN });
  panel.navigateToBoss(account, { ...boss, khus: [1] });
  account.busy = true;
  panel.navigateToBoss(account, boss);
  assert.equal(calls.length, 1);
});

test('realtime ingestion cannot issue any game command, including legacy auto state', () => {
  const account = {};
  const panel = new BossPanel(() => null, () => account, () => assert.fail('Realtime must not issue game commands'));
  panel.ensureTracker(account);
  Object.assign(account, { bossAuto: true, bossTargetKey: 'old-target' });
  panel.ingest(account, { mapId: 2, shard: 1, minimap: { mapId: 2, shard: 1,
    points: [{ kind: 'boss', id: 10, name: 'Boss', hp: 10, maxHp: 10, x: 4, y: 5 }] } });
  assert.equal(account.bossTracker.list().length, 1);
});


test('realtime batch reads bosses even with minimap hidden and forwards schedule/error contracts', async () => {
  const perform = createController(async (_send, command, query) => {
    assert.equal(command, 'readBatch');
    assert.ok(query.requests.some(r => r.command === 'bosses'));
    assert.ok(!query.requests.some(r => r.command === 'minimap'));
    return { snapshot: { value: { mapId: 16, mapName: 'Map', shard: 0, gold: 20 } },
      bosses: { value: { rows: [], source: 'EventBossRows', readAt: Date.now(), warnings: [] } } };
  }, null, { mapIds: {} }, bossPayload);
  const result = await perform(7, () => {}, 'realtime', { includeMap: false });
  assert.deepEqual(result.eventBossRows, []);
  assert.equal(result.bossSource, 'EventBossRows');
  assert.deepEqual(result.liveErrors, {});
});
