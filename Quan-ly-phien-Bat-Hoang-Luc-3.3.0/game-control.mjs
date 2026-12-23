import { bossPayload } from './boss-data.mjs';
import { catalog } from './catalog.mjs';
import { withGameTab,configureGameTab } from './game-login.mjs';
import { nativeGame } from './native-game.mjs';
import { requestShardState } from './protocol.mjs';
import { wikiDirectory } from './wiki-data.mjs';

const pause = ms => new Promise(resolve => setTimeout(resolve,ms));
const categories = ['Chính tuyến','Vùng','Hằng ngày','Hằng tuần','Ẩn','Kỳ ngộ'];
const statuses = ['locked','available','active','complete','returned','returned'];

function mapId(name) {
  const entry = Object.entries(catalog.mapIds || {}).find(([,label]) => label === name);
  if (!entry) throw Error('Chưa có mã bản đồ đã chọn.');
  return Number(entry[0]);
}

async function current(send) {
  const state = await nativeGame(send,'snapshot');
  return {
    state,
    hud:{name:state.name,map:state.mapName || catalog.mapIds[state.mapId],zone:'Khu ' + (state.shard+1),
      coins:String(state.gold),x:state.x,y:state.y,at:Date.now()}
  };
}

function questView(quest) {
  return {
    id:quest.id,name:quest.name,category:categories[quest.kind] || 'Khác',
    description:typeof quest.description==='string'?quest.description:'',
    giver:catalog.npcs.find(npc=>npc.id===quest.giver)?.name||'',
    state:statuses[quest.status] || 'locked',
    lines:quest.steps.map(step => step.text + ' · ' + step.current + ' / ' + step.count + (step.done ? ' · Đã đạt' : '')),
    progress:quest.steps.length === 1 ? [quest.steps[0].current,quest.steps[0].count] : null,
    npc:catalog.npcs.find(npc => npc.id === quest.turnIn)?.name || '',
    map:quest.spot ? catalog.mapIds[quest.spot.mapId] || '' : '',
    blocker:quest.blocker
  };
}

async function chosenQuest(send,query) {
  const quests = await nativeGame(send,'journal');
  const matches = quests.filter(quest => quest.name === query.name && categories[quest.kind] === query.category);
  if (matches.length !== 1) throw Error('Nhiệm vụ đã chọn không còn trong nhật ký hiện tại.');
  return nativeGame(send,'quest',{questId:matches[0].id});
}

async function chosenNpc(send,query) {
  const matches = catalog.npcs.filter(npc => npc.name === query.npc && Number.isInteger(npc.id));
  if (matches.length !== 1) {
    const live = (await nativeGame(send,'npcs')).filter(npc => npc.name===query.npc);
    if (live.length===1) return live[0];
    throw Error('Chưa xác định được mã NPC đã chọn.');
  }
  return matches[0];
}

async function waitFor(send,condition,timeout=20000) {
  const deadline = Date.now()+timeout;
  while (Date.now()<deadline) {
    const state = await nativeGame(send,'snapshot');
    if (await condition(state)) return state;
    await pause(400);
  }
  throw Error('Đã gửi lệnh nhưng game chưa xác nhận hoàn tất. Hãy đọc lại trạng thái phiên.');
}

async function zonesFor(tabId,send,name,id = mapId(name)) {
  const data = await requestShardState(tabId,send,id,async () => {
    const result = await nativeGame(send,'peekShards',{mapId:id});
    if (!result.sent) throw Error('Game chưa chấp nhận đọc khu cho bản đồ này.');
  });
  return {
    zoneMap:name,readAt:data.at,
    zones:data.rows.map(row => ({
      zone:row.shard+1,population:[row.players,data.hardCap],
      state:row.flags & 1 ? 'Đóng' : row.players>=data.hardCap ? 'Đầy' : row.players>=data.softCap ? 'Đông' : 'Còn chỗ',
      note:[row.shard>=data.total ? 'Khu ưu tiên' : '',row.mates ? row.mates+' đồng đội' : '',row.flags & 4 ? 'Có boss' : '',row.flags & 8 ? 'Có sự kiện' : ''].filter(Boolean).join(' · '),
      available:!(row.flags & 1) && row.players<data.hardCap && (row.shard<data.total || row.shard===data.priority)
    })),
    feedback:'Đã đọc danh sách khu trực tiếp từ máy chủ.'
  };
}

async function travel(tabId,send,query) {
  const id = mapId(query.map), before = await nativeGame(send,'snapshot');
  const shard = query.zone ? Number(query.zone)-1 : -1;
  if (!Number.isInteger(shard) || shard < -1 || shard>199) throw Error('Khu được chọn không hợp lệ.');
  if (shard>=0) {
    const list = await zonesFor(tabId,send,query.map);
    if (!list.zones.some(zone => zone.zone===shard+1 && zone.available)) throw Error('Khu đã đầy hoặc đang đóng.');
  }
  let result,quotedCost=null;
  if (before.mapName===query.map) {
    if (shard<0 || before.shard===shard) return {hud:(await current(send)).hud,feedback:'Nhân vật đang ở đích đã chọn.'};
    result = await nativeGame(send,'changeShard',{shard});
  } else {
    const info = await nativeGame(send,'travelInfo',{mapId:id});
    if (info.blocker) throw Error(info.blocker);
    if (!Number.isSafeInteger(info.cost) || info.cost<0) throw Error('Phí dịch chuyển chưa hợp lệ.');
    if (info.cost>0) {
      const balance=(await nativeGame(send,'snapshot')).gold;
      const valid=typeof balance==='number'&&Number.isSafeInteger(balance)&&balance>=0||typeof balance==='string'&&/^\d+$/.test(balance);
      if (!valid) throw Error('Chưa đọc được số linh thạch hiện tại. Hãy đọc lại trạng thái phiên.');
      if (BigInt(balance)<BigInt(info.cost)) throw Error('Không đủ linh thạch. Phí dịch chuyển là '+new Intl.NumberFormat('vi-VN').format(info.cost)+' linh thạch.');
    }
    quotedCost=info.cost;
    result = await nativeGame(send,'travel',{mapId:id,shard});
  }
  if (!result.sent) throw Error('Game chưa chấp nhận yêu cầu dịch chuyển hoặc đổi khu.');
  await waitFor(send,state => !state.changingMap && state.mapName===query.map && (shard<0 || state.shard===shard));
  const fee=quotedCost===null?'':quotedCost===0?' Miễn phí theo mức game báo.':' Phí game báo: '+new Intl.NumberFormat('vi-VN').format(quotedCost)+' linh thạch.';
  return {hud:(await current(send)).hud,feedback:'Đã xác nhận đến '+query.map+(shard>=0 ? ', Khu '+(shard+1) : '')+'.'+fee};
}

async function visit(tabId,send,query,npc) {
  const before = await nativeGame(send,'snapshot');
  if (query.map && before.mapName!==query.map) await travel(tabId,send,query);
  if (!(await nativeGame(send,'npcWithin',{npcType:npc.id})).near) {
    const result = await nativeGame(send,'visit',{npcType:npc.id});
    if (!result.sent) throw Error(result.blocker || 'Game chưa tìm được đường đến NPC.');
    await waitFor(send,async () => (await nativeGame(send,'npcWithin',{npcType:npc.id})).near,45000);
  }
  await nativeGame(send,'talk',{npcType:npc.id});
  await waitFor(send,state => state.talking===npc.id);
  return {hud:{...(await current(send)).hud,landmark:npc.name},feedback:'Đã đến và mở hội thoại với '+npc.name+'.'};
}

async function perform(tabId,send,action,query) {
  if(action==='realtime'){
    const requests=['snapshot','bosses','battle','npcs','statRows','journal','bag','settings','weapons',...(query.includeMap===false?[]:['minimap'])].map(command=>({key:command,command,query:command==='minimap'?query.minimap||{}:{}}));
    for(const id of query.quests||[])if(Number.isSafeInteger(id)&&id>0)requests.push({key:'quest:'+id,command:'quest',query:{questId:id}});
    for(const id of query.npcs||[])if(Number.isSafeInteger(id)&&id>=0)requests.push({key:'npc:'+id,command:'npcQuests',query:{npcType:id}});
    const batch=await nativeGame(send,'readBatch',{requests}),state=batch.snapshot?.value;
    if(!state)throw Error(batch.snapshot?.error||'Chưa đọc được trạng thái game.');
    const errors=Object.fromEntries(Object.entries(batch).filter(([,v])=>v.error).map(([key,v])=>[key,v.error]));
    const result={readAt:Date.now(),liveErrors:errors,mapId:state.mapId,shard:state.shard,playerRank:state.rank,playerRankName:state.rankName,
      hud:{name:state.name,map:state.mapName||catalog.mapIds[state.mapId],zone:'Khu '+(state.shard+1),coins:String(state.gold),x:state.x,y:state.y,at:Date.now()},questDetails:{},npcDetails:{}};
    if(batch.bosses?.value){try{Object.assign(result,bossPayload(batch.bosses.value));}catch(error){result.liveErrors.bosses=error.message;}}
    if(batch.battle?.value)result.battle=batch.battle.value;
    if(batch.npcs?.value)result.liveNpcs=batch.npcs.value.map(npc=>({...npc,role:catalog.npcs.find(row=>row.id===npc.id)?.role||npc.role||''}));
    if(batch.statRows?.value){const rows=batch.statRows.value,field=label=>rows.find(row=>row.label===label)?.value||'';result.stats={name:state.name,level:String(state.rank),rank:state.rankName,exp:String(state.tuvi),coins:String(state.gold),hp:state.hp+' / '+state.maxHp,mp:state.mp+' / '+state.maxMp,power:field('Chiến lực'),attack:field('Công'),defense:field('Thủ'),crit:field('Chí mạng'),dodge:field('Né'),rows};}
    if(batch.journal?.value)result.quests=batch.journal.value.map(questView);
    for(const [key,target]of [['bag','bag'],['settings','settings'],['weapons','weaponData'],['minimap','minimap']])if(batch[key]?.value)result[target]=batch[key].value;
    for(const [key,value]of Object.entries(batch))if(value.value&&key.startsWith('quest:'))result.questDetails[key.slice(6)]=questView(value.value);else if(value.value&&key.startsWith('npc:'))result.npcDetails[key.slice(4)]=value.value.map(q=>({...questView(q),blocker:q.blocker}));
    return result;
  }
  if(['weapons','weaponStart','weaponStop'].includes(action))return {
    weaponData:await nativeGame(send,action,query),
    feedback:action==='weaponStart'?'Đã bắt đầu đổi vũ khí luân phiên.':action==='weaponStop'?'Đã dừng đổi vũ khí.':'Đã đọc vũ khí và chỉ số.'
  };
  if(action==='characterLive'){
    const before=await nativeGame(send,'snapshot'),result={liveErrors:[]};
    for(const part of ['hud','stats','journal','bag','settings','weapons']){
      try{
        const data=await perform(tabId,send,part,{});
        delete data.feedback;
        Object.assign(result,data);
      }catch(error){result.liveErrors.push(part+': '+error.message);}

    }
    if(query.quest){
      try{Object.assign(result,await perform(tabId,send,'quest',query.quest));}
      catch(error){result.liveErrors.push(error.message);}
    }
    const after=await nativeGame(send,'snapshot');
    if(before.mapId!==after.mapId||before.shard!==after.shard||before.changingMap||after.changingMap)
      throw Error('Nhân vật đang chuyển map. Bảng sẽ tự đọc lại.');
    result.readAt=Date.now();
    return result;
  }
  if(action==='walkExit'){
    const target=mapId(query.map),map=await nativeGame(send,'minimap');
    const exit=map.points.find(p=>p.kind==='exit'&&p.toMap===target);
    if(!exit)throw Error('Map hiện tại chưa có cửa đi trực tiếp tới đích này.');
    await nativeGame(send,'mapMove',{mapId:map.mapId,shard:map.shard,terrainKey:map.terrainKey,
      tileX:Math.floor(exit.x/map.tileSize),tileY:Math.floor(exit.y/map.tileSize),pauseAttack:true});
    await waitFor(send,s=>!s.changingMap&&s.mapId===target,60000);
    return {hud:(await current(send)).hud,feedback:'Đã xác nhận đi qua cửa tới '+query.map+'.'};
  }
  if (action==='bossNavigate') {
    const targetMapName = query.map || (Number.isInteger(query.mapId) ? catalog.mapIds[query.mapId] : '');
    if (!targetMapName) throw Error('Chưa xác định được bản đồ của boss.');
    const zone = Number(query.zone);
    if (!Number.isInteger(zone) || zone < 1 || zone > 200) throw Error('Boss chưa công bố khu hoặc khu đích không hợp lệ.');
    // Boss travel ends at the selected map/khu. Do not move, target or toggle attack.
    return travel(tabId, send, { map: targetMapName, zone });
  }
  if (action==='bag')return {bag:await nativeGame(send,'bag'),feedback:'Đã đọc hành trang.'};
  if (action==='useBagItem'){
    await nativeGame(send,'useBagItem',{key:query.key});
    await pause(450);
    const bag=await nativeGame(send,'bag');
    return {bag,feedback:bag.items.some(item=>item.key===query.key)
      ? 'Đã gửi thao tác. Số lượng chưa đổi. Món này có thể cần điều kiện hoặc lựa chọn trong game.'
      : 'Đã gửi thao tác và đọc lại hành trang.'};
  }
  if (action==='settings' || action==='setPreference') return {
    settings:await nativeGame(send,action,query),
    feedback:action==='settings'?'Đã đọc cài đặt của game.':'Game đã xác nhận cài đặt.'
  };
  if (action==='reviveVillage') {
    await nativeGame(send,'reviveVillage');
    for(let attempt=0;attempt<12;attempt++){
      await pause(500);
      const battle=await nativeGame(send,'battle');
      if(!battle.dead && !battle.changingMap) return {battle,feedback:'Đã xác nhận nhân vật sống lại.'};
    }
    throw Error('Đã gửi yêu cầu hồi sinh. Game chưa xác nhận nhân vật sống lại.');
  }
  if (action==='minimap') return {minimap:await nativeGame(send,'minimap',query)};
  if (['mapMove','mapInteract','mapStop'].includes(action)) return nativeGame(send,action,query);
  if (['battle','setAttack','setAttackMode'].includes(action)){
    const battle=await nativeGame(send,action,query),applied=battle.appliedMode;
    return {battle,...applied?{feedback:'Game đã xác nhận '+applied.name+': '+(applied.selected?'đang bật.':'đang tắt.')}:{}};
  }
  if (action==='localZones' || action==='localChange') {
    const {state,hud} = await current(send);
    if (state.changingMap) throw Error('Nhân vật đang chuyển bản đồ.');
    const id = state.mapId;
    if (action==='localChange' && query.mapId!==id) throw Error('Nhân vật đã sang bản đồ khác. Hãy đọc lại danh sách khu.');
    const list = await zonesFor(tabId,send,hud.map,id);
    if (action==='localZones') return {hud,local:{id,name:hud.map,shard:state.shard,rows:list.zones},feedback:list.feedback};
    const shard = query.zone-1;
    if (!Number.isInteger(query.zone) || !list.zones.some(row=>row.zone===query.zone && row.available))
      throw Error('Khu đã đầy hoặc đang đóng. Hãy đọc lại danh sách khu.');
    const result = await nativeGame(send,'changeShard',{mapId:id,shard});
    if (!result.sent) throw Error('Game chưa chấp nhận đổi khu.');
    const arrived = await waitFor(send,s=>!s.changingMap && s.mapId===id && s.shard===shard);
    return {hud:{...hud,x:arrived.x,y:arrived.y,zone:'Khu '+query.zone,at:Date.now()},local:{id,name:hud.map,shard,rows:list.zones},feedback:'Đã đổi sang Khu '+query.zone+' · '+hud.map+'.'};
  }
  await wikiDirectory();
  if(action==='zones'){
    const id=mapId(query.map),{state,hud}=await current(send);
    const atlasInfo=await nativeGame(send,'atlasInfo',{ids:Object.keys(catalog.mapIds).map(Number)});
    const info=atlasInfo.find(row=>row.id===id);
    const quote={...info,from:state.mapId,map:query.map,cost:state.mapId===id?0:info.cost};
    const list=info.blocker&&state.mapId!==id?{zoneMap:query.map,zones:[],readAt:Date.now()}:await zonesFor(tabId,send,query.map);
    return {...list,hud,quote,atlasInfo,feedback:info.blocker||'Đã đọc phí và các khu của map đích.'};
  }
  if (action==='travel') return travel(tabId,send,query);
  if (action==='hud') {
    const data = await current(send), npcs = await nativeGame(send,'npcs');
    return {hud:data.hud,liveNpcs:npcs.map(npc => ({...npc,role:catalog.npcs.find(item => item.id===npc.id)?.role || ''}))};
  }
  if (action==='stats') {
    const data = await current(send), rows = await nativeGame(send,'statRows');
    const field = label => rows.find(row => row.label===label)?.value || '';
    return {hud:data.hud,stats:{
      name:data.state.name,level:String(data.state.rank),rank:data.state.rankName,exp:String(data.state.tuvi),coins:String(data.state.gold),
      hp:data.state.hp+' / '+data.state.maxHp,mp:data.state.mp+' / '+data.state.maxMp,
      power:field('Chiến lực'),attack:field('Công'),defense:field('Thủ'),crit:field('Chí mạng'),dodge:field('Né'),rows
    },readAt:Date.now(),feedback:'Đã đọc các chỉ số do game tính trực tiếp từ Unity.'};
  }
  if (action==='journal') {
    const quests = await nativeGame(send,'journal');
    return {quests:quests.map(questView),readAt:Date.now(),feedback:'Đã đọc nhật ký, tiến độ và trạng thái nhiệm vụ từ Unity.'};
  }
  if (['visit','scanNpc','accept'].includes(action)) {
    const npc = await chosenNpc(send,query);
    if (action==='visit') return visit(tabId,send,query,npc);
    const quests = await nativeGame(send,'npcQuests',{npcType:npc.id});
    if (action==='scanNpc') return {
      landmark:npc.name,npcQuests:quests.map(quest => ({...questView(quest),blocker:quest.blocker})),
      readAt:Date.now(),feedback:'Đã đọc các nhiệm vụ và điều kiện hiện tại của NPC.'
    };
    const matches = quests.filter(quest => quest.name===query.name && quest.status===1);
    if (matches.length!==1) throw Error(quests.find(quest => quest.name===query.name)?.blocker || 'Nhiệm vụ chưa ở trạng thái có thể nhận.');
    await visit(tabId,send,query,npc);
    const result = await nativeGame(send,'accept',{questId:matches[0].id});
    if (!result.sent) throw Error('Game chưa chấp nhận nhận nhiệm vụ.');
    for (let i=0;i<15;i++) {
      const quest = await nativeGame(send,'quest',{questId:matches[0].id});
      if (quest.status===2 || quest.status===3) return {
        quest:questView(quest),quests:(await nativeGame(send,'journal')).map(questView),
        npcQuests:(await nativeGame(send,'npcQuests',{npcType:npc.id})).map(questView),
        readAt:Date.now(),feedback:'Đã xác nhận nhận nhiệm vụ '+quest.name+'.'
      };
      await pause(400);
    }
    throw Error('Đã gửi nhận nhiệm vụ nhưng chưa có xác nhận từ game.');
  }
  const quest = await chosenQuest(send,query);
  if (action==='quest') return {quest:questView(quest),readAt:Date.now()};
  if (action==='guide') {
    if (![2,3].includes(quest.status)) throw Error('Nhiệm vụ chưa thể tìm đường.');
    await nativeGame(send,'guide',{questId:quest.id});
    return {quest:questView(quest),feedback:'Đã gọi bộ tìm đường của game cho nhiệm vụ đã chọn.'};
  }
  if (action==='return') {
    if (quest.status!==3 || !quest.complete) throw Error('Game chưa xác nhận nhiệm vụ đã hoàn thành.');
    const npc = catalog.npcs.find(npc => npc.id===quest.turnIn);
    if (!npc) throw Error('Chưa có tên NPC nhận trả nhiệm vụ.');
    const target = quest.spot && catalog.mapIds[quest.spot.mapId];
    if (!target) throw Error('Game chưa xác định được bản đồ trả nhiệm vụ.');
    const snapshot = await nativeGame(send,'snapshot');
    if (snapshot.mapName!==target) {
      const info = await nativeGame(send,'questTravelInfo',{questId:quest.id});
      if (info.offered && !info.blocker) {
        const result = await nativeGame(send,'questTravel',{questId:quest.id});
        if (!result.sent) throw Error('Game chưa chấp nhận dịch chuyển trả nhiệm vụ.');
        await waitFor(send,state => !state.changingMap && state.mapName===target,25000);
      } else await travel(tabId,send,{map:target});
    }
    await visit(tabId,send,{map:target},npc);
    const result = await nativeGame(send,'return',{questId:quest.id});
    if (!result.sent) throw Error('Game chưa chấp nhận trả nhiệm vụ.');
    for (let i=0;i<15;i++) {
      const updated = await nativeGame(send,'quest',{questId:quest.id});
      if ([4,5].includes(updated.status)) return {
        hud:{...(await current(send)).hud,landmark:npc.name},quests:(await nativeGame(send,'journal')).map(questView),
        readAt:Date.now(),feedback:'Đã xác nhận trả nhiệm vụ '+quest.name+'.'
      };
      await pause(400);
    }
    throw Error('Đã gửi trả nhiệm vụ nhưng chưa có xác nhận từ game.');
  }
  throw Error('Thao tác không hợp lệ.');
}

export function controlGame(tabId,action,query={}) {
  if(action==='realtime')return configureGameTab(tabId,send=>perform(tabId,send,action,query));
  if(['weapons','weaponStart','weaponStop'].includes(action))return withGameTab(tabId,send=>perform(tabId,send,action,query));
  if (!['realtime','characterLive','walkExit','bossNavigate','bag','useBagItem','settings','setPreference','reviveVillage','minimap','mapMove','mapInteract','mapStop','battle','setAttack','setAttackMode','hud','stats','journal','quest','localZones','localChange','zones','travel','visit','scanNpc','accept','guide','return'].includes(action)) throw Error('Thao tác không hợp lệ.');
  return withGameTab(tabId,send => perform(tabId,send,action,query));
}
