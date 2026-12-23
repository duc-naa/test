export const mapKinds = {
  self:{label:'Bạn',color:'#62b5ff'}, boss:{label:'Boss',color:'#ffa45c'}, monster:{label:'Quái',color:'#ff786f'}, player:{label:'Người chơi',color:'#c5a0ff'},
  npc:{label:'NPC',color:'#ffda70'},loot:{label:'Vật phẩm rơi',color:'#6edee9'},resource:{label:'Tài nguyên',color:'#89dc8a'},
  exit:{label:'Lối ra',color:'#ffa65d'},object:{label:'Điểm tương tác',color:'#e4ebef'}
};
export function mapTransform(data,view,w,h) {
  const scale=Math.min(w/(data.width*data.tileSize),h/(data.height*data.tileSize))*view.zoom;
  return {scale,x:w/2-view.cx*scale,y:h/2-view.cy*scale};
}
export function tileAt(data,transform,x,y) {
  const tx=Math.floor((x-transform.x)/transform.scale/data.tileSize),ty=Math.floor((y-transform.y)/transform.scale/data.tileSize);
  return tx>=0&&ty>=0&&tx<data.width&&ty<data.height ? {tileX:tx,tileY:ty} : null;
}
export function walkTile(data,selection) {
  if (!selection) return null;
  const tx=selection.tileX,ty=selection.tileY;
  if(data.terrain?.[ty]?.[tx]==='1') return {tileX:tx,tileY:ty};
  if(!selection.entity) return null;
  const candidates=[];
  for(let r=1;r<=5;r++) {
    for(let y=ty-r;y<=ty+r;y++)for(let x=tx-r;x<=tx+r;x++) {
      if(Math.max(Math.abs(x-tx),Math.abs(y-ty))!==r||data.terrain?.[y]?.[x]!=='1')continue;
      candidates.push({tileX:x,tileY:y,distance:(x-tx)**2+(y-ty)**2,fromSelf:(x*data.tileSize-data.self.x)**2+(y*data.tileSize-data.self.y)**2});
    }
    if(candidates.length) return candidates.sort((a,b)=>a.distance-b.distance||a.fromSelf-b.fromSelf)[0];
  }
  return null;
}
const healthFormatter=new Intl.NumberFormat('vi-VN');
export function monsterCaption(p){
  const format=value=>Number.isFinite(Number(value))?healthFormatter.format(Number(value)):String(value??'?');
  return {title:(p.kind==='boss'?'BOSS · ':'')+p.name+(p.rank!=null?' · Cấp '+p.rank:''),health:p.hp!=null?'HP '+format(p.hp)+' / '+format(p.maxHp):''};
}
const entityKey=p=>p.kind+':'+p.id;
export class MiniMapPanel {
  constructor(get,active,run,refresh) {
    this.get=get;this.active=active;this.run=run;this.refresh=refresh;this.filters=new Set(Object.keys(mapKinds));
    const canvas=get('map-canvas');this.canvas=canvas;
    for(const [kind,meta] of Object.entries(mapKinds)) {
      const label=document.createElement('label');label.className='check';
      const box=document.createElement('input');box.type='checkbox';box.checked=true;
      const dot=document.createElement('span');dot.className='map-dot';dot.style.background=meta.color;
      const text=document.createElement('span');text.textContent=meta.label;
      label.append(box,dot,text);get('map-legend').append(label);
      box.addEventListener('change',()=>{box.checked?this.filters.add(kind):this.filters.delete(kind);this.render(active());});
    }
    get('read-map').addEventListener('click',refresh);
    get('map-zoom-in').addEventListener('click',()=>this.zoom(1.5));
    get('map-zoom-out').addEventListener('click',()=>this.zoom(1/1.5));
    get('map-fit').addEventListener('click',()=>{const r=active();if(r?.minimap){r.mapView=this.defaultView(r.minimap);this.render(r);}});
    get('map-center').addEventListener('click',()=>{const r=active();if(r?.minimap){r.mapView.cx=r.minimap.self.x;r.mapView.cy=r.minimap.self.y;this.render(r);}});
    get('map-search').addEventListener('input',()=>this.render(active()));
    get('map-labels').addEventListener('change',()=>this.draw(active()));
    get('map-x').addEventListener('change',()=>this.selectInput());get('map-y').addEventListener('change',()=>this.selectInput());
    get('map-go').addEventListener('click',()=>{
      const r=active(),m=r?.minimap,t=m&&walkTile(m,r.mapSelection);if(!t||!this.fresh(r)||(r.mapSelection?.entity&&!this.selectedEntity(r)))return;
      run('mapMove',{...this.query(m),tileX:t.tileX,tileY:t.tileY,pauseAttack:get('map-pause-attack').checked});
    });
    get('map-interact').addEventListener('click',()=>{
      const r=active(),m=r?.minimap,p=this.selectedEntity(r);if(!p||!this.fresh(r))return;
      run('mapInteract',{...this.query(m),kind:p.kind,id:p.id});
    });
    get('map-stop').addEventListener('click',()=>run('mapStop'));
    canvas.addEventListener('pointerdown',event=>{
      const r=active();if(!r?.minimap||r.busy)return;
      this.drag={record:r,id:event.pointerId,x:event.clientX,y:event.clientY,cx:r.mapView.cx,cy:r.mapView.cy,moved:false};canvas.setPointerCapture(event.pointerId);
    });
    canvas.addEventListener('pointermove',event=>{
      const r=active();if(!r?.minimap||!this.transform)return;
      const rect=canvas.getBoundingClientRect(),x=event.clientX-rect.left,y=event.clientY-rect.top;
      if(this.drag) {
        const dx=event.clientX-this.drag.x,dy=event.clientY-this.drag.y;
        if(Math.hypot(dx,dy)>4)this.drag.moved=true;
        if(this.drag.moved){r.mapView.cx=this.drag.cx-dx/this.transform.scale;r.mapView.cy=this.drag.cy-dy/this.transform.scale;this.draw(r);}
      } else {
        const p=this.hit(r,x,y)[0];const t=tileAt(r.minimap,this.transform,x,y);
        get('map-hover').textContent=p ? mapKinds[p.kind].label+' · '+p.name : t ? 'Ô '+t.tileX+', '+t.tileY+' · '+(r.minimap.terrain[t.tileY][t.tileX]==='1'?'Đi được':'Bị chặn') : '';
      }
    });
    canvas.addEventListener('pointerup',event=>{
      const drag=this.drag;this.drag=null;if(!drag||drag.id!==event.pointerId||drag.moved)return;
      const r=active(),rect=canvas.getBoundingClientRect(),x=event.clientX-rect.left,y=event.clientY-rect.top;
      if(!r?.minimap||drag.record!==r)return;
      const tile=tileAt(r.minimap,this.transform,x,y);if(!tile)return;
      const hit=event.shiftKey?[]:this.hit(r,x,y);
      r.mapSelection={...tile,entity:hit[0]?entityKey(hit[0]):null,candidates:hit.map(entityKey)};this.render(r);
    });
    canvas.addEventListener('pointercancel',()=>{this.drag=null;});
    canvas.addEventListener('keydown',event=>{
      const r=active(),m=r?.minimap;if(!m||!['ArrowUp','ArrowDown','ArrowLeft','ArrowRight'].includes(event.key))return;
      event.preventDefault();const t=r.mapSelection||{tileX:Math.floor(m.self.x/m.tileSize),tileY:Math.floor(m.self.y/m.tileSize)};
      const dx=event.key==='ArrowLeft'?-1:event.key==='ArrowRight'?1:0,dy=event.key==='ArrowUp'?-1:event.key==='ArrowDown'?1:0;
      r.mapSelection={tileX:Math.max(0,Math.min(m.width-1,t.tileX+dx)),tileY:Math.max(0,Math.min(m.height-1,t.tileY+dy))};this.render(r);
    });
    globalThis.addEventListener?.('resize',()=>this.draw(active()));
  }
  query(m){return {mapId:m.mapId,shard:m.shard,terrainKey:m.terrainKey,readAt:m.at};}
  defaultView(m){return {zoom:1,cx:m.width*m.tileSize/2,cy:m.height*m.tileSize/2};}
  fresh(r){return !!r?.minimap&&!r.mapError&&(!Number.isInteger(r.liveMapId)||r.liveMapId===r.minimap.mapId)&&((r.liveConnected&&!r.liveMapPaused)||Date.now()-r.minimap.at<=20000)&&!r.busy&&!r.battleReading;}
  points(r){return r?.minimap ? [r.minimap.self,...r.minimap.points].filter(p=>this.filters.has(p.kind)) : [];}
  selectedEntity(r){return r?.minimap?.points.find(p=>entityKey(p)===r.mapSelection?.entity);}
  zoom(factor){const r=this.active();if(!r?.minimap)return;r.mapView.zoom=Math.max(1,Math.min(10,r.mapView.zoom*factor));this.render(r);}
  selectInput(){const r=this.active(),m=r?.minimap;if(!m)return;const x=this.get('map-x').valueAsNumber,y=this.get('map-y').valueAsNumber;if(Number.isInteger(x)&&Number.isInteger(y)&&x>=0&&x<m.width&&y>=0&&y<m.height){r.mapSelection={tileX:x,tileY:y};this.render(r);}}
  hit(r,x,y){const t=this.transform;return this.points(r).filter(p=>p.kind!=='self').map(p=>this.pose(r,p)).map(p=>({p,d:Math.hypot(p.x*t.scale+t.x-x,p.y*t.scale+t.y-y)})).filter(p=>p.d<=11).sort((a,b)=>a.d-b.d).map(p=>p.p);}
  render(r) {
    const get=this.get,m=r?.minimap,locked=!this.fresh(r);
    get('map-status').textContent=r?.mapError ? 'Chưa xác nhận bản đồ: '+r.mapError : !m ? 'Chưa có dữ liệu bản đồ.' :
      m.name+' · Khu '+(m.shard+1)+' · '+m.width+' × '+m.height+' ô · Bạn: '+Math.round(m.self.x)+', '+Math.round(m.self.y)+(locked&&!r?.mapReading&&!r?.busy?' · Chờ dữ liệu mới':'');
    if(r?.mapReading&&!m)get('map-status').textContent='Đang đọc bản đồ…';
    get('map-time').textContent=m?'Đọc lúc '+new Date(m.at).toLocaleTimeString('vi-VN')+' · Nền sáng: đi được; nền tối: bị chặn.':'';
    get('map-warnings').textContent=m?.warnings?.length?'Lớp chưa đọc được: '+m.warnings.join(' · '):'';
    for(const id of ['map-zoom-in','map-zoom-out','map-fit','map-center','map-x','map-y'])get(id).disabled=!m;
    get('read-map').disabled=!!(r?.busy||r?.mapReading||r?.battleReading);
    get('map-stop').disabled=!r||!!r.busy||!!r.battleReading;
    const currentEntity=this.selectedEntity(r);
    if(currentEntity&&r.mapSelection){r.mapSelection.tileX=Math.floor(currentEntity.x/m.tileSize);r.mapSelection.tileY=Math.floor(currentEntity.y/m.tileSize);}
    get('map-go').disabled=locked||!!(r?.mapSelection?.entity&&!currentEntity)||!walkTile(m,r?.mapSelection);
    const entity=this.selectedEntity(r);
    get('map-interact').disabled=locked||!['monster','boss','npc'].includes(entity?.kind);
    get('map-interact').textContent=['monster','boss'].includes(entity?.kind)?'Chọn quái làm mục tiêu':'Tương tác NPC';
    if(m){
      if(!r.mapView)r.mapView=this.defaultView(m);
      get('map-x').max=m.width-1;get('map-y').max=m.height-1;
      if(document.activeElement!==get('map-x'))get('map-x').value=r.mapSelection?.tileX??'';
      if(document.activeElement!==get('map-y'))get('map-y').value=r.mapSelection?.tileY??'';
    }
    let selected='Bấm dấu chấm để xem thông tin; bấm ô trống để chọn vị trí.';
    if(r?.mapSelection&&m) {
      const t=r.mapSelection,walk=m.terrain?.[t.tileY]?.[t.tileX]==='1';
      selected='Ô '+t.tileX+', '+t.tileY+' · '+(walk?'Đi được':'Bị chặn')+(entity?' · '+mapKinds[entity.kind].label+' · '+entity.name:'');
      if(entity){if(entity.role)selected+=' · '+entity.role;if(entity.rank!=null)selected+=' · Cấp '+entity.rank;if(entity.hp!=null)selected+=' · HP '+entity.hp+(entity.maxHp!=null?'/'+entity.maxHp:'');if(entity.elite)selected+=' · Tinh anh';}
      else if(t.entity)selected+=' · Mục tiêu đã rời vị trí/biến mất';
      const target=walkTile(m,t);if(target&&!walk)selected+=' · Nút Đi đến sẽ chọn ô đi được gần nhất';
    }
    get('map-selected').textContent=selected;
    const choices=get('map-overlap');choices.replaceChildren();
    if((r?.mapSelection?.candidates?.length||0)>1)for(const key of r.mapSelection.candidates){const p=m.points.find(p=>entityKey(p)===key);if(!p)continue;const b=document.createElement('button');b.type='button';b.textContent=mapKinds[p.kind].label+' · '+p.name;b.addEventListener('click',()=>this.pickEntity(r,p));choices.append(b);}
    this.list(r);this.draw(r);
  }
  pickEntity(r,p){const m=r.minimap;r.mapSelection={tileX:Math.floor(p.x/m.tileSize),tileY:Math.floor(p.y/m.tileSize),entity:entityKey(p)};this.render(r);}
  list(r){
    const get=this.get,target=get('map-entities');if(!r?.minimap){target.replaceChildren();return;}
    const needle=get('map-search').value.trim().toLocaleLowerCase('vi-VN');
    const points=this.points(r).filter(p=>p.kind!=='self'&&(!needle||(mapKinds[p.kind].label+' '+p.name).toLocaleLowerCase('vi-VN').includes(needle))).sort((a,b)=>Math.hypot(a.x-r.minimap.self.x,a.y-r.minimap.self.y)-Math.hypot(b.x-r.minimap.self.x,b.y-r.minimap.self.y));
    get('map-count').textContent=points.length+' điểm'+(points.length>100?' · Hiện 100 điểm gần nhất':'');
    const scroll=target.scrollTop,keep=new Set(),buttons=r.mapButtons??=new Map();
    for(const p of points.slice(0,100)){
      const key=entityKey(p);keep.add(key);let b=buttons.get(key);
      if(!b){b=document.createElement('button');b.type='button';b.addEventListener('click',()=>{const current=r.minimap.points.find(item=>entityKey(item)===key);if(current)this.pickEntity(r,current);});buttons.set(key,b);}
      b.textContent=(['monster','boss'].includes(p.kind)?monsterCaption(p).title+' · '+monsterCaption(p).health:mapKinds[p.kind].label+' · '+p.name)+' · '+Math.round(p.x)+', '+Math.round(p.y);
      if(b.parentNode!==target)target.append(b);
    }
    for(const [key,b]of buttons)if(!keep.has(key)){b.remove();buttons.delete(key);}
    // Remove buttons belonging to another account while reusing this account's nodes.
    for(const b of Array.from(target.children))if(![...buttons.values()].includes(b))b.remove();
    target.scrollTop=scroll;
  }
  pose(r,p,now=globalThis.performance?.now?.()??Date.now()) {
    const motion=r.mapMotion?.points.get(entityKey(p));if(!motion)return p;
    const t=Math.max(0,Math.min(1,(now-motion.start)/motion.duration));
    return {...p,x:motion.x+(motion.toX-motion.x)*t,y:motion.y+(motion.toY-motion.y)*t};
  }
  prepareMotion(r,now) {
    const m=r.minimap;if(r.mapMotion?.at===m.at)return;
    const previous=r.mapMotion,continuing=previous?.mapId===m.mapId&&previous?.shard===m.shard;
    const duration=continuing?Math.max(250,Math.min(1800,m.at-previous.at)):0;
    const points=new Map();let moving=false;
    for(const p of [m.self,...m.points]){
      const old=continuing&&previous.points.get(entityKey(p));
      const prior=old?this.pose(r,p,now):p;
      const distance=Math.hypot(prior.x-p.x,prior.y-p.y),far=distance>m.tileSize*12;
      if(!far&&distance>.01)moving=true;
      points.set(entityKey(p),{x:far?p.x:prior.x,y:far?p.y:prior.y,toX:p.x,toY:p.y,start:now,duration:duration||1});
    }
    r.mapMotion={mapId:m.mapId,shard:m.shard,at:m.at,points,end:moving?now+duration:now};
  }
  draw(r){
    const canvas=this.canvas,ctx=canvas.getContext('2d'),rect=canvas.getBoundingClientRect();if(!ctx||!rect.width||!r?.minimap)return;
    const ratio=Math.min(globalThis.devicePixelRatio||1,2),w=rect.width,h=rect.height;
    const width=Math.round(w*ratio),height=Math.round(h*ratio);
    if(canvas.width!==width)canvas.width=width;if(canvas.height!==height)canvas.height=height;
    ctx.setTransform(ratio,0,0,ratio,0,0);ctx.fillStyle='#101916';ctx.fillRect(0,0,w,h);
    const m=r.minimap,view=r.mapView||(r.mapView=this.defaultView(m)),now=globalThis.performance?.now?.()??Date.now();
    this.prepareMotion(r,now);
    const t=this.transform=mapTransform(m,view,w,h),rasterKey=m.terrainKey+':'+(m.terrainVersion??'legacy');
    if(!r.mapRaster||r.mapRasterKey!==rasterKey){
      const image=document.createElement('canvas');image.width=m.width;image.height=m.height;const ic=image.getContext('2d'),pixels=ic.createImageData(m.width,m.height);
      for(let y=0;y<m.height;y++)for(let x=0;x<m.width;x++){const i=(y*m.width+x)*4;pixels.data.set(m.terrain[y][x]==='1'?[77,105,88,255]:[29,41,36,255],i);}
      ic.putImageData(pixels,0,0);r.mapRaster=image;r.mapRasterKey=rasterKey;
    }
    ctx.imageSmoothingEnabled=false;ctx.drawImage(r.mapRaster,t.x,t.y,m.width*m.tileSize*t.scale,m.height*m.tileSize*t.scale);
    const cell=m.tileSize*t.scale;
    if(cell>=12){ctx.strokeStyle='#ffffff12';ctx.lineWidth=1;ctx.beginPath();for(let x=0;x<=m.width;x++){const at=t.x+x*cell;if(at>=0&&at<=w){ctx.moveTo(at,t.y);ctx.lineTo(at,t.y+m.height*cell);}}for(let y=0;y<=m.height;y++){const at=t.y+y*cell;if(at>=0&&at<=h){ctx.moveTo(t.x,at);ctx.lineTo(t.x+m.width*cell,at);}}ctx.stroke();}
    const visible=this.points(r).map(p=>this.pose(r,p,now)).filter(p=>{const x=t.x+p.x*t.scale,y=t.y+p.y*t.scale;return x>=0&&y>=0&&x<=w&&y<=h;});
    // Render the avatar last so dense monster groups cannot cover it.
    visible.sort((a,b)=>(a.kind==='self')-(b.kind==='self'));
    for(const p of visible){const x=t.x+p.x*t.scale,y=t.y+p.y*t.scale;ctx.beginPath();ctx.arc(x,y,p.kind==='self'?6:p.kind==='boss'?7:4,0,Math.PI*2);ctx.fillStyle=mapKinds[p.kind].color;ctx.fill();ctx.strokeStyle=p.kind==='self'?'#ffffff':'#102019';ctx.lineWidth=p.kind==='self'||p.kind==='boss'?2:1;ctx.stroke();}
    const selected=this.selectedEntity(r),selection=r.mapSelection;
    if(selection){const pose=selected?this.pose(r,selected,now):null,x=t.x+(pose?pose.x:(selection.tileX+.5)*m.tileSize)*t.scale,y=t.y+(pose?pose.y:(selection.tileY+.5)*m.tileSize)*t.scale;ctx.strokeStyle='#fff';ctx.lineWidth=2;ctx.strokeRect(x-cell/2,y-cell/2,cell,cell);ctx.beginPath();ctx.arc(x,y,10,0,Math.PI*2);ctx.stroke();}
    if(this.get('map-labels').checked){
      const labels=visible.filter(p=>['monster','boss'].includes(p.kind)||entityKey(p)===selection?.entity).sort((a,b)=>Number(entityKey(b)===selection?.entity)-Number(entityKey(a)===selection?.entity)||Number(b.kind==='boss')-Number(a.kind==='boss')||Math.hypot(a.x-m.self.x,a.y-m.self.y)-Math.hypot(b.x-m.self.x,b.y-m.self.y));
      const occupied=[];let count=0;const cap=view.zoom>=2?100:45;
      for(const p of labels){if(count>=cap&&p.kind!=='boss'&&entityKey(p)!==selection?.entity)continue;
        const x=t.x+p.x*t.scale,y=t.y+p.y*t.scale,info=monsterCaption(p);
        ctx.font='600 11px Segoe UI';const title=info.title.length>40?info.title.slice(0,39)+'…':info.title;
        const width=Math.min(w-8,Math.max(80,Math.ceil(ctx.measureText(title).width)+12,Math.ceil(ctx.measureText(info.health).width)+12)),height=p.hp!=null?39:21;
        const candidates=[[x+10,y-height-5],[x+10,y+8],[x-width-10,y-height-5],[x-width/2,y-height-16]];let box;
        for(const [bx,by]of candidates){const b={x:Math.max(4,Math.min(w-width-4,bx)),y:Math.max(4,Math.min(h-height-4,by)),w:width,h:height};if(!occupied.some(o=>b.x<o.x+o.w+3&&b.x+b.w+3>o.x&&b.y<o.y+o.h+3&&b.y+b.h+3>o.y)){box=b;break;}}
        if(!box&&p.kind!=='boss'&&entityKey(p)!==selection?.entity)continue;
        box??={x:Math.max(4,Math.min(w-width-4,x+10)),y:Math.max(4,y-height-5),w:width,h:height};occupied.push(box);count++;
        ctx.fillStyle='#101916e8';ctx.fillRect(box.x,box.y,width,height);ctx.strokeStyle=mapKinds[p.kind].color;ctx.lineWidth=1;ctx.strokeRect(box.x+.5,box.y+.5,width-1,height-1);
        ctx.fillStyle=p.kind==='boss'?'#ffca8b':'#f0f6f2';ctx.fillText(title,box.x+6,box.y+13,width-12);
        if(p.hp!=null){const hp=Math.max(0,Math.min(1,Number(p.hp)/Math.max(1,Number(p.maxHp)||1)));ctx.fillStyle='#533d3b';ctx.fillRect(box.x+6,box.y+18,width-12,4);ctx.fillStyle=p.kind==='boss'?'#ffa45c':'#84d19d';ctx.fillRect(box.x+6,box.y+18,(width-12)*hp,4);ctx.font='10px Segoe UI';ctx.fillStyle='#d6e4db';ctx.fillText(info.health,box.x+6,box.y+33,width-12);}
      }
    }
    if(r.mapError||((!r.liveConnected||r.liveMapPaused)&&Date.now()-m.at>20000)){ctx.fillStyle='#101916bb';ctx.fillRect(0,0,w,h);ctx.fillStyle='#fff';ctx.fillText('Dữ liệu cũ · Bấm Cập nhật bản đồ',16,28);}
    if(r.mapMotion.end>now&&!this.frame&&globalThis.requestAnimationFrame&&!document.hidden){this.frame=requestAnimationFrame(()=>{this.frame=0;const active=this.active();if(active?.minimap&&!this.get('map-canvas').closest?.('[hidden]'))this.draw(active);});}
  }
}
