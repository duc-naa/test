import {LiveClient} from './live-client.mjs';
import { drawAtlas } from './world-atlas.mjs';
import { MiniMapPanel } from './minimap.mjs';
import { WeaponPanel } from './weapons.mjs';
import { BossPanel } from './boss-ui.mjs';
import { catalog } from './catalog.mjs';
import { normalized } from './reading.mjs';
import {questInfoKey,questInformation,renderQuestInformation} from './quest-information.mjs';

const get = id => document.getElementById(id);
const selection = new Map();
const buttons = new Map();
const number = new Intl.NumberFormat('vi-VN');
const timeFormat = new Intl.DateTimeFormat('vi-VN', {
  timeZone:'Asia/Ho_Chi_Minh', hour:'2-digit', minute:'2-digit', second:'2-digit'
});
const questStatus = {
  available:'Có thể nhận', active:'Đang làm', complete:'Có thể trả', returned:'Đã trả', locked:'Chưa mở'
};
let live;
let chosen;
let hidden = false;
let wikiQuests = [];

function newSession(info) {
  return {
    info, battle:null, battleError:'', battleReading:false, hud:{}, stats:{}, combat:false, destination:'', scope:false, zone:0,
    zoneMap:'', zones:[], npc:'', npcQuest:'', npcQuests:[],
    quests:[], questId:'', quest:null, status:'', failed:false, busy:false
  };
}

const active = () => selection.get(chosen);
const miniMap = new MiniMapPanel(get,active,run,()=>readMap(true));
const weaponPanel = new WeaponPanel(get,active,run);
const bossPanel = new BossPanel(get,active,run,record=>live?.refresh(record.info.id));
const questKey = quest => quest.category + '|' + quest.name;
const chosenQuest = record => record.quests.find(item => questKey(item) === record.questId);
const selectedNpcMap = record => record.scope ? record.destination : record.hud.map;

function updateText(element, value) {
  element.textContent = value;
}

function fields(target, entries) {
  const signature=JSON.stringify(entries);if(target._fields===signature)return;target._fields=signature;
  target.replaceChildren();
  for (const [label, value] of entries) {
    const div = document.createElement('div');
    const term = document.createElement('dt');
    const description = document.createElement('dd');
    term.textContent = label;
    description.textContent = value || 'Chưa đọc được';
    div.append(term, description);
    target.append(div);
  }
}

function checkboxes(target, entries, value, onChange, empty, disabled = false) {
  target._onChange=onChange;
  const signature=JSON.stringify([chosen,entries,value,empty,disabled]);if(target._choices===signature)return;target._choices=signature;
  target.replaceChildren();
  if (!entries.length) {
    const placeholder = document.createElement('p');
    placeholder.className = 'quiet';
    placeholder.textContent = empty;
    target.append(placeholder);
    return;
  }
  for (const entry of entries) {
    const label = document.createElement('label');
    label.className = 'check';
    const input = document.createElement('input');
    input.type = 'checkbox';
    input.dataset.option = String(entry.id);
    input.checked = entry.id === value;
    input.disabled = disabled || Boolean(entry.disabled);
    const text = document.createElement('span');
    text.textContent = entry.label;
    label.append(input,text);
    target.append(label);
    input.addEventListener('change', () => {
      target._onChange(input.checked ? entry.id : null);
      const option = [...target.querySelectorAll('input')].find(box => box.dataset.option === input.dataset.option);
      option?.focus();
    });
  }
}

function readAt(time) {
  return time ? 'Đọc lúc ' + timeFormat.format(time) : 'Chưa có dữ liệu';
}

function updateNavigation() {
  get('overall').textContent = selection.size + ' phiên đang theo dõi';
  for (const [id, button] of buttons) {
    if (selection.has(id)) continue;
    button.remove();
    buttons.delete(id);
  }
  for (const [id, record] of selection) {
    let button = buttons.get(id);
    if (!button) {
      button = document.createElement('button');
      button.type = 'button';
      button.addEventListener('click', () => {
        chosen = id;
        get('map-filter').value = '';
        render();
        watchLive();
      });
      get('sessions').append(button);
      buttons.set(id, button);
    }
    button.textContent = record.info.name;
    button.setAttribute('aria-pressed', String(chosen === id));
  }
}

let atlas, atlasIds, atlasExits, atlasSession;
function selectDestination(record,name) {
  record.destination=name || '';
  record.zone=0;
  record.zoneAt=0;
  if (record.scope) clearNpc(record);
}
function liveMap(record) {
  if (record.minimap && record.minimap.at >= (record.hud.at || 0)) return record.minimap.mapId;
  return Number(Object.keys(catalog.mapIds).find(id=>catalog.mapIds[id]===record.hud.map) ?? record.info.entry?.mapId);
}
function centerAtlas(record) {
  const node=atlas?.get(liveMap(record));
  if (node) atlas.center(liveMap(record));
}
function renderTravel(record) {
  if (atlasIds!==catalog.mapIds || atlasExits!==catalog.exits) {
    atlasIds=catalog.mapIds;
    atlasExits=catalog.exits;
    atlas=drawAtlas(get('atlas-board'),catalog,name=>{
      const r=active();
      if (!r || r.busy || r.actionWaiting) return;
      selectDestination(r,name);
      readDestination(r,name);
    });
    atlasSession=null;
  }
  const here=liveMap(record);
  for (const [id,node] of atlas) {
    node.button.disabled=record.busy;
    node.button.classList.toggle('current',id===here);
    node.button.setAttribute('aria-pressed',String(node.name===record.destination));
    const info=record.atlasInfo?.find(row=>row.id===id);
    if(info)node.note.textContent=info.blocker||(id===here?'Đang ở đây':Number.isSafeInteger(info.cost)&&info.cost>=0?number.format(info.cost)+' linh thạch':'Chưa đọc phí');
  }
  get('atlas-home').disabled=!atlas.has(here);
  if (atlasSession!==record && atlas.has(here)) {centerAtlas(record);atlasSession=record;}
  const quote=record.quote?.map===record.destination?record.quote:null;
  const validQuote=quote && quote.from===here;
  get('travel-quote').textContent=quote ? (validQuote ? record.destination+' · '+number.format(quote.cost)+' linh thạch'+(quote.blocker?' · '+quote.blocker:'') : 'Vị trí đã đổi. Hãy chọn lại đích để cập nhật phí.') : 'Chọn map để đọc phí và điều kiện dịch chuyển.';
  const neighbors=record.minimap?.mapId===here?record.minimap.points.filter(p=>p.kind==='exit').map(p=>p.toMap):[];
  const target=Number(Object.keys(catalog.mapIds).find(id=>catalog.mapIds[id]===record.destination));
  get('walk-exit').disabled=record.busy || !neighbors.includes(target);
  get('walk-exit').textContent='Đi qua cửa tới '+(record.destination||'map đã chọn');
  const local=record.local;
  const valid=local && (local.id===here || !Number.isInteger(here));
  const select=get('local-zone');
  const shard=valid && record.minimap?.mapId===here && record.minimap.at>record.hud.at ? record.minimap.shard : local?.shard;
  const rows=valid ? local.rows : [];
  const key=JSON.stringify([chosen,local?.id,shard,rows]);
  if (select.dataset.key!==key) {
    select.dataset.key=key;
    select.replaceChildren(new Option('Chọn khu',''));
    for (const row of rows) {
      const same=row.zone===shard+1;
      const option=new Option(['Khu '+row.zone,same?'Đang ở':'',row.population.join('/'),row.state,row.note].filter(Boolean).join(' · '),row.zone);
      option.disabled=same || !row.available;
      select.add(option);
    }
  }
  get('local-place').textContent=valid ? local.name+' · Đang ở khu '+(shard+1) : record.prerequisiteError||'Đang tự đọc danh sách khu…';
  get('local-zones').disabled=record.busy;
  select.disabled=record.busy || !rows.length;
  get('local-change').disabled=select.disabled || !select.value;
}
function renderMaps(record) {
  const filter = normalized(get('map-filter').value);
  const maps = catalog.maps.filter(map => normalized(map).includes(filter));
  if (record.destination && !maps.includes(record.destination)) maps.unshift(record.destination);
  checkboxes(get('maps'), maps.map(name => ({id:name,label:name})), record.destination, name => {
    selectDestination(record,name);
    render();
    if(name)readDestination(record,name);
  }, 'Không tìm thấy bản đồ.', record.busy);
}

function clearNpc(record) {
  record.npc = '';
  record.npcQuest = '';
  record.npcQuests = [];
  record.npcInfoKey = '';
}

function renderNpcInformation(record) {
  const host=get('npc-quests');
  for(const [index,label] of [...host.querySelectorAll('label.check')].entries()){
    const quest=record.npcQuests[index];
    if(!quest)continue;
    if(label.parentElement.classList.contains('quest-choice-row'))continue;
    const row=document.createElement('div');row.className='quest-choice-row';label.replaceWith(row);row.append(label);
    const button=document.createElement('button');button.type='button';button.className='quest-info-button';button.textContent='Thông tin';button.disabled=record.busy;
    button.setAttribute('aria-label','Xem thông tin nhiệm vụ '+quest.name);
    button.setAttribute('aria-controls','npc-information');
    button.addEventListener('click',()=>{
      if(record.busy)return;
      record.npcInfoKey=questInfoKey(quest);
      // Viewing a locked task must not leave a different task armed for acceptance.
      record.npcQuest=quest.state==='available'?quest.name:'';
      get('npc-information').open=true;render();get('npc-information').querySelector('summary').focus();
    });row.append(button);
  }
  const selected=record.npcQuests.find(item=>questInfoKey(item)===record.npcInfoKey)||record.npcQuests.find(item=>item.name===record.npcQuest);
  renderQuestInformation(get('npc-information-content'),questInformation(selected,wikiQuests));
}

function render() {
  renderContent();watchLive();
}
function renderContent() {
  const record = active();
  updateNavigation();
  get('empty').hidden = Boolean(record);
  get('heading').hidden = !record;
  get('details').hidden = !record || hidden;
  get('hidden-details').hidden = !record || !hidden;
  get('hide').disabled = !record;
  get('hide').textContent = hidden ? 'Hiện chi tiết' : 'Ẩn chi tiết';
  get('hide').setAttribute('aria-expanded', String(!hidden));
  if (!record) return;
  const busy=record.busy||record.mapReading||record.battleReading;
  get('session-name').textContent = record.info.name;
  get('session-state').textContent = busy ? 'Đang xử lý' :
    record.info.status === 'discarded' || record.info.status === 'frozen' ? 'Chrome đang tạm dừng tab' : '';
  get('feedback').classList.toggle('error', record.failed);
  updateText(get('feedback'), record.status);

  const liveStatus=get('character-live-status');
  liveStatus.textContent=record.liveError?'Tự cập nhật chưa thành công · '+record.liveError:
    record.liveConnected?'Đồng bộ trực tiếp với game · '+readAt(record.liveAt):'Đang kết nối trực tiếp với game…';
  renderBattle(record);
  miniMap.render(record);
  bossPanel.render(record);
  const h = record.hud;
  const s = record.stats;
  const entry = record.info.entry;
  const details = [];
  if (entry) {
    details.push(['Nhân vật',entry.name], ['Bản đồ',catalog.mapIds?.[entry.mapId] || 'Mã ' + entry.mapId],
      ['Khu',String(entry.shard + 1)], ['Tọa độ',entry.x + ', ' + entry.y]);
    for (const row of entry.questCounts || []) {
      const quest = wikiQuests.find(q => q.id === row.id);
      if (!quest || row.counts.length !== quest.steps.length) continue;
      for (const [i, step] of quest.steps.entries()) {
        if (Number.isSafeInteger(step.count) && step.count > 0)
          details.push([quest.name + ' · ' + step.d, row.counts[i] + ' / ' + step.count]);
      }
    }
  }
  fields(get('entry-data'), details);
  get('entry-time').textContent = entry ? readAt(entry.readAt) : 'Chưa có dữ liệu lúc vào nhân vật.';
  fields(get('location'), [['Nhân vật',s.name || h.name],['Bản đồ',h.map],['Khu',h.zone],
    ['Tọa độ',Number.isFinite(h.x) && Number.isFinite(h.y) ? Math.round(h.x) + ', ' + Math.round(h.y) : ''],['Gần',h.landmark]]);
  get('hud-time').textContent = readAt(h.at);
  fields(get('stats-list'), [
    ['Cấp',s.level],['Cảnh giới',s.rank],['Sinh lực',s.hp],['Linh lực',s.mp],
    ['Tu vi',s.exp],['Linh thạch',s.coins || h.coins],['Chiến lực',s.power]
  ]);
  fields(get('combat'), s.rows?.length ? s.rows.map(row => [row.label,row.value]) : [
    ['Công',s.attack],['Thủ',s.defense],['Thủ phép',s.magicDefense],
    ['Chí mạng',s.crit],['Né',s.dodge],['Căn Cơ',s.foundation]
  ]);
  get('combat-toggle').checked = record.combat;
  get('combat').hidden = !record.combat;
  get('stats-time').textContent = readAt(record.statsAt);

  get('map-filter').disabled = busy;
  renderMaps(record);
  renderTravel(record);
  const zones = record.zoneMap === record.destination ? record.zones : [];
  checkboxes(get('zones'), zones.map(item => ({
    id:item.zone, disabled:!item.available, label:[
      'Khu ' + item.zone,
      item.population ? item.population.map(value => number.format(value)).join('/') : 'Chưa có số người',
      item.state, item.note
    ].filter(Boolean).join(' · ')
  })), record.zone, zone => { record.zone = zone || 0; render(); },
  'Chưa có số liệu khu cho bản đồ này.', busy);
  get('zone-time').textContent = zones.length ? readAt(record.zoneAt) : '';

  const map = selectedNpcMap(record);
  get('npc-map').textContent = map || 'Chưa xác nhận bản đồ';
  get('destination-npcs').checked = record.scope;
  get('destination-npcs').disabled = busy;
  const candidates = !record.scope && record.liveNpcs ? record.liveNpcs : catalog.npcs.filter(item => item.maps.includes(map));
  const npcs = candidates.filter((npc,index) => candidates.findIndex(item => item.name===npc.name)===index);
  checkboxes(get('npcs'), npcs.map(item => ({
    id:item.name,label:item.role ? item.name + ' · ' + item.role : item.name
  })), record.npc, npc => {
    clearNpc(record);
    record.npc = npc || '';
    render();
  }, map ? 'Danh mục chưa có NPC cho bản đồ này.' : 'Đọc vị trí hoặc chọn bản đồ đích để xem danh mục.', busy);
  const npcQuests = record.npc ? wikiQuests.filter(quest => quest.giver === record.npc) : [];
  get('npc-wiki').textContent = npcQuests.length ?
    'Nhiệm vụ NPC giao theo Bách khoa · ' + npcQuests.map(quest => quest.name).join(', ') : '';
  checkboxes(get('npc-quests'), record.npcQuests.map(item => ({id:item.name,
    disabled:item.state !== 'available',label:[item.name,questStatus[item.state],item.blocker].filter(Boolean).join(' · ')})),
    record.npcQuest, name => { record.npcQuest = name || '';record.npcInfoKey=questInfoKey(record.npcQuests.find(q=>q.name===name)); render(); },
    'Bấm Quét nhiệm vụ để đọc dữ liệu của NPC.', busy);
  renderNpcInformation(record);

  checkboxes(get('quests'), record.quests.map(item => ({
    id:questKey(item), label:[item.name,item.category,questStatus[item.state]].filter(Boolean).join(' · ')
  })), record.questId, id => {
    record.questId = id || '';
    record.quest = null;
    render();
  }, 'Bấm Đọc nhật ký để xem các dòng đọc được.', busy);
  const quest = chosenQuest(record);
  const selectedDetails=record.quest&&questInfoKey(record.quest)===questInfoKey(quest)?record.quest:quest;
  renderQuestInformation(get('quest-information-content'),questInformation(selectedDetails,wikiQuests));
  get('progress').textContent = record.quest?.progress ? 'Tiến độ: ' + record.quest.progress.join(' / ') :
    quest ? 'Bấm Đọc tiến độ để cập nhật số liệu mới nhất.' : '';
  get('quest-details').textContent = record.quest?.lines?.join('\n') || '';
  const definitions = quest ? wikiQuests.filter(item => item.name === quest.name && item.category === quest.category) : [];
  const definition = definitions.length === 1 ? definitions[0] : null;
  get('quest-wiki').textContent = definition ? [
    'Mục tiêu theo Bách khoa', ...definition.objectives,
    definition.turnIn ? 'NPC trả nhiệm vụ · ' + definition.turnIn : ''
  ].filter(Boolean).join('\n') : '';
  get('quest-time').textContent = readAt(record.questAt);

  for (const id of ['hud','stats','journal']) get(id).disabled = busy;
  get('read-zones').disabled = busy || !record.destination;
  get('travel').disabled = busy || !zones.some(zone => zone.zone === record.zone && zone.available);
  const localNpc = record.npc && map && map === h.map;
  const remoteNpc = record.npc && map && map === record.destination && zones.some(zone => zone.zone === record.zone && zone.available);
  get('visit').disabled = busy || (!localNpc && !remoteNpc);
  get('scan-npc').disabled = busy || !localNpc;
  get('accept').disabled = busy || !localNpc || !record.npcQuest;
  get('detail').disabled = busy || !quest;
  get('guide').disabled = busy || quest?.state !== 'active';
  get('return').disabled = busy || quest?.state !== 'complete';
}

async function syncSessions(incoming) {
  const reply = Array.isArray(incoming)?{sessions:incoming}:await chrome.runtime.sendMessage({type:'list'});
  if (!reply || reply.error) throw new Error(reply?.error || 'Không đọc được danh sách phiên.');
  try { const update=incoming?null:await chrome.runtime.sendMessage({type:'unityUpdateStatus'}); if(update?.status)get('unity-update-status').textContent=update.status.message; } catch {}
  const ids = new Set(reply.sessions.map(item => item.id));
  let changed = false;
  for (const id of selection.keys()) {
    if (ids.has(id)) continue;
    changed = true;
    selection.delete(id);
  }
  for (const info of reply.sessions) {
    const previous = selection.get(info.id);
    if (!previous) {
      changed = true;
      selection.set(info.id, newSession(info));
    } else {
      changed ||= previous.info.entry?.readAt !== info.entry?.readAt || previous.info.name !== info.name || previous.info.status !== info.status;
      previous.info = info;
    }
  }
  if (!ids.has(chosen)) chosen = reply.sessions[0]?.id;
  if (changed || !chosen) render();
}

async function run(action, query = {}) {
  const record = active();
  const id=chosen;
  if (!record || record.busy || record.actionWaiting) return;
  if(record.characterRequest){record.actionWaiting=true;try{await record.characterRequest;}catch{}finally{record.actionWaiting=false;}if(chosen!==id||record.busy)return;}
  if (record.battleReading) {record.actionWaiting=true;try {await record.battleRequest;} catch {} finally {record.actionWaiting=false;} if(chosen!==id||record.busy)return;}
  if(record.mapReadPromise){record.actionWaiting=true;try{await record.mapReadPromise;}catch{}finally{record.actionWaiting=false;}if(chosen!==id||record.busy)return;}
  if(record.weaponReadPromise){record.actionWaiting=true;try{await record.weaponReadPromise;}catch{}finally{record.actionWaiting=false;}if(chosen!==id||record.busy)return;}
  record.busy = true;
  record.failed = false;
  record.status = 'Đang xử lý trên tab nền…';
  if (action === 'zones') {
    record.zones = [];
    record.zone = 0;
    record.zoneAt = 0;
  }
  if (action === 'scanNpc') {
    record.npcQuests = [];
    record.npcQuest = '';
  }
  render();
  try {
    const reply = await chrome.runtime.sendMessage({type:'control',id,action,query});
    if (!reply || reply.error) throw new Error(reply?.error ?? 'Mất kết nối với tiện ích.');
    const result = reply.result;
    if(result.weaponData)updateWeapons(record,result.weaponData);
    if(result.bag)record.bag=result.bag;
    if(result.quote)record.quote=result.quote;
    if(result.atlasInfo)record.atlasInfo=result.atlasInfo;
    if(result.settings)record.settings=result.settings;
    if (result.battle) { record.battle = result.battle; record.battleError = ''; }
    if (result.liveNpcs) record.liveNpcs = result.liveNpcs;
    if (result.hud) {
      if (record.hud.map !== result.hud.map) record.liveNpcs = result.liveNpcs;
      if (record.hud.map !== result.hud.map && !record.scope) clearNpc(record);
      record.hud = result.hud;
    }
    if (result.local) record.local=result.local;
    if (result.landmark) record.hud.landmark = result.landmark;
    if (result.stats) {
      record.stats = result.stats;
      record.statsAt = result.readAt;
    }
    if (result.zones) {
      record.zones = result.zones;
      record.zoneMap = result.zoneMap;
      record.zoneAt = result.readAt;
    }
    if (result.npcQuests) {
      record.npcQuests = result.npcQuests;
      if (!record.npcQuests.some(quest => quest.name===record.npcQuest && quest.state==='available')) record.npcQuest = '';
    }
    if (result.quests) {
      record.quests = result.quests;
      record.quest = null;
      record.questAt = result.readAt;
    }
    if (result.quest) {
      record.quest = result.quest;
      record.questAt = result.readAt ?? Date.now();
    }
    record.status = result.feedback ?? (result.battle ? (action==='setAttack' ? (result.battle.enabled ? 'Game đã xác nhận bật tự đánh.' : 'Game đã xác nhận tắt tự đánh.') : action==='setAttackMode' ? 'Game đã xác nhận chế độ đánh đã chọn.' : 'Đã đọc trạng thái đánh từ game.') : result.feedback || (result.partial ? 'Đã đọc các dòng nhận diện được. Có thể còn nhiệm vụ chưa đọc được.' : 'Đã cập nhật dữ liệu đọc được.'));
  } catch (error) {
    if(action==='bag'||action==='useBagItem'){record.bag=null;record.bagKey='';}
    if(action==='settings'||action==='setPreference')record.settings=null;
    record.failed = true;
    if (['setAttack','setAttackMode','battle'].includes(action)) { record.battle = null; record.battleError = error.message; }
    record.status = error.message;
  } finally {
    record.busy = false;
    if (chosen === id) {
      render();
      live?.refresh(id);
    }
  }
}

function renderBattle(record) {
  weaponPanel.render(record);
  get('weapon-read-error').textContent=record.weaponReadError?'Chưa cập nhật vũ khí: '+record.weaponReadError:'';
  const b = record.battle, stale = !b || (!record.liveConnected&&Date.now()-b.at>20000) || Boolean(record.battleError);
  let status = record.battleError ? 'Chưa xác nhận: '+record.battleError : 'Chưa đọc trạng thái đánh.';
  if (b && !stale) {
    const activity = b.dead ? 'Nhân vật đã chết' : b.changingMap ? 'Đang đổi bản đồ' : !b.enabled ? 'Đã tắt tự đánh' :
      b.avoiding ? 'Đã bật · Đang tránh nguy hiểm' : b.oneDone ? 'Đã bật · Đã xong mục tiêu đơn' :
      b.fighting === null ? 'Đã bật · Chưa đọc được hoạt động tự đánh' : b.fighting ? 'Đã bật · Bộ tự đánh đang hoạt động' : 'Đã bật · Đang chờ tự đánh';
    status = activity + (b.target>0 ? ' · Mục tiêu #'+b.target : ' · Chưa có mục tiêu');
  } else if (b && !record.battleError) status = 'Dữ liệu đánh đã cũ · Đang chờ cập nhật';
  get('revive-village').hidden=stale || !b?.dead;
  get('revive-village').disabled=record.busy || record.battleReading || b?.changingMap;
  renderBag(record);
  get('read-settings').disabled=record.busy || record.battleReading;
  get('game-settings').disabled=!record.settings || record.busy || record.battleReading;
  for(const input of get('game-settings').querySelectorAll('[data-pref]'))
    input.checked=record.settings?.[input.dataset.pref]===true;
  get('battle-state').textContent = status;
  get('battle-time').textContent = b ? readAt(b.at)+(record.liveConnected?' · Đồng bộ trực tiếp':'') : '';
  const select = get('attack-mode');
  get('attack-options-status').textContent=stale?'': 'Đang bật: '+((b.modes||[]).filter(row=>row.selected).map(row=>row.name).join(', ')||'Chưa có tùy chọn nào');
  const choice=(record.attackModeKey?(b?.modes||[]).find(row=>row.key===record.attackModeKey)?.id:(b?.modes||[]).some(row=>row.id===record.attackModeChoice)?record.attackModeChoice:null)??b?.mode;
  const modeKey = JSON.stringify([choice,b?.modes]);
  if (select.dataset.state !== modeKey) {
    select.replaceChildren();
    const empty = document.createElement('option'); empty.value=''; empty.textContent='Chọn chế độ'; select.append(empty);
    for (const mode of b?.modes || []) { const option=document.createElement('option'); option.value=String(mode.id); option.textContent=mode.name+(mode.selected?' · Đang bật':''); option.disabled=!mode.available; select.append(option); }
    select.value=choice==null ? '' : String(choice); select.dataset.state=modeKey;
  }
  get('attack-on').disabled=record.busy || record.mapReading || record.battleReading || stale || b?.enabled===true;
  get('attack-off').disabled=record.busy || record.mapReading || record.battleReading;
  select.disabled=record.busy || record.mapReading || record.battleReading || stale;
  get('apply-attack-mode').disabled=record.busy || record.mapReading || record.battleReading || stale || select.value==='';
  get('read-battle').disabled=record.busy || record.mapReading || record.battleReading;
}
async function readBattle() {
  const record=active(), id=chosen;
  if (!record || record.busy || record.battleReading || record.mapReading || record.weaponReading || record.characterRequest || hidden || document.hidden) return;
  record.battleReading=true; renderBattle(record);
  try {
    record.battleRequest=chrome.runtime.sendMessage({type:'control',id,action:'battle'});
    const reply=await record.battleRequest;
    if (!reply?.result?.battle || reply.error) throw Error(reply?.error || 'Không đọc được trạng thái đánh.');
    record.battle=reply.result.battle; record.battleError='';
  } catch(error) { record.battle=null; record.battleError=error.message; }
  finally { record.battleReading=false; if (chosen===id) renderBattle(record); }
}
function renderBag(record){
  const list=get('bag-list'),bag=record.bag;
  if(list._bag!==bag || list._session!==record){
    list._bag=bag;list._session=record;
    list.replaceChildren(new Option(!bag?'Chưa đọc ba lô':bag.items.length?'Chọn vật phẩm':'Ba lô trống',''));
    for(const item of bag?.items || [])list.add(new Option('Ô '+(item.cell+1)+' · '+item.name+' ×'+item.count,item.key));
    list.value=record.bagKey||'';
  }
  const item=bag?.items.find(x=>x.key===record.bagKey);
  const busy=record.busy||record.battleReading||record.actionWaiting;
  get('read-bag').disabled=busy;
  list.disabled=busy||!bag?.items.length;
  get('use-bag').disabled=busy||!item;
  get('bag-detail').textContent=item?[item.description,item.bound?'Khóa giao dịch':'',item.locked?'Đã khóa vật phẩm':''].filter(Boolean).join(' · '):bag?bag.items.length+' ô có vật phẩm':'';
}
get('read-bag').onclick=()=>run('bag');
get('bag-list').onchange=event=>{const record=active();record.bagKey=event.target.value;renderBag(record);};
get('use-bag').onclick=()=>run('useBagItem',{key:active().bagKey});
get('read-settings').addEventListener('click',()=>run('settings'));
get('revive-village').addEventListener('click',()=>run('reviveVillage'));
get('game-settings').addEventListener('change',event=>{
  const input=event.target;
  if(input.dataset.pref)run('setPreference',{name:input.dataset.pref,enabled:input.checked});
});
get('read-battle').addEventListener('click',readBattle);
get('attack-on').addEventListener('click',()=>run('setAttack',{enabled:true}));
get('attack-off').addEventListener('click',()=>run('setAttack',{enabled:false}));
get('attack-mode').addEventListener('change',()=> { get('apply-attack-mode').disabled=get('attack-mode').value===''; });
get('attack-mode').addEventListener('change',()=>{const record=active();if(!record)return;record.attackModeChoice=get('attack-mode').value===''?null:Number(get('attack-mode').value);record.attackModeKey=record.battle?.modes?.find(row=>row.id===record.attackModeChoice)?.key||'';});
get('apply-attack-mode').addEventListener('click',()=> { const mode=get('attack-mode').value; if(mode!=='') run('setAttackMode',{mode:Number(mode)}); });
get('hide').addEventListener('click', () => { hidden = !hidden; render(); });
get('combat-toggle').addEventListener('change', event => {
  const record = active();
  record.combat = event.target.checked;
  get('combat').hidden = !record.combat;
});
get('map-filter').addEventListener('input', () => renderMaps(active()));
get('destination-npcs').addEventListener('change', event => {
  const record = active();
  record.scope = event.target.checked;
  clearNpc(record);
  render();
});
for (const id of ['hud','stats','journal']) get(id).addEventListener('click', () => run(id));
get('atlas-home').onclick=()=>centerAtlas(active());
get('atlas-in').onclick=()=>atlas?.zoom(1.3);
get('atlas-out').onclick=()=>atlas?.zoom(1/1.3);
get('atlas-fit').onclick=()=>atlas?.fit();
get('walk-exit').onclick=()=>run('walkExit',{map:active().destination});
get('local-zones').onclick=()=>run('localZones');
get('local-zone').onchange=()=>renderTravel(active());
get('local-change').onclick=()=>run('localChange',{mapId:active().local?.id,zone:Number(get('local-zone').value)});
get('read-zones').addEventListener('click', () => run('zones', {map:active().destination}));
get('travel').addEventListener('click', () => run('travel', {map:active().destination, zone:active().zone}));
for (const [id, action] of [['visit','visit'],['scan-npc','scanNpc'],['accept','accept']]) {
  get(id).addEventListener('click', () => {
    const record = active();
    run(action, {map:selectedNpcMap(record),npc:record.npc,name:record.npcQuest,zone:record.zone});
  });
}
for (const [id, action] of [['detail','quest'],['guide','guide'],['return','return']]) {
  get(id).addEventListener('click', () => {
    const quest = chosenQuest(active());
    if (quest) run(action, {name:quest.name,category:quest.category});
  });
}

async function readMap(force=false) {
  const record=active(),id=chosen;
  if(!record||record.busy||record.battleReading||record.mapReading||record.weaponReading||record.characterRequest||hidden||document.hidden)return;
  if(!force&&!get('map-auto').checked){miniMap.render(record);return;}
  record.mapReading=true;if(chosen===id)miniMap.render(record);
  try {
    const query=record.minimap?{terrainKey:record.minimap.terrainKey,terrainVersion:record.minimap.terrainVersion}:{};
    const request=chrome.runtime.sendMessage({type:'control',id,action:'minimap',query});record.mapReadPromise=request;
    const reply=await request;
    if(reply?.error||!reply?.result?.minimap)throw Error(reply?.error||'Không đọc được mini map.');
    const map=reply.result.minimap,previous=record.minimap;
    if(!map.terrain){if(previous?.terrainKey!==map.terrainKey||!previous.terrain)throw Error('Chưa nhận đủ địa hình bản đồ. Hãy cập nhật lại.');map.terrain=previous.terrain;}
    const changed=!previous||previous.mapId!==map.mapId||previous.shard!==map.shard||previous.width!==map.width||previous.height!==map.height;
    if(changed){record.mapSelection=null;record.mapView=miniMap.defaultView(map);record.mapMotion=null;}
    else if(previous.terrainKey!==map.terrainKey)record.mapSelection=null;
    record.minimap=map;record.mapError='';
    if(changed && chosen===id) renderTravel(record);
  } catch(error) { record.mapError=error.message; }
  finally { record.mapReading=false;record.mapReadPromise=null;if(chosen===id)miniMap.render(record); }
}
function updateWeapons(record,data){
  record.weaponData={...record.weaponData,...data};record.weaponReadError='';
  if(data.cycle?.running){record.weaponKeys=[...(data.cycle.keys||[])];record.weaponSeconds=String(data.cycle.seconds);}
}
async function readWeapons(){
  const record=active(),id=chosen;
  if(!record||record.busy||record.actionWaiting||record.battleReading||record.mapReading||record.weaponReading||record.characterRequest||hidden||document.hidden)return;
  record.weaponReading=true;
  try {
    record.weaponReadPromise=chrome.runtime.sendMessage({type:'control',id,action:'weapons'});
    const reply=await record.weaponReadPromise;
    if(reply?.error||!reply?.result?.weaponData)throw Error(reply?.error||'Chưa đọc được dữ liệu vũ khí.');
    updateWeapons(record,reply.result.weaponData);
  }catch(error){record.weaponReadError=error.message;}
  finally{record.weaponReadPromise=null;record.weaponReading=false;if(chosen===id){weaponPanel.render(record);get('weapon-read-error').textContent=record.weaponReadError?'Chưa cập nhật vũ khí: '+record.weaponReadError:'';}}
}
async function readCharacter(){
  const record=active(),id=chosen;
  if(!record||record.busy||record.actionWaiting||record.characterRequest||record.weaponReading||record.mapReading||record.battleReading||hidden||document.hidden)return;
  if(document.activeElement?.matches?.('input[type=search],input[type=text],input[type=number],input[type=password],textarea'))return;
  const quest=chosenQuest(record);
  try{
    record.characterRequest=chrome.runtime.sendMessage({type:'control',id,action:'characterLive',
      query:{quest:quest?{name:quest.name,category:quest.category}:undefined}});
    const reply=await record.characterRequest;
    if(reply?.error||!reply?.result)throw Error(reply?.error||'Chưa đọc được thông tin nhân vật.');
    const data=reply.result;
    if(data.hud&&record.hud.map!==data.hud.map&&!record.scope)clearNpc(record);
    if(data.hud)record.hud=data.hud;
    if(data.stats){record.stats=data.stats;record.statsAt=data.readAt;}
    if(data.liveNpcs)record.liveNpcs=data.liveNpcs;
    if(data.quests){record.quests=data.quests;record.questAt=data.readAt;}
    if(!record.quests.some(item=>questKey(item)===record.questId)){record.questId='';record.quest=null;}
    else if(data.quest&&questKey(quest)===record.questId)record.quest=data.quest;
    if(data.bag){
      record.bag=data.bag;
      if(!data.bag.items.some(item=>item.key===record.bagKey))record.bagKey='';
    }
    if(data.settings)record.settings=data.settings;
    if(data.weaponData)updateWeapons(record,data.weaponData);
    record.liveAt=data.readAt;record.liveError=(data.liveErrors||[]).join(' · ');
  }catch(error){
    record.liveError=error.message;
  }finally{
    record.characterRequest=null;
    if(chosen===id)render();
  }
}
function watchLive(){
  if(!live)return;
  const queries={};for(const [id,record]of selection){const quest=chosenQuest(record),npc=record.npc&&(record.liveNpcs||[]).find(n=>n.name===record.npc)||catalog.npcs.find(n=>n.name===record.npc);
    record.liveMapPaused=!get('map-auto').checked;
    queries[id]={quests:Number.isInteger(quest?.id)?[quest.id]:[],npcs:Number.isInteger(npc?.id)?[npc.id]:[],map:!record.liveMapPaused};
  }live.watch(queries);
}
async function passiveRead(record,action,query,valid,apply){
  try{const reply=await chrome.runtime.sendMessage({type:'control',id:record.info.id,action,query});if(reply?.error||!reply?.result)throw Error(reply?.error||'Chưa nhận được dữ liệu.');if(valid()){apply(reply.result);record.prerequisiteError='';}}
  catch(error){if(valid())record.prerequisiteError=error.message;}
  finally{if(active()===record)render();}
}
function readDestination(record,name){
  if(!name)return;record.zone=0;record.zones=[];record.zoneMap='';
  return passiveRead(record,'zones',{map:name},()=>record.destination===name,data=>{record.zoneMap=data.zoneMap;record.zones=data.zones||[];record.zoneAt=data.readAt;if(data.quote)record.quote=data.quote;if(data.atlasInfo)record.atlasInfo=data.atlasInfo;});
}
function applyLive(record,data){
  if(data.hud&&record.hud.map!==data.hud.map&&!record.scope)clearNpc(record);
  if(data.hud)record.hud=data.hud;
  if(data.battle){record.battle=data.battle;record.battleError='';}else if(data.liveErrors?.battle)record.battleError=data.liveErrors.battle;
  if(data.stats){record.stats=data.stats;record.statsAt=data.readAt;}
  if(data.liveNpcs)record.liveNpcs=data.liveNpcs;
  if(data.quests){record.quests=data.quests;record.questAt=data.readAt;if(record.questId&&!chosenQuest(record)){record.questId='';record.quest=null;}}
  const quest=chosenQuest(record);if(quest)record.quest=data.questDetails?.[quest.id]||null;
  const npc=(record.liveNpcs||[]).find(n=>n.name===record.npc)||catalog.npcs.find(n=>n.name===record.npc);
  if(npc&&data.npcDetails?.[npc.id]){record.npcQuests=data.npcDetails[npc.id];if(!record.npcQuests.some(q=>q.name===record.npcQuest&&q.state==='available'))record.npcQuest='';}
  if(data.bag){record.bag=data.bag;if(!data.bag.items.some(row=>row.key===record.bagKey))record.bagKey='';}
  if(data.settings)record.settings=data.settings;
  if(data.weaponData)updateWeapons(record,data.weaponData);
  if(data.local)record.local=data.local;
  const shard=data.shardLists?.find(row=>catalog.mapIds[row.mapId]===record.destination);
  if(shard){record.zoneMap=record.destination;record.zones=shard.zones;record.zoneAt=shard.at;}
  if(data.minimap&&(get('map-auto').checked||!record.minimap)){
    const map={...data.minimap},previous=record.minimap;
    if(!map.terrain&&previous?.terrainKey===map.terrainKey&&previous.terrainVersion===map.terrainVersion)map.terrain=previous.terrain;
    if(map.terrain){
      const changed=!previous||previous.mapId!==map.mapId||previous.shard!==map.shard||previous.width!==map.width||previous.height!==map.height;
      if(changed){record.mapSelection=null;record.mapView=miniMap.defaultView(map);record.mapMotion=null;}else if(previous.terrainKey!==map.terrainKey)record.mapSelection=null;
      record.minimap=map;record.mapError='';
    }else record.mapError='Đang nhận địa hình của bản đồ mới…';
  }else if(data.liveErrors?.minimap)record.mapError=data.liveErrors.minimap;
  record.liveAt=data.readAt;record.liveConnected=true;record.liveError=Object.values(data.liveErrors||{}).join(' · ');
  if((record.liveMapId!==data.mapId||record.local?.id!==data.mapId)&&record.localRequestedMap!==data.mapId){
    record.localRequestedMap=data.mapId;record.liveMapId=data.mapId;const mapId=data.mapId;
    passiveRead(record,'localZones',{},()=>record.liveMapId===mapId,result=>{if(result.local)record.local=result.local;});
  }
  record.liveMapId=data.mapId;
  bossPanel.ingest(record,data);
}
let renderScheduled=false;
function scheduleLiveRender(){if(renderScheduled)return;renderScheduled=true;queueMicrotask(()=>{renderScheduled=false;render();});}
function receiveLive(message){
  if(message.type==='unity-status'){if(message.status)get('unity-update-status').textContent=message.status.message;return;}
  if(message.type==='sessions'){syncSessions(message.sessions).catch(()=>{});return;}
  if(message.type==='stream-error'){for(const record of selection.values()){record.liveConnected=false;record.liveError=message.error;bossPanel.setDisconnected(record);}scheduleLiveRender();return;}
  const record=selection.get(message.id);if(!record)return;
  if(message.type==='status'){
    record.liveConnected=message.state==='ready';record.liveError=message.state==='error'?message.message:'';
    if(message.state!=='ready'){bossPanel.setDisconnected(record);if(record.battle)record.battleError=message.message;if(record.minimap)record.mapError=message.message;}
    scheduleLiveRender();
  }else if(message.type==='snapshot'){
    if(record.busy||message.revision<(record.liveRevision||0))return;
    record.liveRevision=message.revision;applyLive(record,message.data);if(active()===record)scheduleLiveRender();
  }
}
live=new LiveClient(chrome.runtime,receiveLive,state=>{if(state==='disconnected')for(const record of selection.values()){record.liveConnected=false;record.liveRevision=0;record.liveError='Kết nối với tiện ích bị ngắt, đang kết nối lại…';bossPanel.setDisconnected(record);}scheduleLiveRender();});
get('live-reconnect').addEventListener('click',()=>{const record=active();if(record){record.liveRevision=0;record.localRequestedMap=null;live.refresh(chosen);}});
get('map-auto').addEventListener('change',()=>{watchLive();if(get('map-auto').checked&&active())live.refresh(chosen);});
window.addEventListener('pagehide',()=>live.close(),{once:true});
syncSessions().then(watchLive).catch(()=>{});
chrome.runtime.sendMessage({type:'wiki'}).then(result=>{if(!result?.catalog)return;Object.assign(catalog,result.catalog);wikiQuests=result.quests;bossPanel.syncCatalog(catalog);render();}).catch(()=>{});
document.addEventListener('visibilitychange',()=>{if(!document.hidden)render();});
