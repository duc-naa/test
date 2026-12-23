import test from 'node:test';
import assert from 'node:assert/strict';
import { bossPayload } from '../boss-data.mjs';
import { BossTracker } from '../boss-sync.mjs';
import { BOSS_STATUS, DATA_STATE, computeBossStatus, resolveBossRank, evaluateRealmSuppression, filterBosses, normalizeBossRecord } from '../boss-model.mjs';

const row = (extra = {}) => ({ eventKey: 'world:970:16:100', defId: 970, name: 'Boss', mapId: 16,
  state: 'Alive', start: 1700000000, end: '1700001000', next: 1700010000,
  defRank: 15, defRankName: 'Boss realm', monsterId: 123, khuMask: '3', hasLiveOrKing: true,
  hp: 80, maxHp: 100, suppression: { verified: true, suppressed: false, eligible: true, label: 'Không bị áp chế' }, ...extra });
const data = rows => ({ rows, source: 'EventBossRows', readAt: 1700000010000, build: 'verified' });

test('native states, Unix seconds, boss IDs and per-khu instances are mapped without copying HP', () => {
  const payload = bossPayload(data([row()]));
  assert.equal(payload.eventBossRows.length, 2);
  const [a, b] = payload.eventBossRows;
  assert.equal(a.startAt, 1700000000000);
  assert.equal(a.endAt, 1700001000000);
  assert.equal(a.defId, 970);
  assert.deepEqual(a.khus, [1]);
  assert.deepEqual(b.khus, [2]);
  assert.equal(a.hp, null);
  assert.equal(b.hp, null);
});

test('Coming/Untold do not invent khu or spawn from the local clock', () => {
  const coming = bossPayload(data([row({ state: 'Coming', hasLiveOrKing: false, khuMask: '3' })])).eventBossRows[0];
  assert.deepEqual(coming.khus, []);
  assert.equal(computeBossStatus({ rawState: 'Coming', startAt: 100, now: 200 }), BOSS_STATUS.UPCOMING);
  assert.equal(bossPayload(data([row({ state: 'Untold' })])).eventBossRows[0].rawState, 'Unknown');
});

test('local instance HP/rank/suppression and exact DPS belong to one map/khu/type/monster', () => {
  const raw = data([row({ local: { khu: 2, monsterId: 123, hp: 42, maxHp: 200,
    rank: 18, rankName: 'Local realm', suppression: { verified: true, suppressed: true, eligible: false, label: 'Sát thương còn 50%' } } })]);
  raw.dps = { mapId: 16, khu: 2, MonsterId: 123, Type: 970,
    Top: [{ Name: 'A', Damage: '9007199254740993123' }], Mine: '111', Qualifies: true };
  const payload = bossPayload(raw);
  const tracker = new BossTracker({ catalogMaps: { 16: 'Map' }, now: () => raw.readAt });
  tracker.ingest({ ...payload, mapId: 16, shard: 1 });
  const [a, b] = tracker.list().sort((a, b) => a.khu - b.khu);
  assert.equal(a.hp, null);
  assert.equal(a.dps.state, DATA_STATE.UNAVAILABLE);
  assert.equal(b.hp, 42);
  assert.equal(b.rank, 18);
  assert.equal(b.rankName, 'Local realm');
  assert.equal(b.suppression.suppressed, true);
  assert.equal(b.dps.top[0].damage, '9007199254740993123');
  for (const mismatch of [{ mapId: 17 }, { khu: 3 }, { Type: 971 }, { MonsterId: 124 }]) {
    assert.ok(bossPayload({ ...raw, dps: { ...raw.dps, ...mismatch } }).eventBossRows.every(r => r.dps === null));
  }
});

test('authoritative single-khu HP is retained, masks preserve the highest bit', () => {
  const result = bossPayload(data([row({ khuMask: '-9223372036854775808' })])).eventBossRows;
  assert.deepEqual(result[0].khus, [64]);
  assert.equal(result[0].hp, 80);
});

test('duplicate local/event boss merges, failed read becomes stale, reconnect replaces and empty schedule clears', () => {
  const tracker = new BossTracker({ now: () => 1700000010000 });
  const payload = bossPayload(data([row({ khuMask: '1' })]));
  tracker.ingest({ ...payload, mapId: 16, shard: 0,
    minimap: { mapId: 16, shard: 0, points: [{ kind: 'boss', id: 123, name: 'Boss', hp: 80, maxHp: 100 }] } });
  assert.equal(tracker.list().length, 1);
  tracker.setDisconnected();
  assert.equal(tracker.list()[0].dps.state, DATA_STATE.STALE);
  assert.equal(tracker.list()[0].suppression.verified, false);
  tracker.ingest({ mapId: 16, shard: 0, liveErrors: { bosses: 'read failed' } });
  assert.equal(tracker.list()[0].status, BOSS_STATUS.UNKNOWN);
  tracker.ingest({ ...payload, mapId: 16, shard: 0 });
  assert.equal(tracker.list()[0].status, BOSS_STATUS.ACTIVE);
  tracker.ingest({ ...bossPayload({ ...data([]), complete: false }), mapId: 16, shard: 0 });
  assert.equal(tracker.list().length, 1, 'a partial read must not delete old schedule');
  assert.equal(tracker.list()[0].status, BOSS_STATUS.UNKNOWN);
  tracker.ingest({ ...bossPayload(data([])), mapId: 16, shard: 0 });
  assert.equal(tracker.list().length, 0);
});

test('rank labels and unknown realm rules cannot assert false eligibility', () => {
  assert.equal(resolveBossRank({ instanceRank: 15, defRank: 7, defRankName: 'Wrong realm' }).rankName, 'Bậc 15');
  assert.equal(evaluateRealmSuppression({ suppressRankOf: {} }).verified, false);
  assert.deepEqual(filterBosses([normalizeBossRecord({name:'Unknown',rawState:'Live'})],{onlyJoinable:true}), []);
  assert.throws(() => bossPayload(data([row({ state: 0 })])), /trạng thái/);
});
