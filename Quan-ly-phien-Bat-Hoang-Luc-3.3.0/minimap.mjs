export const mapKinds = {
  self:{label:'Bạn',color:'#62b5ff'}, monster:{label:'Quái',color:'#ff786f'}, player:{label:'Người chơi',color:'#c5a0ff'},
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
  fresh(r){return !!r?.minimap&&!r.mapError&&Date.now()-r.minimap.at<=20000&&!r.busy&&!r.mapReading&&!r.battleReading;}
  points(r){return r?.minimap ? [r.minimap.self,...r.minimap.points].filter(p=>this.filters.has(p.kind)) : [];}
  selectedEntity(r){return r?.minimap?.points.find(p=>entityKey(p)===r.mapSelection?.entity);}
  zoom(factor){const r=this.active();if(!r?.minimap)return;r.mapView.zoom=Math.max(1,Math.min(10,r.mapView.zoom*factor));this.render(r);}
  selectInput(){const r=this.active(),m=r?.minimap;if(!m)return;const x=this.get('map-x').valueAsNumber,y=this.get('map-y').valueAsNumber;if(Number.isInteger(x)&&Number.isInteger(y)&&x>=0&&x<m.width&&y>=0&&y<m.height){r.mapSelection={tileX:x,tileY:y};this.render(r);}}
  hit(r,x,y){const t=this.transform;return this.points(r).filter(p=>p.kind!=='self').map(p=>({p,d:Math.hypot(p.x*t.scale+t.x-x,p.y*t.scale+t.y-y)})).filter(p=>p.d<=11).sort((a,b)=>a.d-b.d).map(p=>p.p);}
  render(r) {
    const get=this.get,m=r?.minimap,locked=!this.fresh(r);
    get('map-status').textContent=r?.mapError ? 'Chưa xác nhận bản đồ: '+r.mapError : !m ? 'Chưa có dữ liệu bản đồ.' :
      m.name+' · Khu '+(m.shard+1)+' · '+m.width+' × '+m.height+' ô · Bạn: '+Math.round(m.self.x)+', '+Math.round(m.self.y)+(locked&&!r?.mapReading&&!r?.busy?' · Chờ dữ liệu mới':'');
    if(r?.mapReading)get('map-status').textContent='Đang đọc bản đồ… '+(m?m.name:'');
    get('map-time').textContent=m?'Đọc lúc '+new Date(m.at).toLocaleTimeString('vi-VN')+' · Nền sáng: đi được; nền tối: bị chặn.':'';
    get('map-warnings').textContent=m?.warnings?.length?'Lớp chưa đọc được: '+m.warnings.join(' · '):'';
    for(const id of ['map-zoom-in','map-zoom-out','map-fit','map-center','map-x','map-y'])get(id).disabled=!m;
    get('read-map').disabled=!!(r?.busy||r?.mapReading||r?.battleReading);
    get('map-stop').disabled=!r||!!r.busy||!!r.mapReading||!!r.battleReading;
    const currentEntity=this.selectedEntity(r);
    if(currentEntity&&r.mapSelection){r.mapSelection.tileX=Math.floor(currentEntity.x/m.tileSize);r.mapSelection.tileY=Math.floor(currentEntity.y/m.tileSize);}
    get('map-go').disabled=locked||!!(r?.mapSelection?.entity&&!currentEntity)||!walkTile(m,r?.mapSelection);
    const entity=this.selectedEntity(r);
    get('map-interact').disabled=locked||!['monster','npc'].includes(entity?.kind);
    get('map-interact').textContent=entity?.kind==='monster'?'Chọn quái làm mục tiêu':'Tương tác NPC';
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
  list(r){const get=this.get,target=get('map-entities');target.replaceChildren();if(!r?.minimap)return;
    const needle=get('map-search').value.trim().toLocaleLowerCase('vi-VN');
    const points=this.points(r).filter(p=>p.kind!=='self'&&(!needle||(mapKinds[p.kind].label+' '+p.name).toLocaleLowerCase('vi-VN').includes(needle))).sort((a,b)=>Math.hypot(a.x-r.minimap.self.x,a.y-r.minimap.self.y)-Math.hypot(b.x-r.minimap.self.x,b.y-r.minimap.self.y));
    get('map-count').textContent=points.length+' điểm'+(points.length>100?' · Danh sách hiển thị 100 điểm gần nhất':'');
    for(const p of points.slice(0,100)){const b=document.createElement('button');b.type='button';b.textContent=mapKinds[p.kind].label+' · '+p.name+' · '+Math.round(p.x)+', '+Math.round(p.y);b.addEventListener('click',()=>this.pickEntity(r,p));target.append(b);}
  }
  draw(r){const canvas=this.canvas,ctx=canvas.getContext('2d'),rect=canvas.getBoundingClientRect();if(!ctx||!rect.width)return;
    const ratio=Math.min(globalThis.devicePixelRatio||1,2),w=rect.width,h=rect.height;canvas.width=Math.round(w*ratio);canvas.height=Math.round(h*ratio);ctx.scale(ratio,ratio);ctx.fillStyle='#101916';ctx.fillRect(0,0,w,h);
    const m=r?.minimap;if(!m)return;const view=r.mapView||(r.mapView=this.defaultView(m));const t=this.transform=mapTransform(m,view,w,h);
    if(!r.mapRaster||r.mapRasterKey!==m.terrainKey||r.mapRasterRows!==m.terrain){const image=document.createElement('canvas');image.width=m.width;image.height=m.height;const ic=image.getContext('2d'),pixels=ic.createImageData(m.width,m.height);for(let y=0;y<m.height;y++)for(let x=0;x<m.width;x++){const i=(y*m.width+x)*4,walk=m.terrain[y][x]==='1';pixels.data.set(walk?[77,105,88,255]:[29,41,36,255],i);}ic.putImageData(pixels,0,0);r.mapRaster=image;r.mapRasterKey=m.terrainKey;r.mapRasterRows=m.terrain;}
    ctx.imageSmoothingEnabled=false;ctx.drawImage(r.mapRaster,t.x,t.y,m.width*m.tileSize*t.scale,m.height*m.tileSize*t.scale);
    const cell=m.tileSize*t.scale;
    if(cell>=12){ctx.strokeStyle='#ffffff12';ctx.lineWidth=1;ctx.beginPath();for(let x=0;x<=m.width;x++){const at=t.x+x*cell;if(at>=0&&at<=w){ctx.moveTo(at,t.y);ctx.lineTo(at,t.y+m.height*cell);}}for(let y=0;y<=m.height;y++){const at=t.y+y*cell;if(at>=0&&at<=h){ctx.moveTo(t.x,at);ctx.lineTo(t.x+m.width*cell,at);}}ctx.stroke();}
    for(const p of this.points(r)){const x=t.x+p.x*t.scale,y=t.y+p.y*t.scale;if(x<0||y<0||x>w||y>h)continue;ctx.beginPath();ctx.arc(x,y,p.kind==='self'?6:4,0,Math.PI*2);ctx.fillStyle=mapKinds[p.kind].color;ctx.fill();ctx.strokeStyle=p.kind==='self'?'#ffffff':'#102019';ctx.lineWidth=p.kind==='self'?2:1;ctx.stroke();}
    const selected=this.selectedEntity(r),s=r.mapSelection;if(s){const x=t.x+(selected?selected.x:(s.tileX+.5)*m.tileSize)*t.scale,y=t.y+(selected?selected.y:(s.tileY+.5)*m.tileSize)*t.scale;ctx.strokeStyle='#fff';ctx.lineWidth=2;ctx.strokeRect(x-cell/2,y-cell/2,cell,cell);ctx.beginPath();ctx.arc(x,y,10,0,Math.PI*2);ctx.stroke();}
    if(r.mapError||Date.now()-m.at>20000){ctx.fillStyle='#101916bb';ctx.fillRect(0,0,w,h);ctx.fillStyle='#fff';ctx.font='14px Segoe UI';ctx.fillText('Dữ liệu cũ · Bấm Cập nhật bản đồ',16,28);}
  }
}
