// Boss Hunting UI controller: stats bar, filters, boss list, detail panel,
// notifications, countdown ticker, and manual map/khu travel.
import {
  BOSS_STATUS,
  BOSS_STATUS_LABELS,
  DATA_STATE,
  filterBosses,
  formatCountdown,
  formatInt64,
  sortBosses,
  summarizeBosses
} from './boss-model.mjs';
import { BossTracker } from './boss-sync.mjs';

const timeFormat = new Intl.DateTimeFormat('vi-VN', {
  timeZone: 'Asia/Ho_Chi_Minh',
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit'
});

function formatTime(ms) {
  return typeof ms === 'number' && Number.isFinite(ms) ? timeFormat.format(ms) : 'Chưa có';
}

export class BossPanel {
  constructor(get, active, run, onRefresh) {
    this.get = get;
    this.active = active;
    this.run = run;
    this.onRefresh = onRefresh;
    this.filters = {
      search: '',
      mapId: 'all',
      rank: 'all',
      status: 'all',
      onlyJoinable: false,
      sortBy: 'time'
    };
    this.countdownTimer = null;
    this.bound = false;
  }

  ensureTracker(record) {
    if (!record) return null;
    if (!record.bossTracker) {
      record.bossTracker = new BossTracker();

    }
    return record.bossTracker;
  }

  syncCatalog(catalog) {
    this.catalog = catalog;
  }

  ingest(record, payload) {
    const tracker = this.ensureTracker(record);
    if (!tracker) return;
    if (this.catalog) {
      tracker.setCatalog(this.catalog.mapIds || {}, this.catalog.bosses || []);
    }
    tracker.ingest(payload);
  }

  setDisconnected(record) {
    const tracker = this.ensureTracker(record);
    tracker?.setDisconnected();
  }

  bind() {
    if (this.bound) return;
    this.bound = true;

    const search = this.get('boss-search');
    const mapSelect = this.get('boss-filter-map');
    const rankSelect = this.get('boss-filter-rank');
    const statusSelect = this.get('boss-filter-status');
    const joinable = this.get('boss-filter-joinable');
    const sortSelect = this.get('boss-sort');

    search?.addEventListener('input', () => { this.filters.search = search.value; this.render(this.active()); });
    mapSelect?.addEventListener('change', () => { this.filters.mapId = mapSelect.value; this.render(this.active()); });
    rankSelect?.addEventListener('change', () => { this.filters.rank = rankSelect.value; this.render(this.active()); });
    statusSelect?.addEventListener('change', () => { this.filters.status = statusSelect.value; this.render(this.active()); });
    joinable?.addEventListener('change', () => { this.filters.onlyJoinable = joinable.checked; this.render(this.active()); });
    sortSelect?.addEventListener('change', () => { this.filters.sortBy = sortSelect.value; this.render(this.active()); });

    this.get('boss-refresh')?.addEventListener('click', () => {
      const r = this.active();
      if (r && this.onRefresh) this.onRefresh(r);
    });
    this.get('boss-watch-toggle')?.addEventListener('click', () => {
      const r = this.active();
      const tracker = this.ensureTracker(r);
      if (!r || !tracker?.selectedKey) return;
      tracker.toggleWatch(tracker.selectedKey);
      this.render(r);
    });
    this.get('boss-navigate')?.addEventListener('click', () => {
      const r = this.active();
      const boss = this.selectedBoss(r);
      if (!r || !boss) return;
      this.navigateToBoss(r, boss);
    });
    if (!this.countdownTimer) {
      this.countdownTimer = setInterval(() => {
        const page = this.get('ui-page-boss');
        const r = this.active();
        if (!page || page.hidden || !r) return;
        this.render(r);
      }, 1000);
    }
  }

  selectedBoss(record) {
    const tracker = this.ensureTracker(record);
    if (!tracker) return null;
    if (tracker.selectedKey && tracker.get(tracker.selectedKey)) return tracker.get(tracker.selectedKey);
    return null;
  }

  navigateToBoss(record, boss) {
    // Only a deliberate click for the currently selected account can issue travel.
    if (record !== this.active() || record.busy || record.actionWaiting) return;
    const tracker = this.ensureTracker(record);
    if (!tracker.context.connected || ![BOSS_STATUS.ACTIVE, BOSS_STATUS.UPCOMING].includes(boss.status)) {
      record.status = 'Dữ liệu boss chưa sẵn sàng. Hãy cập nhật trước khi dịch chuyển.';
      this.render(record);
      return;
    }
    if (!boss.mapId && !boss.mapName) return;
    if (!boss.khuAnnounced || boss.khus.length === 0) {
      record.status = 'Boss chưa công bố khu nên không thể tự động chuyển khu.';
      this.render(record);
      return;
    }
    const zoneInput = this.get('boss-target-zone');
    const chosenZone = zoneInput && Number(zoneInput.value) > 0 ? Number(zoneInput.value) : boss.khus[0];
    if (!boss.khus.includes(chosenZone)) {
      record.status = `Khu ${chosenZone} không nằm trong danh sách khu của boss.`;
      this.render(record);
      return;
    }
    this.run('bossNavigate', {
      mapId: boss.mapId,
      map: boss.mapName,
      zone: chosenZone
    });
  }

  render(record) {
    this.bind();
    const listEl = this.get('boss-list');
    const detailEl = this.get('boss-detail-body');
    const emptyEl = this.get('boss-detail-empty');
    if (!listEl || !detailEl) return;

    if (!record) {
      listEl.replaceChildren();
      detailEl.hidden = true;
      if (emptyEl) emptyEl.hidden = false;
      return;
    }

    const tracker = this.ensureTracker(record);
    if (this.catalog) {
      tracker.setCatalog(this.catalog.mapIds || {}, this.catalog.bosses || []);
    }

    const allBosses = tracker.list();
    const stats = summarizeBosses(allBosses);

    // A. Stats bar
    this.get('boss-stat-total').textContent = String(stats.total);
    this.get('boss-stat-active').textContent = String(stats.active);
    this.get('boss-stat-upcoming').textContent = String(stats.upcoming);
    this.get('boss-stat-ended').textContent = String(stats.ended);

    // Sync filter options dynamically from current bosses & catalog maps
    this.syncFilterOptions(allBosses);

    // Alerts
    const alertsEl = this.get('boss-alerts');
    if (alertsEl) {
      if (tracker.alerts.length) {
        alertsEl.replaceChildren(...tracker.alerts.slice(0, 5).map(a => {
          const li = document.createElement('li');
          li.textContent = `[${formatTime(a.at)}] ${a.message}`;
          return li;
        }));
        alertsEl.hidden = false;
      } else {
        alertsEl.replaceChildren();
        alertsEl.hidden = true;
      }
    }

    // Source status notice
    const sourceEl = this.get('boss-source-status');
    if (sourceEl) {
      const ctx = tracker.context;
      const syncLabel = ctx.lastSyncAt ? `Cập nhật lúc ${formatTime(ctx.lastSyncAt)}` : 'Chưa đồng bộ';
      sourceEl.textContent = `${syncLabel} · ${ctx.connected ? 'Nguồn: ' + ctx.bossSource : 'Mất kết nối · dữ liệu cũ'}${ctx.bossError ? ' · Lỗi bộ đọc boss: ' + ctx.bossError : ''}${ctx.bossWarnings?.length ? ' · ' + ctx.bossWarnings.join(' · ') : ''}`;
    }

    // B & C. Filtered & sorted boss list
    const filtered = sortBosses(filterBosses(allBosses, this.filters), this.filters.sortBy);
    listEl.replaceChildren();
    if (!filtered.length) {
      const p = document.createElement('p');
      p.className = 'quiet';
      p.textContent = allBosses.length
        ? 'Không có boss nào khớp bộ lọc hiện tại.'
        : 'Chưa phát hiện boss trên bản đồ/khu đang theo dõi hoặc chưa có dữ liệu EventBossRows.';
      listEl.append(p);
    } else {
      const now = Date.now();
      for (const boss of filtered) {
        const card = document.createElement('button');
        card.type = 'button';
        card.className = 'boss-card';
        card.setAttribute('aria-pressed', String(tracker.selectedKey === boss.key));
        card.dataset.status = boss.status;

        const top = document.createElement('div');
        top.className = 'boss-card-head';
        const title = document.createElement('strong');
        title.textContent = boss.name;
        const badge = document.createElement('span');
        badge.className = 'boss-badge';
        badge.dataset.status = boss.status;
        badge.textContent = boss.statusLabel;
        top.append(title, badge);

        const meta = document.createElement('div');
        meta.className = 'boss-card-meta quiet';
        const rankText = boss.rankName || (boss.rank !== null ? `Bậc ${boss.rank}` : 'Chưa rõ cấp');
        meta.textContent = `${rankText} · ${boss.mapName} · ${boss.khuLabel}`;

        const timing = document.createElement('div');
        timing.className = 'boss-card-time quiet';
        const countdown = boss.status === BOSS_STATUS.UPCOMING
          ? formatCountdown(boss.startAt ?? boss.nextAt, now)
          : (boss.status === BOSS_STATUS.ACTIVE ? formatCountdown(boss.endAt, now) : null);
        const startText = boss.startAt ? `Bắt đầu: ${formatTime(boss.startAt)}` : 'Bắt đầu: Chưa rõ';
        const endText = boss.endAt ? `Kết thúc: ${formatTime(boss.endAt)}` : (boss.nextAt ? `Dự kiến: ${formatTime(boss.nextAt)}` : 'Kết thúc: Chưa rõ');
        timing.textContent = `${startText} · ${endText}${countdown ? ` · Còn ${countdown}` : ''}${boss.nextAt ? ` · Lượt tiếp theo: ${formatTime(boss.nextAt)}` : ''}`;

        card.append(top, meta, timing);

        if (boss.hp !== null && boss.maxHp !== null) {
          const hpRow = document.createElement('div');
          hpRow.className = 'boss-hp-wrap';
          const bar = document.createElement('div');
          bar.className = 'boss-hp-bar';
          const fill = document.createElement('div');
          fill.className = 'boss-hp-fill';
          fill.style.width = `${boss.hpPercent ?? 0}%`;
          bar.append(fill);
          const hpText = document.createElement('span');
          hpText.className = 'quiet';
          hpText.textContent = `${formatInt64(boss.hp) ?? boss.hp} / ${formatInt64(boss.maxHp) ?? boss.maxHp} (${boss.hpPercent ?? 0}%)${boss.hpState === DATA_STATE.STALE ? ' · Cũ' : ''}`;
          hpRow.append(bar, hpText);
          card.append(hpRow);
        }

        card.addEventListener('click', () => {
          tracker.selectedKey = boss.key;
          this.render(record);
        });
        listEl.append(card);
      }
    }

    // D. Detail panel
    const selected = this.selectedBoss(record);

    if (!selected) {
      detailEl.hidden = true;
      if (emptyEl) emptyEl.hidden = false;
      return;
    }

    detailEl.hidden = false;
    if (emptyEl) emptyEl.hidden = true;

    this.get('boss-detail-name').textContent = selected.name;
    this.get('boss-detail-status').textContent = selected.statusLabel;
    this.get('boss-detail-rank').textContent = `${selected.rankName} (${selected.rankSource === 'instance' ? 'theo instance' : selected.rankSource === 'definition' ? 'theo danh mục' : 'chưa rõ'})`;
    this.get('boss-detail-map').textContent = selected.mapName;
    this.get('boss-detail-khu').textContent = selected.khuAnnounced ? selected.khuLabel : `Chưa công bố khu${selected.khuReason ? ` (${selected.khuReason})` : ''}`;
    const occurrenceTime = selected.startAt
      ? `${formatTime(selected.startAt)} → ${selected.endAt ? formatTime(selected.endAt) : 'Chưa rõ'}`
      : (selected.nextAt ? `Dự kiến ${formatTime(selected.nextAt)}` : 'Chưa có dữ liệu thời gian');
    this.get('boss-detail-time').textContent = occurrenceTime + (selected.nextAt && selected.startAt ? ` · Lượt tiếp theo: ${formatTime(selected.nextAt)}` : '');

    const hpText = selected.hp !== null && selected.maxHp !== null
      ? `${formatInt64(selected.hp) ?? selected.hp} / ${formatInt64(selected.maxHp) ?? selected.maxHp} (${selected.hpPercent ?? 0}%)${selected.hpState === DATA_STATE.STALE ? ' · Dữ liệu cũ' : ''}`
      : (selected.hpState === DATA_STATE.PENDING ? 'Đang chờ dữ liệu HP' : 'Chưa có dữ liệu HP');
    this.get('boss-detail-hp').textContent = hpText;
    this.get('boss-detail-mine-dps').textContent = selected.dps?.mineFormatted ?? 'Chưa có dữ liệu sát thương bản thân';
    this.get('boss-detail-suppression').textContent = selected.suppression?.label || 'Chưa xác định';

    const topDpsEl = this.get('boss-detail-top-dps');
    if (topDpsEl) {
      topDpsEl.replaceChildren();
      if (selected.dps?.top?.length) {
        for (const row of selected.dps.top) {
          const li = document.createElement('li');
          li.textContent = `#${row.rank} ${row.name}: ${row.damageFormatted ?? 'Chưa rõ'}`;
          topDpsEl.append(li);
        }
      } else {
        const li = document.createElement('li');
        li.className = 'quiet';
        li.textContent = 'Chưa có bảng top 3 sát thương từ client.';
        topDpsEl.append(li);
      }
    }

    // Zone selector for multi-khu navigation
    const zoneSelect = this.get('boss-target-zone');
    if (zoneSelect) {
      const prev = zoneSelect.value;
      const signature = JSON.stringify([selected.key, selected.khuAnnounced, selected.khus]);
      if (zoneSelect._bossSignature !== signature) {
        zoneSelect._bossSignature = signature;
        const sameBoss = zoneSelect._bossKey === selected.key;
        zoneSelect._bossKey = selected.key;
        zoneSelect.replaceChildren();
        if (selected.khuAnnounced && selected.khus.length) {
          for (const k of selected.khus) zoneSelect.append(new Option(`Khu ${k}`, String(k)));
          if (sameBoss && selected.khus.includes(Number(prev))) zoneSelect.value = prev;
        } else zoneSelect.append(new Option('Chưa công bố khu', ''));
      }
      zoneSelect.disabled = record.busy || !selected.khuAnnounced || !tracker.context.connected;
    }

    const navBtn = this.get('boss-navigate');
    if (navBtn) {
      navBtn.disabled = record.busy || record.actionWaiting || !tracker.context.connected || !selected.khuAnnounced || !selected.khus.length || !selected.mapName || ![BOSS_STATUS.ACTIVE, BOSS_STATUS.UPCOMING].includes(selected.status);
    }
    const watchBtn = this.get('boss-watch-toggle');
    if (watchBtn) {
      watchBtn.textContent = tracker.watched.has(selected.key) ? 'Tắt theo dõi boss' : 'Bật theo dõi boss';
    }
  }

  syncFilterOptions(bosses) {
    const mapSelect = this.get('boss-filter-map');
    if (mapSelect) {
      const current = this.filters.mapId;
      const mapEntries = new Map();
      for (const b of bosses) {
        if (Number.isInteger(b.mapId)) mapEntries.set(String(b.mapId), b.mapName);
      }
      const sig = JSON.stringify([...mapEntries.entries()]);
      if (mapSelect._sig !== sig) {
        mapSelect._sig = sig;
        mapSelect.replaceChildren(new Option('Tất cả bản đồ', 'all'));
        for (const [id, name] of mapEntries) {
          mapSelect.append(new Option(name, id));
        }
        mapSelect.value = mapEntries.has(current) ? current : 'all';
      }
    }

    const rankSelect = this.get('boss-filter-rank');
    if (rankSelect) {
      const current = this.filters.rank;
      const ranks = new Map();
      for (const b of bosses) {
        if (Number.isInteger(b.rank)) ranks.set(String(b.rank), b.rankName || `Bậc ${b.rank}`);
      }
      const sig = JSON.stringify([...ranks.entries()].sort((a, b) => Number(a[0]) - Number(b[0])));
      if (rankSelect._sig !== sig) {
        rankSelect._sig = sig;
        rankSelect.replaceChildren(new Option('Tất cả cảnh giới', 'all'));
        for (const [r, label] of [...ranks.entries()].sort((a, b) => Number(a[0]) - Number(b[0]))) {
          rankSelect.append(new Option(label, r));
        }
        rankSelect.value = ranks.has(current) ? current : 'all';
      }
    }
  }
}
