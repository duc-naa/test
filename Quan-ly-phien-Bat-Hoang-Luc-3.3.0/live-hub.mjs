import {parseShardState,unpackFrames} from './protocol.mjs';

const bindingName='__sessionManagerLiveV1';
export function installPageSignals(){
  const page=new URL(location.href);if(page.origin!=='https://bathoangluc.online'||page.pathname!=='/play/'||page.searchParams.has('offline'))return;
  const key=Symbol.for('session-manager.live-signals');
  globalThis[key]?.dispose?.();
  const notify=event=>{if(event&&event.isTrusted===false)return;try{globalThis.__sessionManagerLiveV1('changed');}catch{}};
  const types=['pointerup','keyup','change','load','visibilitychange'];
  for(const type of types)globalThis.addEventListener(type,notify,true);
  globalThis[key]={dispose(){for(const type of types)globalThis.removeEventListener(type,notify,true);delete globalThis[key];}};
}
const signalScript='('+installPageSignals.toString()+')()';
export const liveSignature=data=>JSON.stringify(data,(key,value)=>['at','readAt'].includes(key)?undefined:key==='terrain'?Boolean(value):value);
const safePost=(port,message)=>{try{port.postMessage(message);}catch{}};
const ids=values=>[...new Set((values||[]).filter(n=>Number.isSafeInteger(n)&&n>=0))].slice(0,8);
export class LiveHub{
  constructor({chrome,readSessions,snapshot,read,retain,release,configure,now=Date.now,setTimer=(...args)=>setTimeout(...args),clearTimer=id=>clearTimeout(id)}){
    Object.assign(this,{chrome,readSessions,snapshot,read,retain,release,configure,now,setTimer,clearTimer});
    this.ports=new Map();this.entries=new Map();this.syncTail=Promise.resolve();
    chrome.debugger.onEvent.addListener((source,method,params)=>this.onEvent(source,method,params));
    chrome.debugger.onDetach.addListener(source=>{const entry=this.entries.get(source.tabId);if(entry&&!entry.closed&&!entry.paused){entry.paused=true;this.status(entry,'error','Kết nối trực tiếp bị ngắt. Đóng DevTools của tab game rồi bấm kết nối lại.');}});
    chrome.storage.onChanged.addListener((changes,area)=>{if(area!=='session')return;if(changes.sessions)this.sync();if(changes.unityUpdateStatus)for(const port of this.ports.keys())safePost(port,{type:'unity-status',status:changes.unityUpdateStatus.newValue});});
    chrome.tabs.onUpdated.addListener((id,change)=>{const entry=this.entries.get(id);if(!entry)return;if(change.discarded||change.frozen){entry.paused=true;this.status(entry,'error','Chrome đang tạm dừng tab game.');}else if(change.status==='complete'||change.frozen===false)this.restart(entry);});
  }
  connect(port){
    this.ports.set(port,{queries:{},terrain:new Map(),ready:false});
    port.onMessage.addListener(message=>{
      const state=this.ports.get(port);if(!state)return;
      if(message?.type==='watch'){
        const next={};for(const [id,q]of Object.entries(message.queries||{}).slice(0,100))if(/^\d+$/.test(id)&&q&&typeof q==='object')next[id]={quests:ids(q.quests),npcs:ids(q.npcs),map:q.map!==false};
        const changed=JSON.stringify(next)!==JSON.stringify(state.queries);state.queries=next;
        if(changed)for(const entry of this.entries.values())this.invalidate(entry.id);
        this.sync();
      }else if(message?.type==='refresh'&&Number.isInteger(message.id)){
        const entry=this.entries.get(message.id);if(entry){entry.signature='';state.terrain.delete(entry.id);if(entry.paused||entry.networkClosed){entry.networkClosed=false;this.restart(entry);}else this.invalidate(entry.id);}
      }
    });
    port.onDisconnect.addListener(()=>{this.ports.delete(port);this.sync();});
    this.sync();
  }
  sync(){
    this.syncTail=this.syncTail.catch(()=>{}).then(async()=>{
      const sessions=this.ports.size?await this.readSessions():[],present=new Set(sessions.map(s=>s.id));
      if(this.ports.size){const list=await this.snapshot();for(const [port,state]of this.ports){safePost(port,{type:'sessions',sessions:list});state.ready=true;}}
      for(const [id,entry]of this.entries)if(!present.has(id)){this.entries.delete(id);await this.close(entry);}
      for(const info of sessions){
        if(['pending','selecting','entering'].includes(info.login))continue;
        let entry=this.entries.get(info.id);
        if(!entry){entry={id:info.id,closed:false,busy:false,dirty:false,paused:false,lastStart:-Infinity,signature:'',revision:0,shards:new Map()};this.entries.set(info.id,entry);this.restart(entry);}
        for(const [port,state]of this.ports)if(entry.cache&&!state.terrain.has(entry.id))this.publish(entry,port,entry.cache);
      }
    }).catch(error=>{for(const port of this.ports.keys())safePost(port,{type:'stream-error',error:error.message});});
    return this.syncTail;
  }
  async restart(entry){
    if(entry.closed||entry.starting)return;entry.starting=true;entry.paused=false;entry.signature='';let finish;entry.started=new Promise(resolve=>finish=resolve);this.status(entry,'connecting','Đang kết nối trực tiếp với tab game…');
    this.retain(entry.id);
    try{
      await this.configure(entry.id,async send=>{
        const location=await send('Runtime.evaluate',{expression:'location.href',returnByValue:true}),page=new URL(location.result?.value||'about:blank');
        if(page.origin!=='https://bathoangluc.online'||page.pathname!=='/play/'||page.searchParams.has('offline'))throw Error('Tab chưa ở đúng trang game trực tuyến.');
        await send('Page.enable');await send('Network.enable');await send('Runtime.enable');await send('Emulation.setFocusEmulationEnabled',{enabled:true});
        await send('Runtime.addBinding',{name:bindingName});
        if(!entry.scriptId)entry.scriptId=(await send('Page.addScriptToEvaluateOnNewDocument',{source:signalScript})).identifier;
        await send('Runtime.evaluate',{expression:signalScript});
      });
      if(!entry.closed)this.invalidate(entry.id);
    }catch(error){entry.paused=true;this.status(entry,'error',error.message);await this.release(entry.id);}
    finally{entry.starting=false;finish();}
  }
  status(entry,state,message){if(entry.closed)return;const signature=state+':'+message;if(entry.status===signature)return;entry.status=signature;for(const port of this.ports.keys())safePost(port,{type:'status',id:entry.id,state,message});}
  invalidate(id,force=false){
    const entry=this.entries.get(id);if(!entry||entry.closed||entry.paused)return;
    if(force)entry.signature='';
    entry.dirty=true;if(entry.busy||entry.timer)return;
    // Coalesce event bursts; there is no repeating timer or background game polling.
    entry.timer=this.setTimer(()=>{entry.timer=null;this.capture(entry);},Math.max(40,250-(this.now()-entry.lastStart)));
  }
  async capture(entry){
    if(entry.closed||entry.paused||entry.busy||entry.networkClosed)return;entry.busy=true;entry.dirty=false;entry.lastStart=this.now();let finish;entry.captureDone=new Promise(resolve=>finish=resolve);
    const generation=entry.generation;
    try{
      const queries=[...this.ports.values()].map(s=>s.queries[entry.id]).filter(Boolean);
      const data=await this.read(entry.id,'realtime',{quests:ids(queries.flatMap(q=>q.quests)),npcs:ids(queries.flatMap(q=>q.npcs)),includeMap:queries.length===0||queries.some(q=>q.map),minimap:entry.cache?.minimap?.terrain?{terrainKey:entry.cache.minimap.terrainKey,terrainVersion:entry.cache.minimap.terrainVersion}:{}});
      if(entry.closed||entry.networkClosed||entry.generation!==generation)return;
      if(data.minimap&&!data.minimap.terrain){const old=entry.cache?.minimap;if(old?.terrainKey===data.minimap.terrainKey&&old.terrainVersion===data.minimap.terrainVersion)data.minimap.terrain=old.terrain;}
      const local=entry.shards.get(data.mapId);if(local)data.local={id:data.mapId,name:data.hud.map,shard:data.shard,rows:local.zones};
      data.shardLists=[...entry.shards.values()];
      const signature=liveSignature(data);entry.cache=data;
      this.status(entry,'ready','Đã kết nối trực tiếp với game.');
      if(signature!==entry.signature){entry.signature=signature;entry.revision++;for(const port of this.ports.keys())this.publish(entry,port,data);}
    }catch(error){entry.signature='';this.status(entry,'error',error.message);}
    finally{entry.busy=false;finish();if(entry.dirty&&!entry.closed)this.invalidate(entry.id);}
  }
  publish(entry,port,data){
    const state=this.ports.get(port);if(!state?.ready)return;
    let payload=data;
    if(data.minimap?.terrain){const key=data.minimap.terrainKey+':'+data.minimap.terrainVersion;
      if(state.terrain.get(entry.id)===key){const {terrain,...map}=data.minimap;payload={...data,minimap:map};}else state.terrain.set(entry.id,key);
    }else if(!state.terrain.has(entry.id))state.terrain.set(entry.id,'pending');
    safePost(port,{type:'snapshot',id:entry.id,revision:entry.revision,data:payload});
  }
  onEvent(source,method,params){
    const entry=this.entries.get(source.tabId);if(!entry||entry.closed||entry.paused)return;
    if(method==='Runtime.bindingCalled'&&params?.name===bindingName){this.invalidate(entry.id);return;}
    if(method==='Page.frameNavigated'&&!params?.frame?.parentId){entry.generation=(entry.generation||0)+1;entry.networkClosed=false;entry.cache=null;entry.shards.clear();entry.signature='';for(const state of this.ports.values())state.terrain.delete(entry.id);this.status(entry,'connecting','Tab game đang tải lại…');this.invalidate(entry.id);return;}
    if(method==='Network.webSocketCreated'){entry.networkClosed=false;this.invalidate(entry.id);return;}
    if(method==='Network.webSocketClosed'||method==='Network.webSocketFrameError'){entry.networkClosed=true;entry.signature='';this.status(entry,'error','Kết nối mạng của game đã ngắt.');return;}
    if(method==='Network.webSocketFrameReceived'){
      entry.networkClosed=false;
      if(params?.response?.opcode===2){try{
        const bytes=Uint8Array.from(atob(params.response.payloadData),c=>c.charCodeAt(0));
        for(const frame of unpackFrames(bytes)){const shard=parseShardState(frame);if(shard)entry.shards.set(shard.mapId,{mapId:shard.mapId,at:shard.at,zones:shard.rows.map(row=>({zone:row.shard+1,population:[row.players,shard.hardCap],state:row.flags&1?'Đóng':row.players>=shard.hardCap?'Đầy':row.players>=shard.softCap?'Đông':'Còn chỗ',note:[row.shard>=shard.total?'Khu ưu tiên':'',row.mates?row.mates+' đồng đội':'',row.flags&4?'Có boss':'',row.flags&8?'Có sự kiện':''].filter(Boolean).join(' · '),available:!(row.flags&1)&&row.players<shard.hardCap&&(row.shard<shard.total||row.shard===shard.priority)}))});}
      }catch{/* Unrelated frame; never interpret failed binary decoding as valid state. */}}
      this.invalidate(entry.id);
    }else if(method==='Page.domContentEventFired')this.configure(entry.id,send=>send('Runtime.evaluate',{expression:signalScript})).then(()=>this.invalidate(entry.id)).catch(()=>{});
    else if(method==='Network.webSocketFrameSent')this.invalidate(entry.id);
  }
  async close(entry){
    entry.closed=true;if(entry.timer)this.clearTimer(entry.timer);await entry.started;await entry.captureDone;
    const send=(method,params={})=>this.chrome.debugger.sendCommand({tabId:entry.id},method,params).catch(()=>{});
    await send('Runtime.evaluate',{expression:"globalThis[Symbol.for('session-manager.live-signals')]?.dispose?.()"});
    if(entry.scriptId)await send('Page.removeScriptToEvaluateOnNewDocument',{identifier:entry.scriptId});
    await send('Runtime.removeBinding',{name:bindingName});await send('Emulation.setFocusEmulationEnabled',{enabled:false});await this.release(entry.id);
  }
}
