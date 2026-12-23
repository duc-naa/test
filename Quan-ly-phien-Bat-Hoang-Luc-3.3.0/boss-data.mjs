import { decodeKhuMask } from './boss-model.mjs';

const states = { Alive: 'Live', Down: 'Defeated', Coming: 'Coming', Untold: 'Unknown' };
function unixMillis(value) {
  if (value === null || value === undefined) return null;
  const seconds = Number(value);
  return Number.isSafeInteger(seconds) && seconds > 0 && Number.isSafeInteger(seconds * 1000) ? seconds * 1000 : null;
}

// All values come from the read-only native command. Never infer a future khu
// from a map's current shard, population or static wiki schedule.
export function bossPayload(data) {
  if (!data || !Array.isArray(data.rows)) throw Error('Dữ liệu lịch boss không hợp lệ.');
  const eventBossRows = [];
  for (const row of data.rows) {
    const unrevealed = row.unrevealed === true && row.defId === null && typeof row.eventKey === 'string' && row.eventKey.length > 0;
    if ((!Number.isInteger(row.mapId) && !(unrevealed && row.mapId === null)) || (!Number.isInteger(row.defId) && !unrevealed) || !Object.hasOwn(states, row.state)) {
      throw Error('Định danh hoặc trạng thái boss không hợp lệ.');
    }
    const rawState = states[row.state];
    const zones = decodeKhuMask(row.khuMask, { state: rawState, hasLiveOrKing: row.hasLiveOrKing });
    const khus = zones.valid ? zones.khus : [null];
    for (const khu of khus) {
      const alive = rawState === 'Live';
      const local = alive && khu !== null && row.local?.khu === khu && row.local.monsterId === row.monsterId ? row.local : null;
      const dps = alive && khu !== null && data.dps?.mapId === row.mapId && data.dps.khu === khu
        && Number.isInteger(row.monsterId) && row.monsterId > 0
        && data.dps.MonsterId === row.monsterId && data.dps.Type === row.defId ? data.dps : null;
      const suppression = local?.suppression || row.suppression;
      eventBossRows.push({
        defId: unrevealed ? `unrevealed:${row.eventKey}` : row.defId, name: row.name || (unrevealed ? 'Boss chưa công bố' : ''), mapId: row.mapId,
        spawnId: row.eventKey || `${row.defId}:${row.mapId}:${row.start || row.next || ''}`,
        monsterId: row.monsterId, rawState, hasLiveOrKing: Boolean(row.hasLiveOrKing),
        khus: khu === null ? [] : [khu], khuMask: zones.mask,
        startAt: unixMillis(row.start), endAt: unixMillis(row.end), nextAt: unixMillis(row.next),
        defRank: row.defRank, defRankName: row.defRankName,
        instanceRank: local?.rank ?? null, instanceRankName: local?.rankName || '',
        hp: alive ? local?.hp ?? (khus.length === 1 && khu !== null ? row.hp : null) : null,
        maxHp: alive ? local?.maxHp ?? (khus.length === 1 && khu !== null ? row.maxHp : null) : null,
        suppressRankOf: suppression ? { ...suppression,
          label: suppression.label + (local ? '' : ' (theo cấp boss công bố)') } : null,
        dps, source: 'event-rows', updatedAt: data.readAt
      });
    }
  }
  return { eventBossRows, bossReadIncomplete: data.complete === false, bossSource: data.source, bossWarnings: data.warnings || [], bossBuild: data.build };
}
