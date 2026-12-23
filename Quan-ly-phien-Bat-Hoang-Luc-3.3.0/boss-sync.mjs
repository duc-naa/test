// Runtime boss state synchronization, deduplication, invalidation on map/khu/disconnect,
// and transition alerts for watched bosses.
import { BOSS_STATUS, DATA_STATE, bossInstanceKey, normalizeBossRecord } from './boss-model.mjs';

export class BossTracker {
  constructor({ catalogMaps = {}, now = Date.now } = {}) {
    this.catalogMaps = catalogMaps;
    this.now = now;
    this.definitions = new Map();
    this.instances = new Map();
    this.watched = new Set();
    this.selectedKey = '';
    this.notified = new Map();
    this.alerts = [];
    this.context = {
      connected: false,
      mapId: null,
      shard: null,
      khu: null,
      playerRank: null,
      lastSyncAt: null,
      dataState: DATA_STATE.MISSING
    };
  }

  setCatalog(maps = {}, bossDefs = []) {
    if (maps && typeof maps === 'object') this.catalogMaps = maps;
    if (Array.isArray(bossDefs)) {
      this.definitions.clear();
      for (const def of bossDefs) {
        if (!def) continue;
        const id = String(def.type ?? def.id ?? def.Id ?? def.name ?? def.n ?? '');
        if (!id) continue;
        this.definitions.set(id, {
          id,
          name: def.name || def.n || `Boss #${id}`,
          rank: Number.isInteger(def.rank ?? def.r) ? (def.rank ?? def.r) : null,
          rankName: def.rankName || def.rn || '',
          mapId: Number.isInteger(def.mapId) ? def.mapId : null
        });
      }
    }
  }

  setDisconnected() {
    this.context.connected = false;
    this.context.dataState = DATA_STATE.STALE;
    for (const [key, record] of this.instances) {
      this.instances.set(key, {
        ...record,
        hpState: record.hp !== null ? DATA_STATE.STALE : record.hpState,
        dps: { state: DATA_STATE.STALE, top: [], mine: null, qualifies: null },
        suppression: { verified: false, eligible: null, suppressed: null, label: 'Mất kết nối · cần cập nhật dữ liệu' }
      });
    }
  }

  /**
   * Ingests verified runtime snapshot + minimap + shardLists + optional eventBossRows/bossInfos/dpsByKey.
   */
  ingest(payload = {}) {
    const now = this.now();
    const prevMapId = this.context.mapId;
    const prevKhu = this.context.khu;
    const mapId = Number.isInteger(payload.mapId) ? payload.mapId : prevMapId;
    const shard = Number.isInteger(payload.shard) ? payload.shard : this.context.shard;
    const khu = shard !== null && shard >= 0 ? shard + 1 : prevKhu;
    const mapChanged = prevMapId !== null && mapId !== null && prevMapId !== mapId;
    const khuChanged = prevKhu !== null && khu !== null && prevKhu !== khu;

    this.context = {
      connected: true,
      mapId,
      shard,
      khu,
      playerRank: Number.isInteger(payload.playerRank) ? payload.playerRank : this.context.playerRank,
      lastSyncAt: payload.readAt || now,
      bossSource: payload.bossSource || 'MonsterState + cờ khu máy chủ',
      bossError: payload.liveErrors?.bosses || '',
      bossWarnings: payload.bossWarnings || [],
      dataState: DATA_STATE.AVAILABLE
    };

    // On map or khu change, invalidate local HP/coords/DPS belonging to the previous map/khu.
    if (mapChanged || khuChanged) {
      for (const [key, record] of this.instances) {
        if (record.source === 'minimap' || (record.mapId === prevMapId && (record.khu === prevKhu || record.khu === null))) {
          if (record.source === 'minimap') {
            this.instances.delete(key);
          } else {
            this.instances.set(key, {
              ...record,
              hp: null,
              maxHp: null,
              hpPercent: null,
              hpState: DATA_STATE.STALE,
              x: null,
              y: null,
              dps: { state: DATA_STATE.STALE, top: [], mine: null, qualifies: null, khu: record.dps?.khu ?? null }
            });
          }
        }
      }
    }

    const seenKeys = new Set();

    // 1. Ingest verified live boss monsters from minimap (MonsterState + IsBossMonster).
    if (payload.minimap && Array.isArray(payload.minimap.points)) {
      const localMapId = Number.isInteger(payload.minimap.mapId) ? payload.minimap.mapId : mapId;
      const localKhu = Number.isInteger(payload.minimap.shard) ? payload.minimap.shard + 1 : khu;
      for (const point of payload.minimap.points) {
        if (point?.kind !== 'boss') continue;
        const def = this.lookupDef(point.name);
        const key = bossInstanceKey({
          defId: def?.id || point.name || point.id,
          mapId: localMapId,
          khu: localKhu,
          monsterId: point.id
        });
        seenKeys.add(key);
        const prev = this.instances.get(key);
        const next = normalizeBossRecord({
          key,
          defId: def?.id || point.name || point.id,
          name: point.name,
          instanceRank: Number.isInteger(point.rank) ? point.rank : null,
          defRank: def?.rank ?? null,
          defRankName: def?.rankName || '',
          mapId: localMapId,
          khu: localKhu,
          monsterId: point.id,
          x: point.x,
          y: point.y,
          hp: point.hp,
          maxHp: point.maxHp,
          presentOnMap: true,
          rawState: point.hp > 0 ? 'Live' : 'Defeated',
          playerRank: this.context.playerRank,
          dps: payload.dpsByKey?.[key] || (prev?.dps?.khu === localKhu ? prev.dps : null),
          suppressRankOf: payload.suppressRankByKey?.[key] ?? null,
          source: 'minimap',
          updatedAt: now
        }, { catalogMaps: this.catalogMaps, now });
        this.recordTransition(prev, next, now);
        this.instances.set(key, next);
      }

      // Any minimap-sourced boss on this exact map+khu that vanished from MonsterState:
      for (const [key, record] of this.instances) {
        if (record.source === 'minimap' && record.mapId === localMapId && record.khu === localKhu && !seenKeys.has(key)) {
          if (record.status === BOSS_STATUS.ACTIVE) {
            const updated = {
              ...record,
              status: BOSS_STATUS.UNKNOWN,
              statusLabel: 'Không còn trên bản đồ',
              hpState: DATA_STATE.UNAVAILABLE, hp: null, maxHp: null, hpPercent: null, x: null, y: null,
              dps: { state: DATA_STATE.UNAVAILABLE, top: [], mine: null, qualifies: null },
              updatedAt: now
            };
            this.recordTransition(record, updated, now);
            this.instances.set(key, updated);
          }
        }
      }
    }

    // 2. Ingest shardLists boss flags (flags & 4 -> 'Có boss' per map/zone) as zone hints without fabricating boss names.
    if (Array.isArray(payload.shardLists)) {
      for (const shardList of payload.shardLists) {
        if (!shardList || !Number.isInteger(shardList.mapId) || !Array.isArray(shardList.zones)) continue;
        const bossZones = shardList.zones.filter(z => typeof z.note === 'string' && z.note.includes('Có boss')).map(z => z.zone);
        const key = bossInstanceKey({ defId: 'zone-signal', mapId: shardList.mapId, khu: bossZones.join(',') || 'none' });
        // Remove previous zone-signal entries for this mapId if zones changed.
        for (const [existingKey, existing] of this.instances) {
          if (existing.source === 'shard-flag' && existing.mapId === shardList.mapId && existingKey !== key) {
            this.instances.delete(existingKey);
          }
        }
        if (bossZones.length > 0) {
          // Only add a zone-signal card if there is no detailed runtime boss record for this map+khu.
          const hasDetailed = [...this.instances.values()].some(
            b => b.source !== 'shard-flag' && b.mapId === shardList.mapId && bossZones.some(z => b.khus.includes(z))
          );
          if (!hasDetailed) {
            seenKeys.add(key);
            this.instances.set(key, normalizeBossRecord({
              key,
              defId: 'zone-signal',
              name: `Boss tại ${this.catalogMaps[shardList.mapId] || 'Bản đồ #' + shardList.mapId}`,
              mapId: shardList.mapId,
              khus: bossZones,
              rawState: 'Live',
              hasLiveOrKing: true,
              source: 'shard-flag',
              updatedAt: shardList.at || now
            }, { catalogMaps: this.catalogMaps, now }));
          }
        }
      }
    }

    if (payload.liveErrors?.bosses || payload.bossReadIncomplete) {
      for (const [key, record] of this.instances) if (record.source === 'event-rows') {
        this.instances.set(key, { ...record, status: BOSS_STATUS.UNKNOWN, statusLabel: 'Dữ liệu boss cũ',
          hpState: DATA_STATE.STALE, dps: { state: DATA_STATE.STALE, top: [], mine: null },
          suppression: { verified: false, eligible: null, label: 'Cần đọc lại quy tắc áp chế' } });
      }
    }

    // 3. Ingest structured EventBossRows / BossInfo / BossInstance when runtime adapter supplies them.
    if (Array.isArray(payload.eventBossRows)) {
      const eventKeys = new Set();
      for (const row of payload.eventBossRows) {
        if (!row) continue;
        const def = this.lookupDef(row.defId ?? row.Def?.id ?? row.name);
        const record = normalizeBossRecord({
          ...row,
          defRank: row.defRank ?? row.Def?.Rank ?? def?.rank ?? null,
          defRankName: row.defRankName ?? def?.rankName ?? '',
          playerRank: this.context.playerRank,
          source: row.source || 'event-rows',
          updatedAt: now
        }, { catalogMaps: this.catalogMaps, now });
        // The same local monster may also have arrived through minimap. Keep one card.
        for (const [key, local] of this.instances) if (local.source === 'minimap' &&
          local.mapId === record.mapId && local.khu === record.khu && local.monsterId === record.monsterId) {
          if (this.watched.delete(key)) this.watched.add(record.key);
          if (this.selectedKey === key) this.selectedKey = record.key;
          this.instances.delete(key);
        }
        eventKeys.add(record.key);
        let prev = this.instances.get(record.key);
        if (!prev) {
          for (const existing of this.instances.values()) {
            if (existing.source === record.source && existing.defId === record.defId && existing.mapId === record.mapId && existing.spawnId === record.spawnId && !existing.khuAnnounced) {
              prev = existing;
              if (this.watched.has(existing.key)) {
                this.watched.delete(existing.key);
                this.watched.add(record.key);
              }
              if (this.selectedKey === existing.key) this.selectedKey = record.key;
              break;
            }
          }
        }
        this.recordTransition(prev, record, now);
        this.instances.set(record.key, record);
      }
      // Remove event-rows entries that disappeared from EventBossRows.
      for (const [key, record] of this.instances) {
        if (!payload.bossReadIncomplete && record.source === 'event-rows' && !eventKeys.has(key)) {
          this.instances.delete(key);
        }
      }
    }

    return this.list();
  }

  lookupDef(idOrName) {
    if (!idOrName) return null;
    const key = String(idOrName);
    if (this.definitions.has(key)) return this.definitions.get(key);
    for (const def of this.definitions.values()) {
      if (def.name === key) return def;
    }
    return null;
  }

  recordTransition(prev, next, now) {
    if (!this.watched.has(next.key) && !this.watched.has(next.defId)) return;
    if (prev && prev.status !== next.status) {
      const alertKey = `${next.key}:${next.status}`;
      if (!this.notified.has(alertKey)) {
        this.notified.set(alertKey, now);
        if (next.status === BOSS_STATUS.ACTIVE) {
          this.pushAlert('spawn', `${next.name} đã xuất hiện tại ${next.mapName} (${next.khuLabel}).`, now);
        } else if (next.status === BOSS_STATUS.DEFEATED) {
          this.pushAlert('defeated', `${next.name} đã bị tiêu diệt.`, now);
        }
      }
    }
    if (next.status === BOSS_STATUS.ACTIVE && typeof next.endAt === 'number') {
      const remaining = next.endAt - now;
      if (remaining > 0 && remaining <= 60_000) {
        const alertKey = `${next.key}:endingSoon`;
        if (!this.notified.has(alertKey)) {
          this.notified.set(alertKey, now);
          this.pushAlert('ending', `${next.name} sắp kết thúc (còn dưới 1 phút).`, now);
        }
      }
    }
  }

  pushAlert(type, message, at = this.now()) {
    this.alerts.unshift({ type, message, at });
    if (this.alerts.length > 20) this.alerts.length = 20;
  }

  toggleWatch(keyOrDefId) {
    if (this.watched.has(keyOrDefId)) {
      this.watched.delete(keyOrDefId);
      return false;
    }
    this.watched.add(keyOrDefId);
    return true;
  }

  list() {
    return [...this.instances.values()];
  }

  get(key) {
    return this.instances.get(key) || null;
  }
}
