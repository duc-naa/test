import { nativeBindings } from './native-bindings.mjs';
import { unityUpdater } from './unity-updater.mjs';
// Bindings verified against official Unity metadata for the supported builds.
// Method tokens are resolved through the live IL2CPP code-generation modules.
export function nativeBridge(command, query = {}, versions) {
  const page = new URL(location.href);
  const servers = page.searchParams.getAll('server');
  if (page.origin !== 'https://bathoangluc.online' || page.pathname !== '/play/' || page.searchParams.has('offline')
    || servers.length>1 || (servers.length===1 && servers[0]!=='wss://bathoangluc.online/ws')) throw Error('Tab chưa ở đúng phiên game trực tuyến.');
  const module = window.efUnity?.Module;
  if (!module?.asm?.__indirect_function_table || !module.HEAPU32) throw Error('Unity chưa khởi động.');
  const build = performance.getEntriesByType('resource').filter(row => /\/Build\/[^/]+\/Web\.wasm/.test(row.name)).at(-1)?.name;
  const buildId = build?.match(/\/Build\/([^/]+)\//)?.[1];
  if (!buildId) throw Error('Chưa xác định được build Unity của tab này. Hãy tải lại tab game rồi thử lại.');
  const binding = versions?.[buildId];
  if (!binding || !binding.members?.['MonsterState.X'] || !binding.members?.['MonsterState.Y'] || ['readBatch','battle','setAttack','setAttackMode'].includes(command)&&(!binding.enums?.autoQuickPicks||!binding.methods['State:autoQuickApply']||!binding.methods['State:autoQuickLit']) || ['weapons','weaponStart','weaponStop','weaponStep'].includes(command)&&!binding.methods['State:417']) throw Error('UNITY_BUILD_UNSUPPORTED:'+buildId);
  if(command==='readBatch'){
    const allowed=new Set(['snapshot','battle','statRows','journal','bag','settings','weapons','minimap','bosses','npcs','quest','npcQuests']);
    if(!Array.isArray(query.requests)||query.requests.length>32||query.requests.some(r=>!allowed.has(r.command)||!/^\w[\w:]{0,60}$/.test(r.key)||r.key==='__proto__'))throw Error('Yêu cầu đọc trực tiếp không hợp lệ.');
    const result={};
    for(const request of query.requests){try{result[request.key]={value:nativeBridge(request.command,request.query||{},versions)};}catch(error){if(/^UNITY_BUILD_UNSUPPORTED:/.test(error.message))throw error;result[request.key]={error:error.message};}}
    return result;
  }
  const key = Symbol.for('session-manager.unity');
  let bridge = window[key];
  if (!bridge || bridge.module !== module || bridge.build !== buildId || !bridge.modules.has('Unity.TextMeshPro.dll')) {
    const h = module.HEAPU8, u = module.HEAPU32;
    const text = ptr => {
      if (!ptr || ptr >= h.length - 120) return '';
      let end = ptr;
      while (h[end] && end < ptr + 120) end++;
      return new TextDecoder().decode(h.subarray(ptr,end));
    };
    const labels = new Map([
      ['Emberfall.State.dll',[]],['Emberfall.UI.dll',[]],['Emberfall.Rules.dll',[]],['Emberfall.World.dll',[]],['Unity.TextMeshPro.dll',[]],
      ['GameSession',[]],['GameState',[]],['UiRoot',[]],['NpcState',[]],
      ['QuestDef',[]]
    ]);
    const initials = new Set([...labels.keys()].map(name => name.charCodeAt(0)));
    const prefixes = new Set([...labels.keys()].map(name => name.charCodeAt(0) | name.charCodeAt(1)<<8));
    for (let p = 0; p < h.length - 120; p++) {
      if (!initials.has(h[p])) continue;
      if (!prefixes.has(h[p] | h[p+1]<<8)) continue;
      // Only inspect ASCII strings at their start, including metadata strings.
      if (p && h[p-1] >= 65 && h[p-1] <= 122) continue;
      const label = text(p);
      if (labels.has(label)) labels.get(label).push(p);
    }
    const names = new Map();
    for (const [label,pointers] of labels) for (const pointer of pointers) names.set(pointer,label);
    const classes = new Map(), modules = new Map();
    for (let i = 2; i < u.length - 10; i++) {
      const label = names.get(u[i]);
      if (!label) continue;
      if (label.endsWith('.dll')) {
        const expected = binding.counts[label];
        if (u[i+1] === expected && u[i+2] > 0 && u[i+2] < h.length - expected * 4) modules.set(label,u[i+2]);
      } else if (text(u[i+1]).startsWith('Emberfall.')) classes.set(label,(i-2)*4);
    }
    if (!modules.has('Emberfall.State.dll') || !modules.has('Emberfall.UI.dll')) throw Error('Không nhận ra bảng hàm Unity.');
    const owners = new Set(classes.values()), fields = new Map();
    for (let i = 2; i < u.length - 3; i++) {
      if (!owners.has(u[i]) || (u[i+2] >>> 24) !== 4 || u[i+1] > 65536) continue;
      const name = text(u[i-2]);
      if (!name) continue;
      let group = fields.get(u[i]);
      if (!group) fields.set(u[i],group = new Map());
      group.set(name,{offset:u[i+1],type:u[i-1]});
    }
    const offset = (type,name) => {
      const field = fields.get(classes.get(type))?.get(name);
      if (!field) throw Error('Thiếu trường Unity ' + type + '.' + name);
      return field.offset;
    };
    const stateOffset = offset('GameSession','<State>k__BackingField');
    const sessionOffset = offset('UiRoot','session');
    let session = 0, root = 0;
    for (let i = 0; i < u.length - Math.max(stateOffset,sessionOffset)/4 - 2; i++) {
      if (u[i] === classes.get('GameSession') && u[i+1] === 0) {
        const state = u[i + stateOffset/4];
        if (state && u[state>>>2] === classes.get('GameState')) { session = i*4; break; }
      }
    }
    if (!session) throw Error('Chưa có phiên nhân vật trong Unity.');
    for (let i = 0; i < u.length - sessionOffset/4 - 2; i++) {
      if (u[i] === classes.get('UiRoot') && u[i+1] === 0 && u[i+sessionOffset/4] === session) { root = i*4; break; }
    }
    if (!root) throw Error('Chưa kết nối được bộ điều hướng game.');
    bridge = {module,session,root,classes,fields,modules,offset,build:buildId};
    Object.defineProperty(window,key,{value:bridge,writable:true,configurable:true});
  }
  const u32 = () => module.HEAPU32;
  const read = (ptr,type,field) => u32()[(ptr + bridge.offset(type,field))>>>2];
  if (u32()[bridge.session>>>2] !== bridge.classes.get('GameSession')
    || u32()[bridge.root>>>2] !== bridge.classes.get('UiRoot')
    || read(bridge.root,'UiRoot','session') !== bridge.session) {
    delete window[key];
    throw Error('Phiên Unity đã thay đổi. Hãy gửi lại thao tác để kết nối lại.');
  }
  const string = ptr => {
    if (!ptr) return '';
    const length = u32()[(ptr+8)>>>2];
    if (length > 100000 || ptr+12+length*2 > module.HEAPU8.length) throw Error('Chuỗi Unity không hợp lệ.');
    const chars = module.HEAPU16.subarray((ptr+12)>>>1,((ptr+12)>>>1)+length);
    let result = '';
    for (let at = 0; at < chars.length; at += 4000) result += String.fromCharCode(...chars.subarray(at,at+4000));
    return result.replace(/<[^>]+>/g,'');
  };
  const invoke = (assembly,token,...args) => {
    const full=assembly.endsWith('.dll')?assembly:assembly==='TMP'?'Unity.TextMeshPro.dll':'Emberfall.'+assembly+'.dll';
    const base=bridge.modules.get(full);
    if(!base||!Number.isInteger(token)||token<1||token>binding.counts[full])throw Error('Thiếu bảng hàm Unity đã xác minh.');
    const index=u32()[(base>>>2)+token-1],fn=module.asm.__indirect_function_table.get(index);
    if(fn.length!==args.length+1)throw Error('Chữ ký hàm Unity không phù hợp.');
    return fn(...args,0);
  };
  const call = (assembly,rid,...args) => invoke(assembly,binding.methods[assembly+':'+rid],...args);
  const session = bridge.session;
  const state = read(session,'GameSession','<State>k__BackingField');
  if (!state || u32()[state>>>2] !== bridge.classes.get('GameState')) throw Error('Phiên Unity đã đổi. Hãy kết nối lại nhân vật.');
  const objectFields = (ptr,knownClass=0) => {
    const u = u32(), h = module.HEAPU8, klass = knownClass || u[ptr>>>2];
    if ((!ptr&&!knownClass) || !klass || klass>=h.length-40) throw Error('Đối tượng Unity không hợp lệ.');
    if (bridge.fields.has(klass)) return bridge.fields.get(klass);
    const fields = new Map();
    for (let i = 2; i < u.length - 3; i++) {
      if (u[i] !== klass || (u[i+2]>>>24) !== 4 || u[i+1] > 65536) continue;
      const start = u[i-2];
      if (!start || start >= h.length - 120) continue;
      let end = start;
      while (h[end] && end < start+120) end++;
      fields.set(new TextDecoder().decode(h.subarray(start,end)),{offset:u[i+1],type:u[i-1]});
    }
    bridge.fields.set(klass,fields);
    return fields;
  };
  const value = (ptr,name) => {
    const field = objectFields(ptr).get(name);
    if (!field) throw Error('Thiếu trường dữ liệu ' + name);
    const at = ptr + field.offset, type = (u32()[(field.type+4)>>>2]>>>16)&255;
    const data = new DataView(module.HEAPU8.buffer);
    if (type === 2) return Boolean(data.getUint8(at));
    if (type === 12) return data.getFloat32(at,true);
    if (type === 13) return data.getFloat64(at,true);
    if (type === 10) {
      const number = data.getBigInt64(at,true);
      return number<=BigInt(Number.MAX_SAFE_INTEGER) && number>=BigInt(Number.MIN_SAFE_INTEGER) ? Number(number) : number.toString();
    }
    if (type === 14) return string(data.getUint32(at,true));
    return data.getInt32(at,true);
  };
  const list = ptr => {
    if (!ptr) return [];
    const items = u32()[(ptr+8)>>>2], count = u32()[(ptr+12)>>>2];
    if (count > 10000 || !items || count > u32()[(items+12)>>>2]) throw Error('Danh sách Unity không hợp lệ.');
    return Array.from(u32().subarray((items+16)>>>2,((items+16)>>>2)+count));
  };
  const array = ptr => {
    if (!ptr) return [];
    const count = u32()[(ptr+12)>>>2];
    if (count > 10000 || ptr+16+count*4 > module.HEAPU8.length) throw Error('Mảng Unity không hợp lệ.');
    return Array.from(u32().subarray((ptr+16)>>>2,((ptr+16)>>>2)+count));
  };
  if (command === 'bag' || command === 'useBagItem') {
    const player=read(state,'GameState','Player');
    const stacks=list(value(player,'Bag')).filter(Boolean);
    const identity=ptr=>[player,value(player,'Id'),ptr,value(ptr,'Id'),value(ptr,'Cell'),value(ptr,'Count'),
      value(ptr,'Locked'),value(ptr,'Bound'),value(ptr,'Quality')].join('/');
    if(command==='useBagItem'){
      const stack=stacks.find(ptr=>identity(ptr)===query.key);
      if(!stack || !bridge.bagKeys?.has(query.key)) throw Error('Ba lô đã thay đổi. Hãy đọc lại và chọn lại món.');
      if(value(stack,'Count')<1)throw Error('Vật phẩm đã hết.');
      bridge.bagKeys.delete(query.key);
      call('UI',6660,bridge.root,stack);
      return {sent:true};
    }
    const items=stacks.map(ptr=>{
      const id=value(ptr,'Id'),def=call('Rules',6547,id);
      return {key:identity(ptr),cell:value(ptr,'Cell'),id,count:value(ptr,'Count'),locked:Boolean(value(ptr,'Locked')),
        bound:Boolean(value(ptr,'Bound')),name:def?value(def,'Name'):'Vật phẩm #'+id,description:def?(value(def,'Slot')===1?string(call('Rules',3631,def,value(ptr,'Gear'),value(player,'Rank'),0,0,0)):value(def,'Description')):''};
    }).sort((a,b)=>a.cell-b.cell);
    bridge.bagKeys=new Set(items.map(item=>item.key));
    return {items,at:Date.now()};
  }
  if (['authState','authFocus','authWrite','authVerify','authSubmit','authEnter','authClear'].includes(command)) {
    const pointer=(ptr,name)=>{if(!ptr)return 0;const field=objectFields(ptr).get(name);if(!field)throw Error('Giao diện đăng nhập đã thay đổi: '+name);return u32()[(ptr+field.offset)>>>2];};
    const phase=value(state,'Phase'),login=pointer(bridge.root,'login');
    const input=field=>pointer(login,field==='username'?'account':'password');
    const text=field=>{
      const ptr=pointer(input(field),'m_Text');if(!ptr)return '';
      const length=u32()[(ptr+8)>>>2];if(length>4096||ptr+12+length*2>module.HEAPU8.length)throw Error('Dữ liệu ô đăng nhập không hợp lệ.');
      return String.fromCharCode(...module.HEAPU16.subarray((ptr+12)>>>1,((ptr+12)>>>1)+length));
    };
    const characterCount=()=>{
      const ptr=read(state,'GameState','Characters');if(!ptr)return 0;
      try {const fields=objectFields(ptr);if(fields.has('_size'))return u32()[(ptr+fields.get('_size').offset)>>>2];return list(ptr).filter(Boolean).length;}catch{return -1;}
    };
    if(command==='authState')return {phase,ready:phase===0&&Boolean(login&&input('username')&&input('password')),characters:phase===1?characterCount():0,characterReady:phase===1&&value(bridge.root,'shownPhase')===1,focus:phase===0&&login&&input('username')&&input('password')?{username:Boolean(value(input('username'),'m_AllowInput')),password:Boolean(value(input('password'),'m_AllowInput'))}:null};
    if(command==='authClear'){if(login&&input('password'))call('TMP',271,input('password'),0);return {cleared:true};}
    if(command==='authEnter'){
      if(phase===2)return {sent:false,world:true};
      if(phase!==1)throw Error('Game chưa tới màn chọn nhân vật.');
      if(value(bridge.root,'shownPhase')!==1)return {sent:false,waiting:true};
      const count=characterCount();
      if(count===0)return {sent:false,empty:true};
      const screen=pointer(bridge.root,'characters');if(!screen)throw Error('Chưa có màn chọn nhân vật.');
      call('UI',9169,screen);return {sent:true};
    }
    if(phase!==0||!login)throw Error('Game không còn ở màn đăng nhập.');
    if(command==='authFocus'){
      if(!['username','password'].includes(query.field))throw Error('Ô đăng nhập không hợp lệ.');
      globalThis.document?.querySelector?.('#unity-canvas')?.focus();
      const field=input(query.field);
      try {call('TMP',271,field,0);} catch {throw Error('Không xóa được ô nhập Unity.');}
      bridge.authField=field;
      call('UI',3824,field,1); // Return value indicates a focus change, not acceptance.
      return {requested:true};
    }
    if(command==='authWrite'){
      if(!['username','password'].includes(query.field)||typeof query.expected!=='string'||query.expected.length>128)
        throw Error('Yêu cầu điền ô nhập không hợp lệ.');
      const field=input(query.field);
      if(bridge.authField!==field||!value(field,'m_AllowInput'))throw Error('Ô nhập Unity đã đổi.');
      const doc=globalThis.document,editor=doc?.getElementById('ef-ime-line');
      if(!editor)return {written:false};
      // Use the game's managed-string converter to assign TMP text independently of key routing.
      const setter=Object.getOwnPropertyDescriptor(globalThis.HTMLInputElement.prototype,'value')?.set;
      if(!setter)throw Error('Chưa kết nối được ô nhập của game.');
      const previous=editor.value,start=editor.selectionStart,end=editor.selectionEnd;
      try {
        // Use the game's own UTF-8 to managed-string conversion, then TMP's setter.
        setter.call(editor,query.expected);
        const managed=call('UI',6464);
        call('TMP',271,field,managed);
      } finally {
        setter.call(editor,previous);
        editor.setSelectionRange(start,end);
      }
      return {written:true};
    }
    if(command==='authVerify'){
      if(!['username','password'].includes(query.field)||typeof query.expected!=='string')throw Error('Yêu cầu kiểm tra ô nhập không hợp lệ.');
      const focused=Boolean(value(input(query.field),'m_AllowInput'));
      return {focused,matches:text(query.field)===query.expected};
    }
    if(command==='authSubmit'){
      if(typeof query.username!=='string'||typeof query.password!=='string')throw Error('Yêu cầu đăng nhập chưa hợp lệ.');
      if(text('username')!==query.username)throw Error('Ô tài khoản chưa được xác nhận.');
      if(text('password')!==query.password)throw Error('Ô mật khẩu chưa được xác nhận.');
      call('UI',9125,login);
      return {submitted:true};
    }
  }
  if (value(state,'Phase') !== 2 || !value(read(state,'GameState','Player'),'Name')) {
    throw Error('Hãy vào thế giới game trước khi dùng bảng điều khiển.');
  }

  if (['weapons','weaponStart','weaponStop','weaponStep'].includes(command)) {
    const player=read(state,'GameState','Player');
    const playerId=value(player,'Id');
    const equippedId=()=>{
      const dictionary=value(player,'Equipped');
      if(!dictionary)return 0;
      const fields=objectFields(dictionary),entriesField=fields.get('_entries'),countField=fields.get('_count');
      if(!entriesField||!countField)throw Error('Chưa đọc được vũ khí đang trang bị.');
      const entries=u32()[(dictionary+entriesField.offset)>>>2],count=u32()[(dictionary+countField.offset)>>>2];
      if(count>1000||count&&(!entries||count>u32()[(entries+12)>>>2]))throw Error('Danh sách trang bị không hợp lệ.');
      const data=new DataView(module.HEAPU8.buffer);
      for(let i=0;i<count;i++){
        const at=entries+16+i*16;
        if(data.getInt32(at+4,true)>=-1&&data.getInt32(at+8,true)===1)return data.getInt32(at+12,true);
      }
      return 0;
    };
    const weaponRows=(details=false)=>{
      const rows=[];
      const add=(id,roll,index,worn)=>{
        if(!id)return;
        const def=call('Rules',6547,id);
        if(!def||value(def,'Slot')!==1)return;
        const signature=roll?string(call('Rules',3143,roll)):'';
        const row={key:id+':'+signature,id,index,worn,name:value(def,'Name')};
        if(details){
          row.requiredRank=value(def,'Rank');row.price=value(def,'Price');
          row.description=string(call('Rules',3631,def,roll,value(player,'Rank'),0,0,0));
        }
        rows.push(row);
      };
      add(equippedId(),call('State',2761,session,1),-1,true);
      list(value(player,'Bag')).forEach((stack,index)=>{
        if(stack&&value(stack,'Count')>0)add(value(stack,'Id'),value(stack,'Gear'),index,false);
      });
      return rows;
    };
    const status=()=>{
      const loop=bridge.weaponLoop;
      return loop?{running:loop.running,keys:loop.keys,seconds:loop.seconds,index:loop.index,
        changes:loop.changes,error:loop.error,nextAt:loop.nextAt,pending:Boolean(loop.pending)}:{running:false};
    };
    const stop=message=>{
      const loop=bridge.weaponLoop;
      if(loop){clearTimeout(loop.timer);loop.running=false;loop.pending=null;loop.nextAt=0;loop.error=message;}
    };
    const schedule=milliseconds=>{
      const loop=bridge.weaponLoop;
      loop.nextAt=Date.now()+milliseconds;
      loop.timer=setTimeout(()=>{
        try{nativeBridge('weaponStep',{token:loop.token},versions);}
        catch(error){stop(error.message);}
      },milliseconds);
    };
    if(command==='weaponStop'){stop('');return {cycle:status()};}
    if(command==='weaponStart'){
      if(!Array.isArray(query.keys)||query.keys.length<2||query.keys.length>30||new Set(query.keys).size!==query.keys.length)
        throw Error('Chọn ít nhất hai vũ khí khác nhau.');
      if(!Number.isFinite(query.seconds)||query.seconds<0.1||query.seconds>86400)throw Error('Khoảng đổi từ 0,1 đến 86400 giây.');
      if(value(player,'Dead')||value(state,'ChangingMap'))throw Error('Nhân vật chưa sẵn sàng đổi vũ khí.');
      const rows=weaponRows();
      for(const key of query.keys){
        if(!bridge.weaponChoices?.has(key)||rows.filter(row=>row.key===key).length!==1)
          throw Error('Danh sách vũ khí đã thay đổi hoặc có hai món cùng thuộc tính. Hãy đọc lại và chọn lại.');
      }
      stop('');
      bridge.weaponLoop={running:true,keys:[...query.keys],seconds:query.seconds,index:0,changes:0,error:'',
        playerId,token:Date.now()+':'+Math.random(),pending:null,nextAt:0};
      schedule(0);
      return {cycle:status()};
    }
    if(command==='weaponStep'){
      const loop=bridge.weaponLoop;
      if(!loop?.running||loop.token!==query.token)return {cycle:status()};
      if(loop.playerId!==playerId||value(player,'Dead')){stop('Nhân vật đã đổi hoặc đã chết.');return {cycle:status()};}
      if(value(state,'ChangingMap')){schedule(1000);return {cycle:status()};}
      const target=loop.keys[loop.index],rows=weaponRows();
      const matches=rows.filter(row=>row.key===target);
      if(matches.length!==1){stop('Vũ khí đã biến mất, đổi thuộc tính hoặc trùng nhận diện.');return {cycle:status()};}
      const row=matches[0];
      if(row.worn){
        if(loop.pending)loop.changes++;
        loop.pending=null;loop.index=(loop.index+1)%loop.keys.length;
        schedule(loop.seconds*1000);
      }else if(loop.pending){
        if(Date.now()>loop.pending.deadline)stop('Game chưa xác nhận trang bị vũ khí.');
        else schedule(200);
      }else{
        if(!call('State',417,session,row.index)){stop('Game từ chối trang bị vũ khí đã chọn.');return {cycle:status()};}
        loop.pending={deadline:Date.now()+15000};schedule(200);
      }
      return {cycle:status()};
    }
    const weapons=weaponRows(true);
    bridge.weaponChoices=new Set(weapons.map(row=>row.key));
    return {weapons,cycle:status(),at:Date.now()};
  }

  const returnSpot = ptr => {
    const out = module.asm.malloc(32);
    try {
      module.HEAPU8.fill(0,out,out+32);
      if (!call('State',6552,session,ptr,out)) return null;
      const data = new DataView(module.HEAPU8.buffer);
      return {mapId:data.getInt32(out,true),x:data.getInt32(out+4,true),y:data.getInt32(out+8,true)};
    } finally { module.asm.free(out); }
  };
  const inspectQuest = ptr => {
    const id = read(ptr,'QuestDef','Id');
    const progress = call('State',6562,session,id);
    const objectives = array(read(ptr,'QuestDef','Objectives'));
    // Optional on older/newer builds: missing description must not break quest reading.
    let description='';
    try { if(objectFields(ptr).has('Text'))description=value(ptr,'Text'); } catch { /* Description is optional; keep the existing quest reader available. */ }
    return {id, name:string(read(ptr,'QuestDef','Title')),kind:read(ptr,'QuestDef','Kind'),
      description:typeof description==='string'?description:'',
      status:call('State',6568,session,ptr), blocker:string(call('State',6569,session,ptr)),
      giver:read(ptr,'QuestDef','Giver'),turnIn:call('State',6550,ptr),
      complete:Boolean(progress && call('State',6563,session,progress)),
      steps:objectives.map((objective,index) => ({text:string(call('Rules',9633,objective)),
        count:value(objective,'Count'),current:progress ? call('State',6579,session,progress,index) : 0,
        done:Boolean(progress && call('State',6564,session,ptr,progress,index))}))};
  };
  const battle = () => {
    const enabled = Boolean(call('State',5737,session));
    const world = read(bridge.root,'UiRoot','world');
    const autoField = world && objectFields(world).get('<Auto>k__BackingField');
    const auto = autoField ? u32()[(world+autoField.offset)>>>2] : 0;
    const player = read(state,'GameState','Player');
    const modes=binding.enums.autoQuickPicks.map(row=>({id:row.id,key:row.name,name:string(call('UI',739,row.id))||row.name,
      available:Boolean(call('State',120,session,row.id)),selected:Boolean(call('State','autoQuickLit',session,row.id))}));
    return {enabled,mode:modes.find(row=>row.selected)?.id??null,modes,
      fighting:auto ? Boolean(call('State',44,auto)) : null,
      avoiding:auto ? Boolean(call('State',43,auto)) : null,
      oneDone:auto ? Boolean(call('State',49,auto)) : null,
      target:auto ? value(auto,'targetId') : null,
      dead:Boolean(value(player,'Dead')),changingMap:Boolean(value(state,'ChangingMap')),at:Date.now()};
  };
  if (command === 'reviveVillage') {
    if (value(state,'ChangingMap') || !value(read(state,'GameState','Player'),'Dead'))
      throw Error('Nhân vật đang sống hoặc đang chuyển bản đồ.');
    call('State',1758,session);
    return {sent:true};
  }
  if (command === 'settings' || command === 'setPreference') {
    const preferences = new Map([
      ['autoRevive',['State',816,817,[session]]],
      ['weatherSound',['World',7945,7946,[]]],
      ['muteHidden',['World',7951,7952,[]]],
      ['dialogueTyping',['World',4303,4304,[]]],
      ['weatherFlash',['World',8779,8780,[]]]
    ]);
    if (command === 'setPreference') {
      const entry=preferences.get(query.name);
      if (!entry || typeof query.enabled!=='boolean') throw Error('Tùy chọn không hợp lệ.');
      const [assembly,,setter,target]=entry;
      call(assembly,setter,...target,Number(query.enabled));
    }
    const settings={};
    for (const [name,[assembly,getter,,target]] of preferences)
      settings[name]=Boolean(call(assembly,getter,...target));
    if (command==='setPreference' && settings[query.name]!==query.enabled)
      throw Error('Game chưa xác nhận thay đổi cài đặt.');
    return settings;
  }
  if (command === 'battle') return battle();
  if (command === 'setAttack') {
    if (typeof query.enabled !== 'boolean') throw Error('Trạng thái đánh không hợp lệ.');
    call('State',5738,session,query.enabled ? 1 : 0);
    const result = battle();
    if (result.enabled !== query.enabled) throw Error('Game chưa xác nhận bật/tắt tự đánh.');
    return result;
  }
  if (command === 'setAttackMode') {
    const choice=binding.enums.autoQuickPicks.find(row=>row.id===query.mode);
    if (!Number.isInteger(query.mode)||!choice)throw Error('Chế độ đánh không hợp lệ. Hãy đọc lại danh sách từ game.');
    if (!call('State',120,session,query.mode)) throw Error('Chế độ này hiện không dùng được trong game.');
    if (choice.name==='Saver') {
      // Saver is a UI workflow. AutoQuick.Apply deliberately does nothing for it.
      // Follow the game's entry point, including its canvas/audio/session setup.
      if (!call('State','autoQuickLit',session,query.mode)) {
        const feature=binding.features?.saver,token=feature?.methods?.['UiRoot.EnterBatterySaver'];
        if (feature?.error || !Number.isInteger(token)) throw Error('Chưa kết nối được chế độ tiết kiệm pin: '+(feature?.error || 'thiếu binding giao diện game'));
        invoke('UI',token,bridge.root);
      }
    } else call('State','autoQuickApply',session,query.mode);
    const result = battle();
    const applied=result.modes.find(row=>row.id===query.mode);
    if (choice.name==='Saver' && !applied?.selected) throw Error('Game chưa xác nhận bật chế độ tiết kiệm pin. Nhân vật cần ở trong thế giới và không đang chuyển bản đồ.');
    result.appliedMode={id:applied.id,name:applied.name,selected:applied.selected};
    return result;
  }
  if (['minimap','bosses','mapMove','mapInteract','mapStop'].includes(command)) {
    const ptrField = (ptr,name) => {
      const field = objectFields(ptr).get(name);
      if (!field) throw Error('Thiếu trường bản đồ '+name);
      return u32()[(ptr+field.offset)>>>2];
    };
    const map = read(state,'GameState','Map'), player = read(state,'GameState','Player');
    const model = ptrField(map,'Model');
    if (!model || value(state,'ChangingMap')) throw Error('Đang tải bản đồ. Hãy cập nhật lại.');
    const mapId = value(map,'Id'), shard = read(session,'GameSession','<ShardIndex>k__BackingField');
    const width = call('State',14344,model), height = call('State',14345,model);
    const pixelWidth = call('State',14346,model), pixelHeight = call('State',14347,model);
    if (!Number.isInteger(width) || !Number.isInteger(height) || width<1 || height<1 || width*height>2000000) throw Error('Kích thước bản đồ không được hỗ trợ.');
    const tileSize = pixelWidth/width;
    if (!Number.isFinite(tileSize) || tileSize<=0 || pixelHeight/height!==tileSize) throw Error('Tỉ lệ ô bản đồ không hợp lệ.');
    const solidKey = String(call('State',14331,model));
    const terrainKey = [mapId,shard,model,width,height,solidKey,call('State',14337,model)].join(':');
    const classNames=bridge.entityClassNames??=new Map();
    const className = ptr => {
      const klass=u32()[ptr>>>2];if(classNames.has(klass))return classNames.get(klass);
      const at=u32()[(klass+8)>>>2];
      if(!at||at>=module.HEAPU8.length)return '';
      let end=at;while(end<Math.min(at+200,module.HEAPU8.length)&&module.HEAPU8[end])end++;
      const name=new TextDecoder().decode(module.HEAPU8.subarray(at,end));classNames.set(klass,name);return name;
    };
    const entities = (ptr,expected,depth=0) => {
      if(!ptr)return [];
      if(depth>4||ptr<8||ptr>=module.HEAPU8.length-32)throw Error('Bộ chứa thực thể không hợp lệ.');
      const type=className(ptr),u=u32();let fields=objectFields(ptr);
      if(type==='MonsterMap'){
        // Parent offset verified in this client's RuntimeTypeHandle.GetBaseType implementation.
        // MonsterMap inherits Dictionary<int,MonsterState>; its own fields are the spatial index.
        const klass=u[ptr>>>2],parent=u[(klass+44)>>>2];
        if(!parent||parent>=module.HEAPU8.length-48)throw Error('Lớp cơ sở danh sách quái đã đổi.');
        const label=u[(parent+8)>>>2];if(!label||label>=module.HEAPU8.length-120)throw Error('Tên bộ chứa quái không hợp lệ.');
        let end=label;while(module.HEAPU8[end]&&end<label+120)end++;
        if(new TextDecoder().decode(module.HEAPU8.subarray(label,end))!=='Dictionary`2')throw Error('Bộ chứa quái mới không còn dùng kiểu đã xác minh.');
        const inherited=objectFields(0,parent);if(!inherited.has('_entries')||!inherited.has('_count'))throw Error('Thiếu trường bộ chứa quái đã xác minh.');
        fields=new Map([...inherited,...fields]);
      }
      const isObject=p=>p>8&&p<module.HEAPU8.length-32&&u[p>>>2]>0&&u[p>>>2]<module.HEAPU8.length-40;
      const accepted=p=>{
        if(!isObject(p))return false;
        const name=className(p);
        if(expected&&name&&name!==expected)return false;
        return objectFields(p).size>0;
      };
      const itemField=fields.get('_items'),countField=fields.get('_size');
      if(itemField&&countField){
        const count=u[(ptr+countField.offset)>>>2],items=u[(ptr+itemField.offset)>>>2];
        if(count===0)return [];
        if(count>50000||!items||count>u[(items+12)>>>2])throw Error('Danh sách thực thể bị cắt.');
        return Array.from(u.subarray((items+16)>>>2,((items+16)>>>2)+count)).filter(accepted);
      }
      const entriesField=fields.get('_entries'),usedField=fields.get('_count');
      if(entriesField&&usedField){
        const array=u[(ptr+entriesField.offset)>>>2],count=u[(ptr+usedField.offset)>>>2];if(!count||!array)return [];
        if(count>50000||count>u[(array+12)>>>2])throw Error('Bảng thực thể bị cắt.');
        const arrayClass=u[array>>>2],entryClass=u[(arrayClass+32)>>>2],ef=objectFields(0,entryClass);
        const valueField=ef.get('value'),hashField=ef.get('hashCode'),nextField=ef.get('next');
        if(!valueField||!hashField||!nextField)throw Error('Cấu trúc bảng thực thể đã đổi.');
        let end=0,align=4;
        for(const field of ef.values()) {const kind=(u[(field.type+4)>>>2]>>>16)&255,size=[10,11,13].includes(kind)?8:4;if(size===8)align=8;end=Math.max(end,field.offset-8+size);}
        const stride=Math.ceil(end/align)*align;
        if(stride<16||stride>64||array+16+count*stride>module.HEAPU8.length)throw Error('Kích thước bảng thực thể không hợp lệ.');
        const data=new DataView(module.HEAPU8.buffer),result=[];
        for(let i=0;i<count;i++){const at=array+16+i*stride;if(data.getInt32(at+hashField.offset-8,true)<0||data.getInt32(at+nextField.offset-8,true)<-1)continue;const p=u[(at+valueField.offset-8)>>>2];if(accepted(p))result.push(p);}
        return [...new Set(result)];
      }
      for(const wrapper of ['list','_list','items','dictionary','_dictionary'])if(fields.has(wrapper))return entities(u[(ptr+fields.get(wrapper).offset)>>>2],expected,depth+1);
      if(type.endsWith('[]')) {
        const count=u[(ptr+12)>>>2];if(count>50000||ptr+16+count*4>module.HEAPU8.length)throw Error('Mảng thực thể bị cắt.');
        return Array.from(u.subarray((ptr+16)>>>2,((ptr+16)>>>2)+count)).filter(accepted);
      }
      throw Error('Chưa nhận ra bộ chứa '+(type||'thực thể'));
    };
    const npcRows = () => list(read(state,'GameState','Npcs'));
    if (command === 'bosses') {
      const feature = binding.features?.boss;
      if (!feature || feature.error) throw Error('Bộ đọc boss chưa tương thích build '+buildId+': '+(feature?.error || 'thiếu khai báo'));
      const bossCall = (assembly, name, ...args) => invoke(assembly,feature.methods[name],...args);
      const rankName = rank => string(call('Rules',9820,rank,0));
      const playerRank = value(player,'Rank'), warnings=[];
      const monsters=entities(call('State',14014,state),'MonsterState');
      const byId=new Map(monsters.map(p=>[value(p,'Id'),p]));
      const rule = (def, monster=0) => {
        const rank=monster?bossCall('State','GameSession.SuppressRankOf',session,monster):value(def,'Rank');
        const realmBound=Boolean(bossCall('Rules','Bosses.RealmBound',def));
        const overRealm=Boolean(bossCall('Rules','Bosses.OverRealm',def,playerRank,rank));
        const factor=bossCall('Rules','Bosses.ThienDaoFactor',def,playerRank,rank);
        if (!Number.isInteger(rank) || !Number.isFinite(factor) || factor<0 || factor>1) throw Error('Kết quả quy tắc áp chế không hợp lệ.');
        return { verified:true, suppressed:overRealm || factor<1, eligible:!overRealm && factor===1,
          label:factor<1?'Sát thương còn '+new Intl.NumberFormat('vi-VN',{maximumFractionDigits:2}).format(factor*100)+'% theo quy tắc game':overRealm?'Vượt cảnh giới theo quy tắc game':'Không bị áp chế',
          rank, realmBound, overRealm, thienDaoFactor:factor,
          basis:monster?'GameSession.SuppressRankOf + Bosses':'BossDef.Rank + Bosses' };
      };
      const rules=(def,monster=0)=>{try{return rule(def,monster);}catch(error){warnings.push(error.message);return null;}};
      let complete=true;
      const rows=list(bossCall('State','GameSession.EventBossRows',session)).flatMap((row,index)=>{
        try {
        if(!row)throw Error('Dòng lịch boss rỗng.');
        const def=value(row,'Def');
        const stateName=feature.enums.bossEventStates.find(r=>r.id===value(row,'State'))?.name;
        if(!stateName)throw Error('Trạng thái boss không được nhận diện.');
        const eventKey=string(bossCall('State','EventBossRow.get_Key',row));
        if(!eventKey)throw Error('Dòng lịch boss thiếu khóa định danh.');
        // EventBossRows deliberately includes unrevealed placeholders without Def.
        // Preserve the game's label/state; never read fields through a null Def.
        if(!def){
          const announcedMap=value(row,'MapId');
          return [{eventKey,unrevealed:true,defId:null,
            name:string(bossCall('UI','EventsWindow.BossName',row)),state:stateName,
            mapId:Number.isInteger(announcedMap)&&announcedMap>0?announcedMap:null,
            start:value(row,'Start'),end:value(row,'End'),next:value(row,'Next'),
            defRank:null,defRankName:'',monsterId:null,khuMask:'0',hasLiveOrKing:false,
            hp:null,maxHp:null,suppression:null,local:null}];
        }
        const live=value(row,'Live'),king=value(row,'King');
        const monsterId=live?value(live,'MonsterId'):king&&value(king,'monster')?value(value(king,'monster'),'Id'):null;
        const localMonster=byId.get(monsterId),rowMap=live?value(live,'MapId'):value(row,'MapId');
        const mask=BigInt.asUintN(64,BigInt(bossCall('UI','EventsWindow.BossKhus',row))).toString();
        const local=localMonster && rowMap===mapId && (BigInt(mask)&(1n<<BigInt(shard)))!==0n;
        const defRank=value(def,'Rank');
        return [{ eventKey, state:stateName,
          defId:value(def,'Type'),name:value(def,'Name'),mapId:rowMap,
          start:value(row,'Start'),end:value(row,'End'),next:value(row,'Next'),
          defRank,defRankName:rankName(defRank),monsterId,khuMask:mask,hasLiveOrKing:Boolean(live||king),
          hp:live?value(live,'Hp'):null,maxHp:live?value(live,'MaxHp'):null,
          suppression:rules(def),
          local:local?{khu:shard+1,monsterId,hp:value(localMonster,'Hp'),maxHp:value(localMonster,'MaxHp'),
            rank:value(localMonster,'Rank'),rankName:rankName(value(localMonster,'Rank')),suppression:rules(def,localMonster)}:null }];
        }catch(error){complete=false;warnings.push('Dòng lịch boss '+(index+1)+': '+error.message);return [];}
      });
      // Top is a BossDpsRow value-type array, not an array of object pointers.
      let dps=null;
      try {
        const ptr=bossCall('State','GameSession.get_OnlineBossDps',session);
        if(ptr){
          const top=value(ptr,'Top'),data=new DataView(module.HEAPU8.buffer),count=top?u32()[(top+12)>>>2]:0;
          if(count>3)throw Error('Bảng sát thương boss vượt định dạng đã xác minh.');
          const result=[];
          if(count){
            const klass=u32()[top>>>2],element=u32()[(klass+32)>>>2],fields=objectFields(0,element);
            const name=fields.get('Name'),damage=fields.get('Damage');
            if(!name||!damage||name.offset!==8||damage.offset!==16)throw Error('Cấu trúc BossDpsRow đã thay đổi.');
            if(top+16+count*16>module.HEAPU8.length)throw Error('Bảng sát thương boss bị cắt.');
            for(let i=0;i<count;i++){const at=top+16+i*16;result.push({Name:string(data.getUint32(at,true)),Damage:data.getBigInt64(at+8,true).toString()});}
          }
          dps={MonsterId:value(ptr,'MonsterId'),Type:value(ptr,'Type'),Top:result,Mine:String(value(ptr,'Mine')),Qualifies:value(ptr,'Qualifies'),mapId,khu:shard+1};
        }
      }catch(error){warnings.push('Sát thương: '+error.message);}
      return {rows,dps,complete,warnings:[...new Set(warnings)],build:buildId,readAt:Date.now(),source:'EventBossRows + BossKhus + BossDpsView + quy tắc Bosses'};
    }
    const controller = () => call('State',14447,call('World',401,read(bridge.root,'UiRoot','world')));
    const checked = () => {
      if (query.mapId!==mapId || query.shard!==shard || query.terrainKey!==terrainKey) throw Error('Bản đồ/khu hoặc vật cản đã đổi. Hãy chọn lại trên mini map mới.');
      if (!Number.isFinite(query.readAt) || Date.now()-query.readAt>20000 || query.readAt>Date.now()+1000) throw Error('Mini map đã cũ. Hãy cập nhật rồi chọn lại.');
      if (value(player,'Dead')) throw Error('Nhân vật đã chết.');
    };
    if (command==='mapStop') {
      // A deliberate stop must also prevent auto play from immediately taking over.
      call('State',5738,session,0);
      call('State',14529,controller());
      return {sent:true,feedback:'Đã gửi dừng di chuyển và tắt tự đánh.'};
    }
    if (command==='mapMove') {
      checked();
      if (!Number.isInteger(query.tileX) || !Number.isInteger(query.tileY) || query.tileX<0 || query.tileY<0 || query.tileX>=width || query.tileY>=height) throw Error('Điểm đến nằm ngoài bản đồ.');
      if (!call('State',14374,model,query.tileX,query.tileY)) throw Error('Ô này bị chặn hoặc đang có vật cản.');
      if (typeof query.pauseAttack!=='boolean') throw Error('Thiếu lựa chọn tự đánh khi di chuyển.');
      const x = (query.tileX+.5)*tileSize, y = (query.tileY+.5)*tileSize;
      const beforeAttack=Boolean(call('State',5737,session));
      const mover=controller();
      if (query.pauseAttack) call('State',5738,session,0);
      let accepted;
      try { accepted=Boolean(call('State',14525,mover,x,y)); }
      catch(error) { if(query.pauseAttack&&beforeAttack)call('State',5738,session,1);throw error; }
      if (!accepted) { if(query.pauseAttack&&beforeAttack)call('State',5738,session,1);throw Error('Game không tìm được đường đến điểm này.'); }
      return {sent:true,x,y,feedback:'Game đã nhận đường đi đến '+Math.round(x)+', '+Math.round(y)+(query.pauseAttack ? ' · Đã tắt tự đánh.' : '.')};
    }
    if (command==='mapInteract') {
      checked();
      if (query.kind==='monster'||query.kind==='boss') {
        const target = entities(call('State',14014,state),'MonsterState').find(p=>value(p,'Id')===query.id && value(p,'Hp')>0);
        if (!target) throw Error('Quái đã biến mất hoặc đã bị hạ.');
        call('State',4480,session,query.id);
        if (call('State',4460,session)!==query.id) throw Error('Game chưa xác nhận mục tiêu.');
        return {sent:true,feedback:'Đã chọn quái làm mục tiêu. Dùng Bật đánh để bắt đầu nếu đang tắt.'};
      }
      if (query.kind==='npc') {
        const npc = npcRows().find(p=>read(p,'NpcState','Type')===query.id);
        if (!npc) throw Error('NPC không còn trên bản đồ.');
        if (call('State',3226,session,query.id,80)) {
          call('UI',304,bridge.root,npc);
          return {sent:true,feedback:'Đã gửi mở hội thoại NPC trong game.'};
        }
        call('State',5034,session,npc);
        const beforeAttack=Boolean(call('State',5737,session)),mover=controller();
        call('State',5738,session,0);
        let accepted;
        try { accepted=Boolean(call('State',14528,mover,npc)); }
        catch(error) { if(beforeAttack)call('State',5738,session,1);throw error; }
        if (!accepted) { if(beforeAttack)call('State',5738,session,1);throw Error('Không tìm được đường tới NPC.'); }
        return {sent:true,feedback:'Đang đi tới NPC · Đã tắt tự đánh. Khi đến gần, bấm Tương tác NPC lần nữa để mở hội thoại.'};
      }
      throw Error('Điểm này hỗ trợ xem thông tin và chọn vị trí gần đó để di chuyển.');
    }
    const monsterCoordinate=(ptr,axis)=>{
      const access=binding.members['MonsterState.'+axis];
      return access.field?value(ptr,access.field):invoke(access.assembly,access.getter,ptr);
    };
    const warnings=[],points=[];
    const optionalValue = (ptr,name,fallback='') => objectFields(ptr).has(name) ? value(ptr,name) : fallback;
    const add = point => {
      if (Number.isFinite(point.x) && Number.isFinite(point.y) && point.x>=0 && point.y>=0 && point.x<pixelWidth && point.y<pixelHeight) points.push(point);
    };
    const layer = (name,readLayer) => { try {readLayer();} catch(error) { warnings.push(name+': '+error.message); } };
    const details = p => ({hp:optionalValue(p,'Hp',null),maxHp:optionalValue(p,'MaxHp',null),rank:optionalValue(p,'Rank',null)});
    layer('Quái',()=>{for(const p of entities(call('State',14014,state),'MonsterState')) {
      if (value(p,'Hp')<=0) continue;
      const boss=Boolean(call('State',1293,session,p));
      add({kind:boss?'boss':'monster',boss,id:value(p,'Id'),name:value(p,'Name')||'Quái #'+value(p,'Id'),x:monsterCoordinate(p,'X'),y:monsterCoordinate(p,'Y'),elite:Boolean(optionalValue(p,'Elite',false)),...details(p)});
    }});
    layer('Người chơi',()=>{for(const p of entities(read(state,'GameState','Others'),'RemotePlayer')) {
      add({kind:'player',id:value(p,'Id'),name:value(p,'Name'),x:value(p,'X'),y:value(p,'Y'),dead:Boolean(optionalValue(p,'Dead',false)),...details(p)});
    }});
    layer('NPC',()=>{for(const p of npcRows()) {
      const id=read(p,'NpcState','Type'),def=call('Rules',8902,id);
      add({kind:'npc',id,name:value(def,'Name'),role:value(def,'Role'),x:(read(p,'NpcState','TileX')+.5)*tileSize,y:(read(p,'NpcState','TileY')+.5)*tileSize});
    }});
    layer('Vật phẩm rơi',()=>{for(const p of entities(call('State',14015,state),'GroundItem')) {
      add({kind:'loot',id:value(p,'Id'),name:'Vật phẩm rơi #'+value(p,'Id'),x:value(p,'X'),y:value(p,'Y')});
    }});
    layer('Thảo dược',()=>{for(const p of entities(call('State',2973,session),'HerbNode')) {
      const def=ptrField(p,'Def');
      add({kind:'resource',id:'herb:'+value(p,'Index'),name:def ? value(def,'Name') : 'Thảo dược',x:value(p,'X'),y:value(p,'Y')});
    }});
    layer('Khoáng sản',()=>{for(const p of entities(call('State',3023,session))) {
      const x=optionalValue(p,'X',null),y=optionalValue(p,'Y',null),tx=optionalValue(p,'TileX',null),ty=optionalValue(p,'TileY',null);
      const id=optionalValue(p,'Index',optionalValue(p,'Id','?'));
      add({kind:'resource',id:'mine:'+id,name:optionalValue(p,'Name','Điểm khai thác #'+id),x:x??(tx==null?NaN:(tx+.5)*tileSize),y:y??(ty==null?NaN:(ty+.5)*tileSize)});
    }});
    layer('Cửa ra',()=>{for(const p of entities(call('State',14361,model),'MapExit')) {
      add({kind:'exit',id:'exit:'+value(p,'X')+':'+value(p,'Y'),name:'Lối sang bản đồ #'+value(p,'ToMap'),toMap:value(p,'ToMap'),x:(value(p,'X')+.5)*tileSize,y:(value(p,'Y')+.5)*tileSize});
    }});
    layer('Trận dịch chuyển',()=>{for(const p of entities(ptrField(session,'tpArrays'),'TeleportArray')) {
      if(value(p,'MapId')!==mapId)continue;
      add({kind:'object',id:'array:'+value(p,'Id'),name:'Trận dịch chuyển #'+value(p,'Id'),x:(value(p,'TileX')+.5)*tileSize,y:(value(p,'TileY')+.5)*tileSize});
    }});
    layer('Điểm tương tác',()=>{
      const shrine=call('State',7080,session);
      if(shrine && value(shrine,'MapId')===mapId) add({kind:'object',id:'shrine:'+value(shrine,'Id'),name:value(shrine,'Name'),x:(value(shrine,'TileX')+.5)*tileSize,y:(value(shrine,'TileY')+.5)*tileSize});
    });
    let terrain;
    if (!bridge.minimapTerrain || bridge.minimapTerrain.key!==terrainKey || Date.now()-bridge.minimapTerrain.at>10000) {
      const rows=[];
      for(let y=0;y<height;y++) {
        let row=''; for(let x=0;x<width;x++) row+=call('State',14374,model,x,y) ? '1' : '0';
        rows.push(row);
      }
      bridge.minimapTerrain={key:terrainKey,rows,at:Date.now()};
    }
    // Sending the cached grid keeps the UI correct after reopening or switching accounts.
    terrain=query.terrainKey===terrainKey&&query.terrainVersion===bridge.minimapTerrain.at ? undefined : bridge.minimapTerrain.rows;
    return {mapId,name:value(map,'Name'),shard,width,height,tileSize,terrainKey,terrain,terrainVersion:bridge.minimapTerrain.at,
      self:{kind:'self',id:value(player,'Id'),name:value(player,'Name'),x:value(player,'X'),y:value(player,'Y'),...details(player)},
      points,warnings,at:Date.now(),changingMap:false};
  }

  if (command === 'inspect') return {connected:true,build:buildId};
  if (command === 'snapshot') {
    const player = read(state,'GameState','Player'), map = read(state,'GameState','Map');
    const rank = value(player,'Rank');
    return {name:value(player,'Name'),rank,rankName:string(call('Rules',9820,rank,0)),mapId:value(map,'Id'),mapName:value(map,'Name'),
      shard:read(session,'GameSession','<ShardIndex>k__BackingField'),gold:value(player,'Gold'),tuvi:value(player,'Tuvi'),
      x:value(player,'X'),y:value(player,'Y'),hp:value(player,'Hp'),maxHp:value(player,'MaxHp'),
      mp:value(player,'Mp'),maxMp:value(player,'MaxMp'),changingMap:value(state,'ChangingMap'),
      talking:value(bridge.root,'<TalkingType>k__BackingField')};
  }
  if (command === 'statRows') return list(call('State',7594,session)).map(ptr => ({
    label:value(ptr,'Label'),value:String(value(ptr,'Value')).replace(/<[^>]+>/g,''),group:value(ptr,'Group')
  }));
  if (command === 'journal') return list(call('Rules',9619)).map(inspectQuest).filter(q => q.status === 2 || q.status === 3);
  if (command === 'quest') {
    const ptr = call('Rules',9620,query.questId);
    if (!ptr) throw Error('Nhiệm vụ không tồn tại trong client.');
    return {...inspectQuest(ptr),spot:returnSpot(ptr),returnLine:string(call('State',6553,session,ptr))};
  }
  if (command === 'npcQuests') return list(call('State',6576,session,query.npcType)).map(inspectQuest);
  if(command==='atlasInfo'){
    if(!Array.isArray(query.ids)||query.ids.length>200||query.ids.some(id=>!Number.isInteger(id)))throw Error('Danh sách map không hợp lệ.');
    return query.ids.map(id=>({id,cost:Number(call('State',9297,session,id)),blocker:string(call('State',9298,session,id))}));
  }
  if (command === 'travelInfo') return {
    cost:Number(call('State',9297,session,query.mapId)),
    blocker:string(call('State',9298,session,query.mapId))
  };
  if (command === 'travel') return {sent:Boolean(call('State',9299,session,query.mapId,query.shard,1))};
  if (command === 'changeShard') {
    if (query.mapId != null && (value(state,'ChangingMap') || value(read(state,'GameState','Map'),'Id')!==query.mapId))
      throw Error('Bản đồ đã thay đổi. Hãy đọc lại danh sách khu.');
    return {sent:Boolean(call('State',7058,session,query.shard))};
  }
  if (command === 'peekShards') return {sent:Boolean(call('State',7073,session,query.mapId))};
  if (command === 'guide') { call('UI',7482,bridge.root,query.questId); return {sent:true}; }
  if (command === 'questTravelInfo') return {
    offered:Boolean(call('State',6554,session,query.questId)),
    blocker:string(call('State',6555,session,query.questId)),
    tip:string(call('UI',7484,bridge.root,query.questId))
  };
  if (command === 'questTravel') return {sent:Boolean(call('UI',7483,bridge.root,query.questId))};
  if (command === 'accept') return {sent:Boolean(call('State',6580,session,query.questId))};
  if (command === 'return') return {sent:Boolean(call('State',6591,session,query.questId))};
  if (command === 'visit') {
    const npc = list(read(state,'GameState','Npcs')).find(ptr => read(ptr,'NpcState','Type') === query.npcType);
    if (!npc) throw Error('NPC không có trên bản đồ hiện tại.');
    call('State',5034,session,npc);
    const world = read(bridge.root,'UiRoot','world');
    const nav = value(world,'nav');
    const navigator = call('World',9084,nav);
    const def = call('Rules',8902,query.npcType);
    const name = u32()[(def+objectFields(def).get('Name').offset)>>>2];
    const target = call('State',14407,session,npc,name);
    const why = module.asm.malloc(4);
    try {
      u32()[why>>>2] = 0;
      const sent = Boolean(call('State',14556,navigator,target,why));
      return {sent,blocker:string(u32()[why>>>2])};
    } finally { module.asm.free(why); }
  }
  if (command === 'talk') {
    const npc = list(read(state,'GameState','Npcs')).find(ptr => read(ptr,'NpcState','Type') === query.npcType);
    if (!npc) throw Error('NPC không còn ở bản đồ hiện tại.');
    if (!call('State',3226,session,query.npcType,80)) throw Error('Nhân vật chưa đến gần NPC.');
    call('UI',304,bridge.root,npc);
    return {sent:true};
  }
  if (command === 'npcWithin') return {near:Boolean(call('State',3226,session,query.npcType,80))};
  if (command === 'npcs') return list(read(state,'GameState','Npcs')).map(ptr => {
    const type = read(ptr,'NpcState','Type'), def = call('Rules',8902,type);
    return {id:type,name:value(def,'Name'),role:value(def,'Role'),
      tileX:read(ptr,'NpcState','TileX'),tileY:read(ptr,'NpcState','TileY')};
  });
  throw Error('Lệnh Unity không hợp lệ.');
}

const learnedBindings={};
export async function nativeGame(send,command,query={}) {
  for(let attempt=0;attempt<3;attempt++) {
    const versions={...nativeBindings,...learnedBindings};
    const {result,exceptionDetails}=await send('Runtime.evaluate',{
      expression:`(${nativeBridge.toString()})(${JSON.stringify(command)},${JSON.stringify(query)},${JSON.stringify(versions)})`,returnByValue:true
    });
    if(!exceptionDetails)return result.value;
    const message=result?.description?.split('\n')[0].replace(/^Error:\s*/,'')||'Không thực hiện được lệnh Unity.';
    const build=/^UNITY_BUILD_UNSUPPORTED:([0-9a-f]{12})$/.exec(message)?.[1];
    if(!build)throw Error(message);
    if(attempt===2)throw Error('Build game thay đổi trong lúc cập nhật. Hãy thử lại.');
    // The unsupported-build guard runs before any game action, so retry cannot duplicate an action.
    learnedBindings[build]=await unityUpdater().resolve(build);
  }
}

