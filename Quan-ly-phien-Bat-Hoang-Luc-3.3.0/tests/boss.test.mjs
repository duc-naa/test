import test from 'node:test';
import assert from 'node:assert/strict';

import {
  BOSS_STATUS,
  DATA_STATE,
  computeHpPercent,
  decodeKhuMask,
  filterBosses,
  normalizeBossRecord,
  normalizeDpsView,
  parseInt64,
  resolveBossRank,
  sortBosses,
  summarizeBosses
} from '../boss-model.mjs';
import { BossTracker } from '../boss-sync.mjs';

const MAPS = { 16: 'Lam Tinh Hạp', 17: 'Long Uyên Phong', 45: 'Vạn Yêu Linh Sơn' };

test('1. Boss sắp xuất hiện (UPCOMING) và chưa công bố khu', () => {
  const now = 1_700_000_000_000;
  const boss = normalizeBossRecord({
    defId: 'boss-1',
    name: 'Huyết Lang Vương',
    rawState: 'Coming',
    startAt: now + 120_000,
    endAt: now + 600_000,
    mapId: 16,
    defRank: 12,
    defRankName: 'Kim Đan Sơ'
  }, { catalogMaps: MAPS, now });

  assert.equal(boss.status, BOSS_STATUS.UPCOMING);
  assert.equal(boss.khuAnnounced, false);
  assert.equal(boss.khuLabel, 'Chưa công bố khu');
  assert.equal(boss.hp, null);
  assert.equal(boss.hpPercent, null);
});

test('2. Boss đang xuất hiện (ACTIVE) với HP và phần trăm chính xác', () => {
  const now = 1_700_000_000_000;
  const boss = normalizeBossRecord({
    defId: 'boss-2',
    name: 'Cổ Long',
    rawState: 'Live',
    mapId: 17,
    khuMask: '4', // bit 2 -> Khu 3
    hp: 375_000,
    maxHp: 1_000_000,
    instanceRank: 15,
    defRank: 14,
    startAt: now - 30_000,
    endAt: now + 300_000
  }, { catalogMaps: MAPS, now });

  assert.equal(boss.status, BOSS_STATUS.ACTIVE);
  assert.equal(boss.khuAnnounced, true);
  assert.deepEqual(boss.khus, [3]);
  assert.equal(boss.khuLabel, 'Khu 3');
  assert.equal(boss.hpPercent, 37.5);
  assert.equal(boss.rank, 15);
  assert.equal(boss.rankSource, 'instance');
});

test('3. Boss đã bị tiêu diệt (DEFEATED)', () => {
  const boss = normalizeBossRecord({
    defId: 'boss-3',
    name: 'Ma Tôn',
    rawState: 'Defeated',
    mapId: 45,
    khu: 2,
    hp: 0,
    maxHp: 500_000
  }, { catalogMaps: MAPS });

  assert.equal(boss.status, BOSS_STATUS.DEFEATED);
  assert.equal(boss.hpPercent, 0);
});

test('4. Không dùng BossZonesMsg hay MainKhu làm khu bản đồ', () => {
  const fromZonesMsg = decodeKhuMask('3', { source: 'BossZonesMsg', state: 'Live', hasLiveOrKing: true });
  assert.equal(fromZonesMsg.valid, false);
  assert.equal(fromZonesMsg.label, 'Chưa công bố khu');

  const fromMainKhu = decodeKhuMask('1', { source: 'MainKhu', state: 'Live', hasLiveOrKing: true });
  assert.equal(fromMainKhu.valid, false);
  assert.equal(fromMainKhu.label, 'Chưa công bố khu');

  const comingNoLive = decodeKhuMask('5', { state: 'Coming', hasLiveOrKing: false });
  assert.equal(comingNoLive.valid, false);
  assert.equal(comingNoLive.label, 'Chưa công bố khu');
});

test('5. Boss có nhiều khu & dữ liệu 64-bit mask (bit cao 60, 63)', () => {
  const mask = (1n << 0n) | (1n << 4n) | (1n << 59n) | (1n << 63n);
  const decoded = decodeKhuMask(mask.toString(), { state: 'Live', hasLiveOrKing: true });
  assert.equal(decoded.valid, true);
  assert.deepEqual(decoded.khus, [1, 5, 60, 64]);
  assert.equal(decoded.mask, mask.toString());

  // Unsafe JS number (> MAX_SAFE_INTEGER) must not silently truncate
  const unsafe = decodeKhuMask(9007199254740993, { state: 'Live', hasLiveOrKing: true });
  assert.equal(unsafe.valid, false);
  assert.equal(unsafe.label, 'Chưa công bố khu');
});

test('6 & 7. Nhiều boss cùng xuất hiện và nhiều instance boss cùng tên không bị gộp', () => {
  const tracker = new BossTracker({ catalogMaps: MAPS, now: () => 1_000_000 });
  tracker.ingest({
    mapId: 16,
    shard: 0, // Khu 1
    minimap: {
      mapId: 16,
      shard: 0,
      points: [
        { kind: 'boss', id: 101, name: 'Yêu Vương', x: 100, y: 200, hp: 900, maxHp: 1000, rank: 10 },
        { kind: 'boss', id: 102, name: 'Yêu Vương', x: 300, y: 400, hp: 400, maxHp: 1000, rank: 10 }
      ]
    }
  });

  const list = tracker.list();
  assert.equal(list.length, 2);
  assert.notEqual(list[0].key, list[1].key);
  assert.equal(list.find(b => b.monsterId === 101).hp, 900);
  assert.equal(list.find(b => b.monsterId === 102).hp, 400);
});

test('8, 9 & 10. Boss chuyển trạng thái, thay đổi HP, và biến mất khỏi client', () => {
  let clock = 1_000_000;
  const tracker = new BossTracker({ catalogMaps: MAPS, now: () => clock });

  // UPCOMING
  tracker.ingest({
    eventBossRows: [{ defId: 'b1', name: 'Thiên Ma', rawState: 'Coming', startAt: clock + 10_000, mapId: 17 }]
  });
  const upcoming = tracker.list()[0];
  assert.equal(upcoming.status, BOSS_STATUS.UPCOMING);
  tracker.toggleWatch(upcoming.key);

  // Chuyển sang ACTIVE
  clock += 15_000;
  tracker.ingest({
    eventBossRows: [{ defId: 'b1', name: 'Thiên Ma', rawState: 'Live', startAt: clock - 5_000, endAt: clock + 50_000, mapId: 17, khuMask: '2', hp: 800, maxHp: 1000 }]
  });
  let active = tracker.list().find(b => b.defId === 'b1');
  assert.equal(active.status, BOSS_STATUS.ACTIVE);
  assert.equal(active.hp, 800);
  assert.ok(tracker.alerts.some(a => a.type === 'spawn'));

  // Thay đổi HP -> DEFEATED
  clock += 5_000;
  tracker.ingest({
    eventBossRows: [{ defId: 'b1', name: 'Thiên Ma', rawState: 'Defeated', startAt: clock - 10_000, endAt: clock + 45_000, mapId: 17, khuMask: '2', hp: 0, maxHp: 1000 }]
  });
  assert.equal(tracker.get(active.key).status, BOSS_STATUS.DEFEATED);
  assert.ok(tracker.alerts.some(a => a.type === 'defeated'));

  // Biến mất khỏi EventBossRows
  tracker.ingest({ eventBossRows: [] });
  assert.equal(tracker.list().length, 0);
});

test('11 & 12. Chuyển map và chuyển khu làm mất hiệu lực dữ liệu cũ của khu/map trước', () => {
  const tracker = new BossTracker({ catalogMaps: MAPS, now: () => 2_000_000 });
  tracker.ingest({
    mapId: 16,
    shard: 0, // Khu 1
    minimap: {
      mapId: 16,
      shard: 0,
      points: [{ kind: 'boss', id: 55, name: 'Băng Giao', x: 50, y: 60, hp: 500, maxHp: 1000, rank: 8 }]
    }
  });
  assert.equal(tracker.list().length, 1);

  // Chuyển sang Khu 2 cùng map
  tracker.ingest({
    mapId: 16,
    shard: 1,
    minimap: { mapId: 16, shard: 1, points: [] }
  });
  assert.equal(tracker.list().length, 0);

  // Nếu có eventBossRows ở Khu 1 thì khi chuyển sang Khu 2, HP/DPS cục bộ phải về stale/null
  tracker.ingest({
    mapId: 16,
    shard: 0,
    eventBossRows: [{ defId: 'b9', name: 'Hỏa Kỳ Lân', rawState: 'Live', mapId: 16, khuMask: '1', hp: 700, maxHp: 1000 }]
  });
  tracker.ingest({ mapId: 16, shard: 1 });
  const row = tracker.list().find(b => b.defId === 'b9');
  assert.equal(row.hp, null);
  assert.equal(row.hpState, DATA_STATE.STALE);
});

test('13. Mất kết nối đánh dấu dữ liệu cũ (stale)', () => {
  const tracker = new BossTracker({ catalogMaps: MAPS, now: () => 3_000_000 });
  tracker.ingest({
    mapId: 16,
    shard: 0,
    minimap: {
      mapId: 16,
      shard: 0,
      points: [{ kind: 'boss', id: 77, name: 'Lôi Ưng', x: 10, y: 20, hp: 600, maxHp: 1000 }]
    }
  });
  tracker.setDisconnected();
  assert.equal(tracker.context.connected, false);
  assert.equal(tracker.list()[0].hpState, DATA_STATE.STALE);
});

test('14. Dữ liệu không đầy đủ: null không bị biến thành 0', () => {
  assert.equal(computeHpPercent(null, 1000), null);
  assert.equal(computeHpPercent(500, null), null);
  assert.equal(parseInt64(null), null);
  assert.equal(parseInt64(''), null);
  const rank = resolveBossRank({ instanceRank: null, defRank: null });
  assert.equal(rank.rank, null);
  assert.equal(rank.source, 'unknown');
});

test('15, 16 & 17. Bảng DPS: không có dữ liệu, có đủ 3 vị trí và Int64 lớn', () => {
  const empty = normalizeDpsView(null);
  assert.equal(empty.state, DATA_STATE.UNAVAILABLE);
  assert.deepEqual(empty.top, []);
  assert.equal(empty.mine, null);

  const full = normalizeDpsView({
    Top: [
      { Name: 'Cao Thủ 1', Damage: '9007199254740995' },
      { Name: 'Cao Thủ 2', Damage: '5000000000' },
      { Name: 'Cao Thủ 3', Damage: '1234567' },
      { Name: 'Bị cắt bỏ vì tối đa 3', Damage: '999' }
    ],
    Mine: '450000000',
    Qualifies: true,
    khu: 2
  });
  assert.equal(full.state, DATA_STATE.AVAILABLE);
  assert.equal(full.top.length, 3);
  assert.equal(full.top[0].damage, '9007199254740995');
  assert.equal(full.mine, '450000000');
  assert.equal(full.qualifies, true);
});

test('Bộ lọc, sắp xếp và thống kê tổng quan', () => {
  const bosses = [
    normalizeBossRecord({ defId: 'a', name: 'Boss A', rawState: 'Live', mapId: 16, khuMask: '1', defRank: 5, startAt: 200, suppressRankOf: false }, { catalogMaps: MAPS, now: 300 }),
    normalizeBossRecord({ defId: 'b', name: 'Boss B', rawState: 'Coming', mapId: 17, defRank: 15, startAt: 500 }, { catalogMaps: MAPS, now: 300 }),
    normalizeBossRecord({ defId: 'c', name: 'Boss C', rawState: 'Defeated', mapId: 16, khuMask: '2', defRank: 10, hp: 0, maxHp: 100 }, { catalogMaps: MAPS, now: 300 })
  ];
  const summary = summarizeBosses(bosses);
  assert.deepEqual(summary, { total: 3, active: 1, upcoming: 1, ended: 1, unknown: 0 });

  const filtered = filterBosses(bosses, { mapId: '16', onlyJoinable: true });
  assert.equal(filtered.length, 1);
  assert.equal(filtered[0].name, 'Boss A');

  const byRank = sortBosses(bosses, 'rank');
  assert.equal(byRank[0].name, 'Boss B');
});
