import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { nativeBindings } from '../native-bindings.mjs';
import { bossPayload } from '../boss-data.mjs';
import { BossTracker } from '../boss-sync.mjs';

const source = readFileSync(new URL('../native-game.mjs', import.meta.url), 'utf8');
const start = source.indexOf("    if (command === 'bosses') {");
const end = source.indexOf('    const controller =', start);
assert.ok(start > 0 && end > start);
const readBosses = new Function('env', `const {binding,invoke,call,string,value,list,entities,objectFields,u32,module,state,player,mapId,shard,session,buildId}=env; const command='bosses'; ${source.slice(start, end)}`);

function fixture() {
  const binding = structuredClone(nativeBindings.a026b4ffbf72);
  const heap = new Uint32Array(1024), bytes = new Uint8Array(heap.buffer), view = new DataView(heap.buffer);
  const fields = new Map([['Name', { offset: 8 }], ['Damage', { offset: 16 }]]);
  const objects = new Map([
    [20, { Rank: 7 }], [128, { Def: 300, Live: 200, King: 0, State: 0, MapId: 16,
      Start: 1700000000, End: 1700001000, Next: 1700010000 }],
    [200, { MapId: 16, MonsterId: 123, Hp: 80, MaxHp: 100 }],
    [300, { Type: 970, Rank: 15, Name: 'Boss' }],
    [400, { Id: 123, Hp: 42, MaxHp: 200, Rank: 18 }],
    [1000, { Top: 512, MonsterId: 123, Type: 970, Mine: '9007199254740993123', Qualifies: true }]
  ]);
  heap[512 / 4] = 800;
  heap[(512 + 12) / 4] = 1;
  heap[(800 + 32) / 4] = 960;
  view.setUint32(528, 1100, true);
  view.setBigInt64(536, 9007199254740993123n, true);
  const calls = [];
  const env = { binding, module: { HEAPU8: bytes }, u32: () => heap,
    player: 20, state: 30, session: 10, mapId: 16, shard: 1, buildId: 'a026b4ffbf72',
    string: ptr => ptr === 1100 ? 'Attacker' : String(ptr),
    value: (ptr, field) => {
      assert.ok(Object.hasOwn(objects.get(ptr) || {}, field), `${ptr}.${field}`);
      return objects.get(ptr)[field];
    },
    objectFields: (_ptr, klass) => { assert.equal(klass, 960); return fields; },
    entities: (_ptr, type) => { assert.equal(type, 'MonsterState'); return [400]; },
    list: ptr => { assert.equal(ptr, 900); return [128]; },
    call: (assembly, token, ...args) => {
      if (assembly === 'State' && token === 14014) return 600;
      assert.equal(assembly, 'Rules'); assert.equal(token, 9820); return `Realm ${args[0]}`;
    },
    invoke: (assembly, token, ...args) => {
      const name = Object.keys(binding.features.boss.methods).find(k => binding.features.boss.methods[k] === token);
      calls.push({ assembly, name, args });
      if (name === 'GameSession.EventBossRows') return 900;
      if (name === 'GameSession.get_OnlineBossDps') return 1000;
      if (name === 'EventsWindow.BossKhus') return 3n;
      if (name === 'EventBossRow.get_Key') return 'world:970:16';
      if (name === 'EventsWindow.BossName') return 'Boss chưa công bố theo game';
      if (name === 'GameSession.SuppressRankOf') { assert.deepEqual(args, [10, 400]); return 18; }
      if (name === 'Bosses.RealmBound') return 1;
      if (name === 'Bosses.OverRealm') return args[2] === 18 ? 1 : 0;
      if (name === 'Bosses.ThienDaoFactor') return args[2] === 18 ? 0.5 : 1;
      throw Error(`Unexpected method ${token}`);
    }
  };
  return { env, calls, fields, objects };
}

test('production native reader decodes value-type DPS and uses game realm methods, end to end into tracker', () => {
  const f = fixture(), raw = readBosses(f.env);
  assert.deepEqual(raw.warnings, []);
  assert.equal(raw.rows[0].local.suppression.rank, 18);
  assert.equal(raw.rows[0].local.suppression.thienDaoFactor, 0.5);
  assert.equal(raw.dps.Top[0].Damage, '9007199254740993123');
  const tracker = new BossTracker({ now: () => 1700000010000 });
  tracker.ingest({ ...bossPayload(raw), mapId: 16, shard: 1 });
  const local = tracker.list().find(b => b.khu === 2);
  assert.equal(local.hp, 42);
  assert.equal(local.dps.top[0].name, 'Attacker');
  assert.equal(local.suppression.suppressed, true);
  assert.equal(local.suppression.details.thienDaoFactor, 0.5);
  assert.ok(f.calls.every(c => !/Attack|Travel|Move|Set|Spawn|Give/.test(c.name)));
});

test('changed DPS layout reports its error without inventing DPS or losing schedule', () => {
  const f = fixture(); f.fields.set('Damage', { offset: 12 });
  const result = readBosses(f.env);
  assert.equal(result.dps, null);
  assert.equal(result.rows.length, 1);
  assert.match(result.warnings.join(' '), /BossDpsRow/);
});

test('unknown row enum is isolated; unsupported optional capability still fails explicitly', () => {
  const f = fixture(); f.objects.get(128).State = 255;
  const result = readBosses(f.env);
  assert.equal(result.complete, false);
  assert.deepEqual(result.rows, []);
  assert.match(result.warnings.join(' '), /Trạng thái boss/);
  f.env.binding.features.boss = { error: 'changed field' };
  assert.throws(() => readBosses(f.env), /changed field/);
});

test('real Untold placeholder with null Def coexists with valid bosses and never dereferences null', () => {
  const f = fixture();
  const untold = f.env.binding.features.boss.enums.bossEventStates.find(s => s.name === 'Untold').id;
  f.objects.set(160, { Def: 0, State: untold, MapId: 0,
    Start: '9223372036854775807', End: '9223372036854775807', Next: 0 });
  f.env.list = () => [128, 160];
  const raw = readBosses(f.env);
  assert.equal(raw.complete, true);
  assert.deepEqual(raw.warnings, []);
  assert.equal(raw.rows.length, 2);
  assert.equal(raw.rows[1].unrevealed, true);
  assert.equal(raw.rows[1].name, 'Boss chưa công bố theo game');
  const payload = bossPayload(raw), tracker = new BossTracker();
  tracker.ingest({ ...payload, mapId: 16, shard: 1 });
  assert.equal(tracker.list().length, 3); // Two published khus + one unrevealed row.
  const placeholder = tracker.list().find(b => b.defId.startsWith('unrevealed:'));
  assert.equal(placeholder.status, 'UNKNOWN');
  assert.equal(placeholder.mapId, null);
  assert.equal(placeholder.khuAnnounced, false);
  assert.equal(placeholder.startAt, null); // Int64.MaxValue is a sentinel, not a date.
  assert.equal(placeholder.suppression.verified, false);
});

test('one malformed row cannot discard valid schedule or DPS from the same read', () => {
  const f = fixture();
  f.objects.set(160, { Def: 0, State: 255 });
  f.env.list = () => [160, 128];
  const raw = readBosses(f.env);
  assert.equal(raw.complete, false);
  assert.equal(raw.rows.length, 1);
  assert.equal(raw.rows[0].defId, 970);
  assert.equal(raw.dps.MonsterId, 123);
  assert.match(raw.warnings.join(' '), /Dòng lịch boss 1/);
});
