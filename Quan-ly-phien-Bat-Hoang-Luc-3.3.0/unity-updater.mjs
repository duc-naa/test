import { unityReference } from './unity-reference.mjs';
const decoder=new TextDecoder(),MAX_FILE=128*1024*1024;
function check(ok,message){if(!ok)throw Error(message);}
function view(bytes){return new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength);}
export function metadataLocation(bytes){
 const v=view(bytes);check(bytes.length>=20&&decoder.decode(bytes.subarray(0,15))==='UnityWebData1.0','Định dạng dữ liệu Unity đã thay đổi.');
 const header=v.getUint32(16,true);check(header>=20&&header<=2*1024*1024&&header<=bytes.length,'Bảng tệp Unity không hợp lệ.');let found;
 for(let p=20;p<header;){check(p+12<=header,'Bảng tệp Unity bị cắt.');const offset=v.getUint32(p,true),length=v.getUint32(p+4,true),n=v.getUint32(p+8,true);check(n>0&&p+12+n<=header,'Tên tệp Unity không hợp lệ.');const name=decoder.decode(bytes.subarray(p+12,p+12+n));if(name.endsWith('/global-metadata.dat')){check(!found,'Metadata Unity bị trùng.');check(offset>=header&&length>1024&&length<=32*1024*1024&&offset+length<=MAX_FILE,'Kích thước metadata không hợp lệ.');found={offset,length};}p+=12+n;}
 check(found,'Không tìm thấy metadata của build.');return found;
}
export function compileUnityBindings(bytes,reference=unityReference){
 const v=view(bytes),u16=p=>v.getUint16(p,true),u32=p=>v.getUint32(p,true),i32=p=>v.getInt32(p,true);
 check(bytes.length>=272&&u32(0)===0xfab11baf&&u32(4)===39,'Phiên bản metadata đã đổi; cần cập nhật extension.');
 const table=i=>{const p=8+i*12,start=u32(p),size=u32(p+4),count=u32(p+8);check(start+size<=bytes.length&&count>0&&(i===2||size%count===0),'Bảng metadata không hợp lệ.');return{start,count,stride:size/count,size};};
 const strings=table(2),types=table(19),methods=table(5),parameters=table(10),images=table(20),fields=table(11);
 check(types.stride===76&&methods.stride===30&&parameters.stride===10&&images.stride===36&&fields.stride===10,'Cấu trúc bảng Unity đã đổi.');
 const names=new Map(),name=id=>{check(id<strings.size,'Chỉ số chuỗi không hợp lệ.');if(names.has(id))return names.get(id);const begin=strings.start+id,end=bytes.indexOf(0,begin);check(end>=begin&&end<strings.start+strings.size&&end-begin<16384,'Chuỗi metadata không hợp lệ.');const s=decoder.decode(bytes.subarray(begin,end));names.set(id,s);return s;};
 const typeNames=new Map();for(let i=0;i<types.count;i++){const p=types.start+i*76;typeNames.set(u16(p+8),name(u32(p+4))+'.'+name(u32(p)));}
 const alternatives=reference.memberAlternatives||[],memberFields=new Map();
 const wanted=new Map();for(const item of [...reference.methods,...alternatives.map(row=>row.getter)]){const key=[item.assembly,item.namespace,item.type,item.name].join('|');const list=wanted.get(key)||[];list.push(item);wanted.set(key,list);}
 const enumSpecs=Object.entries(reference.enums||{}),enums={},enumFields=new Map();
 const resolved={},counts={},checkedFields=new Set(),assemblies=new Set(reference.methods.map(r=>r.assembly));
 const compatible=(a,b)=>Array.isArray(b)?b.some(expected=>compatible(a,expected)):typeof a==='number'&&typeof b==='number'||a===b;
 for(let image=0;image<images.count;image++){
   const ip=images.start+image*36,assembly=name(u32(ip));if(!assemblies.has(assembly))continue;
   check(!counts[assembly],'Mô-đun Unity bị trùng.');const first=u16(ip+8),count=u16(ip+10);check(first+count<=types.count,'Dải kiểu Unity không hợp lệ.');const tokens=new Set();let max=0;
   for(let index=first;index<first+count;index++){
     const p=types.start+index*76,type=name(u32(p)),namespace=name(u32(p+4)),from=i32(p+24),n=u16(p+52);
     for(const [key,spec]of enumSpecs)if(spec.assembly===assembly&&spec.namespace===namespace&&spec.type===type){
       check(!enums[key],'Enum Unity bị trùng.');enums[key]=[];
       const first=i32(p+20),total=u16(p+56);check(first>=0&&first+total<=fields.count&&total>1&&total<=65,'Danh sách tùy chọn Unity không hợp lệ.');
       for(let j=0;j<total;j++){const fieldIndex=first+j,label=name(u32(fields.start+fieldIndex*10));if(label!=='value__')enumFields.set(fieldIndex,{key,name:label});}
     }
     for(const spec of alternatives)if(spec.assembly===assembly&&spec.namespace===namespace&&spec.type===type){
       check(!memberFields.has(spec.key),'Kiểu truy cập dữ liệu Unity bị trùng.');
       const firstField=i32(p+20),count=u16(p+56);check(firstField>=0&&firstField+count<=fields.count,'Trường truy cập dữ liệu Unity không hợp lệ.');
       let found=false;for(let f=0;f<count;f++)if(name(u32(fields.start+(firstField+f)*10))===spec.field)found=true;
       memberFields.set(spec.key,found);
     }
     if(reference.fields[type]&&(namespace.startsWith('Emberfall.')||namespace==='TMPro')){
       const firstField=i32(p+20),fieldCount=u16(p+56);check(firstField>=0&&firstField+fieldCount<=fields.count,'Trường Unity không hợp lệ.');const found=new Set();for(let f=0;f<fieldCount;f++)found.add(name(u32(fields.start+(firstField+f)*10)));for(const field of reference.fields[type])check(found.has(field),'Build mới đã đổi trường '+type+'.'+field);checkedFields.add(type);
     }
     check(n===0||from>=0&&from+n<=methods.count,'Dải phương thức không hợp lệ.');
     for(let j=0;j<n;j++){
       const mp=methods.start+(from+j)*30,token=u32(mp+18),rid=token&0xffffff;check(token>>>24===6&&rid>0&&!tokens.has(rid),'Token phương thức không hợp lệ.');tokens.add(rid);max=Math.max(max,rid);
       const expected=wanted.get([assembly,namespace,type,name(u32(mp))].join('|'));if(!expected)continue;
       const flags=u16(mp+22),returns=typeNames.get(u16(mp+6))||u16(mp+6),argsAt=i32(mp+12),argsCount=u16(mp+28);check(argsCount===0||argsAt>=0&&argsAt+argsCount<=parameters.count,'Chữ ký hàm bị cắt.');
       const args=Array.from({length:argsCount},(_,k)=>{const a=parameters.start+(argsAt+k)*10;return[name(u32(a)),typeNames.get(u16(a+8))||u16(a+8)];});
       for(const item of expected)if(flags===item.flags&&compatible(returns,item.returns)&&args.length===item.args.length&&args.every((a,k)=>a[0]===item.args[k][0]&&compatible(a[1],item.args[k][1]))){check(!resolved[item.key],'Không xác định duy nhất hàm '+type+'.'+item.name);resolved[item.key]=rid;}
     }
   }
   check(tokens.size===max&&tokens.has(1),'Bảng hàm Unity không đầy đủ.');counts[assembly]=tokens.size;
 }
 check(Object.keys(counts).length===assemblies.size,'Thiếu mô-đun Unity.');for(const type of Object.keys(reference.fields))check(checkedFields.has(type),'Thiếu kiểu Unity '+type);
 for(const item of reference.methods)check(resolved[item.key],'Không còn hàm tương thích '+item.type+'.'+item.name);
 if(enumSpecs.length){
   const defaults=table(7),data=table(8);check(defaults.stride===10&&data.stride===1,'Bảng giá trị enum Unity đã đổi.');
   const compressed=offset=>{
     let p=data.start+offset;const end=data.start+data.size;check(offset>=0&&p<end,'Giá trị enum bị cắt.');
     const byte=()=>{check(p<end,'Giá trị enum bị cắt.');return v.getUint8(p++);};
     const a=byte();let value;
     if(a<0x80)value=a;
     else if(a<0xc0)value=((a&0x7f)<<8)|byte();
     else if(a<0xe0)value=(a&0x3f)*0x1000000+byte()*0x10000+byte()*0x100+byte();
     else if(a===0xf0)value=byte()+byte()*0x100+byte()*0x10000+byte()*0x1000000;
     else throw Error('Định dạng giá trị enum Unity chưa hỗ trợ.');
     return value%2?-(Math.floor(value/2)+1):value/2;
   };
   for(let i=0;i<defaults.count;i++){const p=defaults.start+i*10,field=enumFields.get(i32(p));if(!field)continue;const id=compressed(i32(p+6));check(Number.isSafeInteger(id)&&id>=0,'Mã tùy chọn Unity không hợp lệ.');enums[field.key].push({id,name:field.name});enumFields.delete(i32(p));}
   check(enumFields.size===0,'Thiếu giá trị tùy chọn Unity.');
   for(const [key]of enumSpecs){const rows=enums[key];check(rows?.length>0&&rows.length<=64&&new Set(rows.map(r=>r.id)).size===rows.length,'Danh sách tùy chọn Unity không hợp lệ.');rows.sort((a,b)=>a.id-b.id);}
 }
 const members={};
 for(const spec of alternatives){
   check(memberFields.has(spec.key),'Thiếu kiểu cho '+spec.key);
   if(memberFields.get(spec.key))members[spec.key]={field:spec.field};
   else{check(resolved[spec.getter.key],'Build mới không còn trường hoặc getter tương thích '+spec.key);members[spec.key]={assembly:spec.assembly,getter:resolved[spec.getter.key]};}
   delete resolved[spec.getter.key];
 }
 const features={};
 for(const [key,spec] of Object.entries(reference.optionalFeatures||{})){try{features[key]=compileUnityBindings(bytes,spec);}catch(error){features[key]={error:error.message};}}
 return {counts,methods:resolved,...enumSpecs.length?{enums}:{},...alternatives.length?{members}:{},...Object.keys(features).length?{features}:{}};
}
export function validUnityBinding(binding,reference=unityReference){
 for(const [key,spec] of Object.entries(reference.optionalFeatures||{})){const feature=binding?.features?.[key];if(!feature||!(typeof feature.error==='string'||validUnityBinding(feature,spec)))return false;}
 if(!binding?.counts||!binding.methods||Object.keys(binding.counts).length!==new Set(reference.methods.map(r=>r.assembly)).size||Object.keys(binding.methods).length!==reference.methods.length)return false;
 for(const assembly of new Set(reference.methods.map(r=>r.assembly))){const n=binding.counts[assembly];if(!Number.isInteger(n)||n<1||n>200000)return false;}
 for(const key of Object.keys(reference.enums||{})){
   const rows=binding.enums?.[key];if(!Array.isArray(rows)||rows.length<1||rows.length>64||new Set(rows.map(r=>r.id)).size!==rows.length||rows.some(r=>!Number.isSafeInteger(r.id)||r.id<0||typeof r.name!=='string'||!r.name))return false;
 }
 for(const spec of reference.memberAlternatives||[]){
   const access=binding.members?.[spec.key];if(!access)return false;
   if(access.field){if(access.field!==spec.field||access.getter!=null||access.assembly!=null)return false;}
   else if(access.assembly!==spec.assembly||!Number.isInteger(access.getter)||access.getter<1||access.getter>binding.counts[spec.assembly])return false;
 }
 return reference.methods.every(item=>{const rid=binding.methods[item.key];return Number.isInteger(rid)&&rid>0&&rid<=binding.counts[item.assembly];});
}
export class UnityBuildUpdater {
 constructor({fetcher=globalThis.fetch.bind(globalThis),storage,statusStorage,reference=unityReference,now=Date.now}={}){this.fetcher=fetcher;this.storage=storage;this.statusStorage=statusStorage;this.reference=reference;this.now=now;this.pending=new Map();this.memory=new Map();this.failures=new Map();}
 async status(build,state,message){const status={build,state,message,at:this.now()};this.lastStatus=status;try{await this.statusStorage?.set({unityUpdateStatus:status});}catch{}return status;}
 async range(url,first,last){
   const abort=new AbortController(),timer=setTimeout(()=>abort.abort(),25000);
   try{
     const response=await this.fetcher(url,{headers:{Range:'bytes='+first+'-'+last},credentials:'omit',cache:'no-cache',redirect:'error',signal:abort.signal});
     check(response.status===200||response.status===206,'Không tải được metadata (HTTP '+response.status+').');
     const length=Number(response.headers.get('content-length'));check(!length||length<=MAX_FILE,'Tệp Unity quá lớn.');
     const chunks=[];let size=0;
     if(response.body?.getReader){const reader=response.body.getReader();try{while(true){const {done,value}=await reader.read();if(done)break;size+=value.length;if(size>MAX_FILE){await reader.cancel();throw Error('Tệp Unity vượt giới hạn.');}chunks.push(value);}}finally{reader.releaseLock();}}
     else{const data=new Uint8Array(await response.arrayBuffer());size=data.length;chunks.push(data);}
     check(size<=MAX_FILE,'Tệp Unity quá lớn.');const bytes=new Uint8Array(size);let at=0;for(const chunk of chunks){bytes.set(chunk,at);at+=chunk.length;}
     if(response.status===206){const match=/^bytes (\d+)-(\d+)\/(\d+)$/.exec(response.headers.get('content-range')||'');check(match&&+match[1]===first&&+match[2]>=first&&+match[2]<=last&&+match[3]<=MAX_FILE&&size===+match[2]-first+1,'Phần dữ liệu tải về không đúng vị trí.');return {bytes,base:first,whole:false};}
     return {bytes,base:0,whole:true};
   }finally{clearTimeout(timer);}
 }
 async download(build){
   const url='https://bathoangluc.online/play/Build/'+build+'/Web.data';
   let head=await this.range(url,0,65535);check(head.bytes.length>=20,'Tệp Unity bị cắt.');const header=view(head.bytes).getUint32(16,true);check(header>=20&&header<=2*1024*1024,'Bảng tệp Unity đã đổi.');
   if(head.bytes.length<header)head=await this.range(url,0,header-1);
   const {offset,length}=metadataLocation(head.bytes);
   if(head.whole){check(offset+length<=head.bytes.length,'Metadata bị cắt.');return head.bytes.subarray(offset,offset+length);}
   const data=await this.range(url,offset,offset+length-1),start=offset-data.base;check(start>=0&&start+length<=data.bytes.length,'Metadata bị cắt.');return data.bytes.subarray(start,start+length);
 }
 async resolve(build){
   check(/^[0-9a-f]{12}$/.test(build),'Mã build Unity không hợp lệ.');
   if(this.memory.has(build))return this.memory.get(build);
   if(this.pending.has(build))return this.pending.get(build);
   const failure=this.failures.get(build);if(failure&&this.now()-failure.at<60000)throw Error(failure.message);
   const pending=this.update(build).catch(async error=>{const message='Chưa tự cập nhật được build '+build+': '+error.message;this.failures.set(build,{at:this.now(),message});await this.status(build,'error',message);throw Error(message);}).finally(()=>this.pending.delete(build));
   this.pending.set(build,pending);return pending;
 }
 async update(build){
   const key='unityBinding:'+this.reference.id+':'+build;
   try{const stored=(await this.storage?.get(key))?.[key];if(stored?.reference===this.reference.id&&stored.build===build&&validUnityBinding(stored.binding,this.reference)){this.memory.set(build,stored.binding);await this.status(build,'ready','Đã dùng bộ kết nối đã lưu cho build '+build+'.');return stored.binding;}}catch{}
   await this.status(build,'checking','Đang tự cập nhật bộ kết nối cho build '+build+'…');
   const bytes=await this.download(build),binding=compileUnityBindings(bytes,this.reference);check(validUnityBinding(binding,this.reference),'Bảng kết nối chưa đầy đủ.');
   // Only validated numeric tokens are stored. Downloaded data is never executed.
   let saved=true;try{await this.storage?.set({[key]:{reference:this.reference.id,build,binding,at:this.now()}});}catch{saved=false;}
   this.memory.set(build,binding);this.failures.delete(build);await this.status(build,'ready','Đã tự cập nhật build '+build+(saved?' và lưu cho các lần sau.':' cho phiên hiện tại.'));return binding;
 }
}
let updater;
export function unityUpdater(){return updater??=(new UnityBuildUpdater({storage:globalThis.chrome?.storage?.local,statusStorage:globalThis.chrome?.storage?.session}));}
export async function getUnityUpdateStatus(){return unityUpdater().lastStatus||(await globalThis.chrome?.storage?.session?.get('unityUpdateStatus'))?.unityUpdateStatus||null;}

