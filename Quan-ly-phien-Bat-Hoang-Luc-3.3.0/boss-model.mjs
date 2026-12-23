// Boss data model, 64-bit khu mask decoding, Int64 DPS formatting, and status lifecycle.
// Strictly preserves 64-bit precision and avoids fabricating unverified runtime data.

export const BOSS_STATUS = Object.freeze({
  UPCOMING: 'UPCOMING',
  ACTIVE: 'ACTIVE',
  DEFEATED: 'DEFEATED',
  EXPIRED: 'EXPIRED',
  UNKNOWN: 'UNKNOWN'
});

export const BOSS_STATUS_LABELS = Object.freeze({
  UPCOMING: 'Sắp xuất hiện',
  ACTIVE: 'Đang xuất hiện',
  DEFEATED: 'Đã bị tiêu diệt',
  EXPIRED: 'Đã kết thúc',
  UNKNOWN: 'Chưa xác định'
});

export const DATA_STATE = Object.freeze({
  AVAILABLE: 'available',
  MISSING: 'missing',
  PENDING: 'pending',
  STALE: 'stale',
  UNAVAILABLE: 'unavailable'
});

const UNSAFE_NUMBER_MSG = 'Giá trị vượt quá giới hạn số nguyên an toàn JS; cần truyền dạng BigInt hoặc chuỗi.';

export function parseInt64(value) {
  if (value === null || value === undefined || value === '') return null;
  if (typeof value === 'bigint') return value;
  if (typeof value === 'number') {
    if (!Number.isFinite(value) || !Number.isInteger(value)) return null;
    if (!Number.isSafeInteger(value)) throw new RangeError(UNSAFE_NUMBER_MSG);
    return BigInt(value);
  }
  if (typeof value === 'string') {
    const trimmed = value.trim();
    if (!trimmed) return null;
    if (/^-?(?:0x[0-9a-f]+|\d+)$/i.test(trimmed)) return BigInt(trimmed);
  }
  return null;
}

export function parseMask64(value) {
  if (value === null || value === undefined || value === '') return null;
  if (typeof value === 'bigint') {
    return value < 0n ? BigInt.asUintN(64, value) : value & 0xffff_ffff_ffff_ffffn;
  }
  if (typeof value === 'number') {
    if (!Number.isFinite(value) || !Number.isInteger(value) || value < 0) return null;
    if (!Number.isSafeInteger(value)) throw new RangeError(UNSAFE_NUMBER_MSG);
    return BigInt(value) & 0xffff_ffff_ffff_ffffn;
  }
  if (typeof value === 'string') {
    const trimmed = value.trim();
    if (!trimmed) return null;
    if (/^(?:0x[0-9a-f]+|\d+)$/i.test(trimmed)) {
      return BigInt(trimmed) & 0xffff_ffff_ffff_ffffn;
    }
    if (/^-\d+$/.test(trimmed)) {
      return BigInt.asUintN(64, BigInt(trimmed));
    }
  }
  return null;
}

/**
 * Decodes a 64-bit khu bitmask into 1-based khu numbers.
 * Never treats BossZonesMsg or MainKhu as map khu.
 */
export function decodeKhuMask(rawMask, options = {}) {
  const { source = '', state = '', hasLiveOrKing = false } = options;
  if (source === 'BossZonesMsg' || source === 'MainKhu') {
    return { valid: false, mask: null, khus: [], label: 'Chưa công bố khu', reason: `Nguồn ${source} không phải khu bản đồ.` };
  }
  if (state === 'Coming' && !hasLiveOrKing) {
    return { valid: false, mask: null, khus: [], label: 'Chưa công bố khu', reason: 'Boss sắp xuất hiện chưa có Live/King xác nhận khu.' };
  }
  if (rawMask === null || rawMask === undefined || rawMask === '') {
    return { valid: false, mask: null, khus: [], label: 'Chưa công bố khu', reason: 'Chưa có dữ liệu khu.' };
  }

  let mask;
  try {
    mask = parseMask64(rawMask);
  } catch (error) {
    return { valid: false, mask: null, khus: [], label: 'Chưa công bố khu', reason: error.message };
  }
  if (mask === null || mask === 0n) {
    return { valid: false, mask: mask === 0n ? '0' : null, khus: [], label: 'Chưa công bố khu', reason: 'Mask khu trống.' };
  }

  const khus = [];
  for (let bit = 0n; bit < 64n; bit++) {
    if ((mask >> bit) & 1n) khus.push(Number(bit) + 1);
  }
  return {
    valid: khus.length > 0,
    mask: mask.toString(),
    khus,
    label: khus.length ? khus.map(k => `Khu ${k}`).join(', ') : 'Chưa công bố khu',
    reason: ''
  };
}

export function formatInt64(value) {
  const parsed = parseInt64(value);
  if (parsed === null) return null;
  return new Intl.NumberFormat('vi-VN').format(parsed);
}

export function normalizeDpsView(raw) {
  if (!raw || typeof raw !== 'object') {
    return {
      state: DATA_STATE.UNAVAILABLE,
      top: [],
      mine: null,
      qualifies: null,
      khu: raw?.khu ?? null
    };
  }
  const topRaw = Array.isArray(raw.Top ?? raw.top) ? (raw.Top ?? raw.top).slice(0, 3) : [];
  const top = topRaw.map((row, index) => {
    const damage = parseInt64(row?.damage ?? row?.Damage ?? row?.dps ?? row?.Dps ?? row?.value);
    return {
      rank: index + 1,
      name: typeof (row?.name ?? row?.Name) === 'string' ? (row.name ?? row.Name) : 'Không rõ',
      damage: damage !== null ? damage.toString() : null,
      damageFormatted: damage !== null ? formatInt64(damage) : null
    };
  });
  const mineParsed = parseInt64(raw.Mine ?? raw.mine);
  const qualifiesRaw = raw.Qualifies ?? raw.qualifies;
  const qualifies = typeof qualifiesRaw === 'boolean' ? qualifiesRaw : null;
  const hasAny = top.length > 0 || mineParsed !== null || qualifies !== null;
  return {
    state: hasAny ? DATA_STATE.AVAILABLE : DATA_STATE.MISSING,
    top,
    mine: mineParsed !== null ? mineParsed.toString() : null,
    mineFormatted: mineParsed !== null ? formatInt64(mineParsed) : null,
    qualifies,
    khu: Number.isInteger(raw.khu) ? raw.khu : null
  };
}

export function resolveBossRank({ instanceRank = null, defRank = null, instanceRankName = '', defRankName = '' } = {}) {
  const hasInstanceRank = Number.isInteger(instanceRank) && instanceRank >= 0;
  const hasDefRank = Number.isInteger(defRank) && defRank >= 0;
  if (hasInstanceRank) {
    return {
      rank: instanceRank,
      rankName: instanceRankName || (instanceRank === defRank ? defRankName : '') || `Bậc ${instanceRank}`,
      source: 'instance'
    };
  }
  if (hasDefRank) {
    return {
      rank: defRank,
      rankName: defRankName || `Bậc ${defRank}`,
      source: 'definition'
    };
  }
  return {
    rank: null,
    rankName: instanceRankName || defRankName || 'Chưa rõ',
    source: 'unknown'
  };
}

export function evaluateRealmSuppression({
  playerRank = null,
  bossRank = null,
  suppressRankOf = null,
  realmBound = null,
  overRealm = null,
  thienDaoFactor = null
} = {}) {
  if (typeof suppressRankOf === 'boolean') {
    return {
      verified: true,
      suppressed: suppressRankOf,
      eligible: !suppressRankOf,
      label: suppressRankOf ? 'Bị áp chế cảnh giới' : 'Không bị áp chế',
      details: { realmBound: suppressRankOf?.realmBound ?? realmBound, overRealm: suppressRankOf?.overRealm ?? overRealm, thienDaoFactor: suppressRankOf?.thienDaoFactor ?? thienDaoFactor, basis: suppressRankOf?.basis }
    };
  }
  if (suppressRankOf && typeof suppressRankOf === 'object' && suppressRankOf.verified !== false && typeof suppressRankOf.suppressed === 'boolean') {
    const suppressed = Boolean(suppressRankOf.suppressed);
    return {
      verified: true,
      suppressed,
      eligible: typeof suppressRankOf.eligible === 'boolean' ? suppressRankOf.eligible : !suppressed,
      label: suppressRankOf.label || (suppressed ? 'Bị áp chế cảnh giới' : 'Không bị áp chế'),
      details: { realmBound: suppressRankOf?.realmBound ?? realmBound, overRealm: suppressRankOf?.overRealm ?? overRealm, thienDaoFactor: suppressRankOf?.thienDaoFactor ?? thienDaoFactor, basis: suppressRankOf?.basis }
    };
  }
  return {
    verified: false,
    suppressed: null,
    eligible: null,
    label: 'Chưa có dữ liệu quy tắc áp chế cho boss này',
    details: {
      playerRank: Number.isInteger(playerRank) ? playerRank : null,
      bossRank: Number.isInteger(bossRank) ? bossRank : null,
      realmBound: realmBound ?? null,
      overRealm: overRealm ?? null,
      thienDaoFactor: thienDaoFactor ?? null
    }
  };
}

export function computeBossStatus({
  rawState = null,
  hp = null,
  maxHp = null,
  startAt = null,
  endAt = null,
  nextAt = null,
  now = Date.now(),
  presentOnMap = false,
  disappeared = false
} = {}) {
  const normalizedState = typeof rawState === 'string' ? rawState.trim().toLowerCase() : '';
  if (normalizedState === 'defeated' || normalizedState === 'dead' || normalizedState === 'killed') {
    return BOSS_STATUS.DEFEATED;
  }
  if (typeof hp === 'number' && hp === 0 && typeof maxHp === 'number' && maxHp > 0) {
    return BOSS_STATUS.DEFEATED;
  }
  if (normalizedState === 'expired' || normalizedState === 'ended') {
    return BOSS_STATUS.EXPIRED;
  }
  if (normalizedState === 'live' || normalizedState === 'active' || normalizedState === 'king' || presentOnMap) {
    if (typeof endAt === 'number' && Number.isFinite(endAt) && now >= endAt && !presentOnMap) {
      return BOSS_STATUS.EXPIRED;
    }
    return BOSS_STATUS.ACTIVE;
  }
  if (normalizedState === 'coming' || normalizedState === 'upcoming') {
    if (typeof startAt === 'number' && Number.isFinite(startAt) && now >= startAt) {
      return typeof endAt === 'number' && now >= endAt ? BOSS_STATUS.EXPIRED : BOSS_STATUS.UPCOMING;
    }
    return BOSS_STATUS.UPCOMING;
  }
  if (disappeared) {
    if (typeof endAt === 'number' && Number.isFinite(endAt) && now >= endAt) return BOSS_STATUS.EXPIRED;
    return BOSS_STATUS.UNKNOWN;
  }
  if (typeof startAt === 'number' && Number.isFinite(startAt) && now < startAt) {
    return BOSS_STATUS.UPCOMING;
  }
  if (typeof nextAt === 'number' && Number.isFinite(nextAt) && now < nextAt) {
    return BOSS_STATUS.UPCOMING;
  }
  if (typeof endAt === 'number' && Number.isFinite(endAt)) {
    if (now >= endAt) return BOSS_STATUS.EXPIRED;
    if (typeof startAt === 'number' && now >= startAt) return BOSS_STATUS.ACTIVE;
  }
  return BOSS_STATUS.UNKNOWN;
}

export function bossInstanceKey({ defId = '', mapId = null, khu = null, spawnId = null, monsterId = null } = {}) {
  const part = value => (value === null || value === undefined || value === '' ? '?' : String(value));
  return [part(defId), part(mapId), part(khu), part(spawnId), part(monsterId)].join(':');
}

export function computeHpPercent(hp, maxHp) {
  if (typeof hp !== 'number' || typeof maxHp !== 'number' || !Number.isFinite(hp) || !Number.isFinite(maxHp) || maxHp <= 0) {
    return null;
  }
  const clamped = Math.max(0, Math.min(maxHp, hp));
  return Math.round((clamped / maxHp) * 1000) / 10;
}

export function formatCountdown(targetAt, now = Date.now()) {
  if (typeof targetAt !== 'number' || !Number.isFinite(targetAt)) return null;
  const diffSec = Math.max(0, Math.floor((targetAt - now) / 1000));
  const hours = Math.floor(diffSec / 3600);
  const mins = Math.floor((diffSec % 3600) / 60);
  const secs = diffSec % 60;
  if (hours > 0) return `${hours}g ${String(mins).padStart(2, '0')}p ${String(secs).padStart(2, '0')}s`;
  if (mins > 0) return `${mins}p ${String(secs).padStart(2, '0')}s`;
  return `${secs}s`;
}

export function normalizeBossRecord(input, { catalogMaps = {}, now = Date.now() } = {}) {
  const defId = input.defId ?? input.Def?.id ?? input.Def?.Id ?? input.id ?? input.name ?? '';
  const mapId = Number.isInteger(input.mapId) ? input.mapId : (Number.isInteger(input.MapId) ? input.MapId : null);
  const mapName = input.mapName || (mapId !== null ? catalogMaps[mapId] || `Bản đồ #${mapId}` : 'Chưa rõ bản đồ');
  const monsterId = Number.isInteger(input.monsterId) ? input.monsterId : (Number.isInteger(input.MonsterId) ? input.MonsterId : null);
  const spawnId = input.spawnId ?? input.instanceId ?? null;

  const rawState = input.rawState ?? input.State ?? input.state ?? null;
  const hasLiveOrKing = Boolean(input.hasLiveOrKing || ['live', 'active', 'king'].includes(String(rawState || '').toLowerCase()) || input.presentOnMap);

  let khuInfo;
  if (Array.isArray(input.khus) && input.khus.every(k => Number.isInteger(k) && k > 0)) {
    const unique = [...new Set(input.khus)].sort((a, b) => a - b);
    khuInfo = {
      valid: unique.length > 0,
      mask: input.khuMask ? String(input.khuMask) : null,
      khus: unique,
      label: unique.length ? unique.map(k => `Khu ${k}`).join(', ') : 'Chưa công bố khu',
      reason: unique.length ? '' : 'Chưa có dữ liệu khu.'
    };
  } else if (Number.isInteger(input.khu) && input.khu > 0) {
    khuInfo = {
      valid: true,
      mask: null,
      khus: [input.khu],
      label: `Khu ${input.khu}`,
      reason: ''
    };
  } else {
    khuInfo = decodeKhuMask(input.khuMask ?? input.Khus, {
      source: input.khuSource || '',
      state: String(rawState || ''),
      hasLiveOrKing
    });
  }

  const primaryKhu = khuInfo.khus.length === 1 ? khuInfo.khus[0] : (khuInfo.khus.length > 1 ? khuInfo.khus.join(',') : null);
  const hp = typeof input.hp === 'number' && Number.isFinite(input.hp) ? input.hp : null;
  const maxHp = typeof input.maxHp === 'number' && Number.isFinite(input.maxHp) ? input.maxHp : null;
  const hpPercent = computeHpPercent(hp, maxHp);

  const startAt = typeof input.startAt === 'number' && Number.isFinite(input.startAt) ? input.startAt : null;
  const endAt = typeof input.endAt === 'number' && Number.isFinite(input.endAt) ? input.endAt : null;
  const nextAt = typeof input.nextAt === 'number' && Number.isFinite(input.nextAt) ? input.nextAt : null;

  const status = computeBossStatus({
    rawState,
    hp,
    maxHp,
    startAt,
    endAt,
    nextAt,
    now,
    presentOnMap: Boolean(input.presentOnMap),
    disappeared: Boolean(input.disappeared)
  });

  const rankInfo = resolveBossRank({
    instanceRank: input.instanceRank ?? null,
    defRank: input.defRank ?? null,
    instanceRankName: input.instanceRankName || '',
    defRankName: input.defRankName || ''
  });

  const dps = normalizeDpsView(input.dps);
  const suppression = evaluateRealmSuppression({
    playerRank: input.playerRank ?? null,
    bossRank: rankInfo.rank,
    suppressRankOf: input.suppressRankOf ?? null,
    realmBound: input.realmBound ?? null,
    overRealm: input.overRealm ?? null,
    thienDaoFactor: input.thienDaoFactor ?? null
  });

  const key = input.key || bossInstanceKey({ defId, mapId, khu: primaryKhu, spawnId, monsterId });
  const hpState = hp !== null && maxHp !== null
    ? (input.hpStale ? DATA_STATE.STALE : DATA_STATE.AVAILABLE)
    : (status === BOSS_STATUS.ACTIVE ? DATA_STATE.PENDING : DATA_STATE.UNAVAILABLE);

  return {
    key,
    defId: String(defId || input.name || 'unknown'),
    name: input.name || `Boss #${defId || '?'}`,
    rank: rankInfo.rank,
    rankName: rankInfo.rankName,
    rankSource: rankInfo.source,
    mapId,
    mapName,
    monsterId,
    spawnId,
    x: typeof input.x === 'number' && Number.isFinite(input.x) ? input.x : null,
    y: typeof input.y === 'number' && Number.isFinite(input.y) ? input.y : null,
    khu: khuInfo.khus.length === 1 ? khuInfo.khus[0] : null,
    khus: khuInfo.khus,
    khuMask: khuInfo.mask,
    khuLabel: khuInfo.label,
    khuAnnounced: khuInfo.valid,
    khuReason: khuInfo.reason,
    status,
    statusLabel: status === BOSS_STATUS.UPCOMING && startAt !== null && now >= startAt ? 'Đến giờ · chờ game xác nhận' : BOSS_STATUS_LABELS[status] || BOSS_STATUS_LABELS.UNKNOWN,
    rawState,
    startAt,
    endAt,
    nextAt,
    hp,
    maxHp,
    hpPercent,
    hpState,
    dps,
    suppression,
    source: input.source || 'runtime',
    updatedAt: typeof input.updatedAt === 'number' ? input.updatedAt : now
  };
}

export function filterBosses(bosses, filters = {}) {
  const query = (filters.search || '').trim().toLowerCase();
  const mapId = filters.mapId !== undefined && filters.mapId !== '' && filters.mapId !== 'all' ? Number(filters.mapId) : null;
  const rank = filters.rank !== undefined && filters.rank !== '' && filters.rank !== 'all' ? Number(filters.rank) : null;
  const status = filters.status && filters.status !== 'all' ? filters.status : null;
  const onlyJoinable = Boolean(filters.onlyJoinable);

  return bosses.filter(boss => {
    if (query && !boss.name.toLowerCase().includes(query) && !boss.mapName.toLowerCase().includes(query)) return false;
    if (mapId !== null && boss.mapId !== mapId) return false;
    if (rank !== null && boss.rank !== rank) return false;
    if (status && boss.status !== status) return false;
    if (onlyJoinable) {
      if (boss.status === BOSS_STATUS.DEFEATED || boss.status === BOSS_STATUS.EXPIRED) return false;
      if (!boss.suppression.verified || !boss.suppression.eligible) return false;
    }
    return true;
  });
}

export function sortBosses(bosses, sortBy = 'time') {
  const copy = [...bosses];
  if (sortBy === 'rank') {
    copy.sort((a, b) => (b.rank ?? -1) - (a.rank ?? -1) || a.name.localeCompare(b.name, 'vi'));
    return copy;
  }
  const order = { ACTIVE: 0, UPCOMING: 1, UNKNOWN: 2, DEFEATED: 3, EXPIRED: 4 };
  copy.sort((a, b) => {
    const statusDiff = (order[a.status] ?? 9) - (order[b.status] ?? 9);
    if (statusDiff !== 0) return statusDiff;
    const ta = a.status === BOSS_STATUS.UPCOMING ? (a.startAt ?? a.nextAt ?? Infinity) : (a.endAt ?? a.startAt ?? Infinity);
    const tb = b.status === BOSS_STATUS.UPCOMING ? (b.startAt ?? b.nextAt ?? Infinity) : (b.endAt ?? b.startAt ?? Infinity);
    if (ta !== tb) return ta - tb;
    return (b.rank ?? -1) - (a.rank ?? -1);
  });
  return copy;
}

export function summarizeBosses(bosses) {
  let active = 0, upcoming = 0, ended = 0, unknown = 0;
  for (const boss of bosses) {
    if (boss.status === BOSS_STATUS.ACTIVE) active++;
    else if (boss.status === BOSS_STATUS.UPCOMING) upcoming++;
    else if (boss.status === BOSS_STATUS.DEFEATED || boss.status === BOSS_STATUS.EXPIRED) ended++;
    else unknown++;
  }
  return { total: bosses.length, active, upcoming, ended, unknown };
}
