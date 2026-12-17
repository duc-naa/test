import { walkingMaps } from './world-travel.mjs';
import { worldExits } from './world-exits.mjs';
// Region centers from the game's worldmap_layout and worldmap_na_layout.
const positions={"0":{"x":924.69,"y":935.61},"1":{"x":1060.41,"y":916.11},"2":{"x":934.44,"y":1066.65},"5":{"x":948.87,"y":1328.3400000000001},"6":{"x":507.78000000000003,"y":940.2900000000001},"7":{"x":706.2900000000001,"y":741.39},"8":{"x":924.69,"y":649.35},"9":{"x":508.17,"y":1071.33},"10":{"x":648.1800000000001,"y":945.36},"11":{"x":386.49,"y":252.33},"13":{"x":783.9,"y":935.61},"14":{"x":924.69,"y":795.21},"15":{"x":939.51,"y":1197.69},"16":{"x":508.17,"y":1202.3700000000001},"17":{"x":948.87,"y":358.8},"18":{"x":701.61,"y":1032.72},"19":{"x":827.97,"y":683.6700000000001},"20":{"x":1104.0900000000001,"y":262.08},"21":{"x":929.76,"y":503.88},"22":{"x":386.49,"y":120.9},"23":{"x":508.17,"y":1333.41},"25":{"x":522.6,"y":1473.81},"26":{"x":105.3,"y":1469.13},"27":{"x":105.69,"y":1347.45},"28":{"x":110.37,"y":1201.98},"29":{"x":110.37,"y":1037.4},"30":{"x":260.52,"y":1207.05},"31":{"x":250.77,"y":1037.4},"32":{"x":381.81,"y":1221.8700000000001},"33":{"x":381.81,"y":1037.4},"34":{"x":212.16,"y":1120.08},"35":{"x":270.27,"y":1318.5900000000001},"39":{"x":852.15,"y":859.95},"40":{"x":1775.375,"y":518.5},"41":{"x":1499.125,"y":374.85},"42":{"x":1467.925,"y":666.375},"43":{"x":1745.15,"y":803.2},"44":{"x":2112.075,"y":591.625},"45":{"x":2018.15,"y":355.35},"46":{"x":2077.95,"y":816.525},"70":{"x":561.21,"y":736.71},"71":{"x":420.81,"y":736.71},"72":{"x":561.21,"y":635.3100000000001},"73":{"x":590.07,"y":547.5600000000001},"74":{"x":735.5400000000001,"y":547.5600000000001},"75":{"x":590.07,"y":445.77000000000004},"76":{"x":590.46,"y":324.48},"77":{"x":386.88,"y":446.16},"78":{"x":840.84,"y":595.9200000000001},"79":{"x":674.7,"y":649.35},"80":{"x":602.16,"y":1004.64},"106":{"x":964.69,"y":893.61}};
export function drawAtlas(board,catalog,choose){
  const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');
  svg.setAttribute('aria-hidden','true');
  board.replaceChildren(svg);
  board.style.width='2400px';
  board.style.height='1600px';
  const nodes=new Map();
  let extra=0;
  for(const [id,name]of Object.entries(catalog.mapIds)){
    const pos=positions[id] ?? {x:1350+(extra++%5)*180,y:1150+Math.floor((extra-1)/5)*70};
    const button=document.createElement('button');
    button.type='button';
    const title=document.createElement('span'),note=document.createElement('small');
    title.textContent=name;note.textContent=walkingMaps.includes(Number(id))?'Đi qua cửa map bên cạnh':'';
    button.append(title,note);
    button.style.left=pos.x+'px';button.style.top=pos.y+'px';
    button.onclick=()=>choose(name);board.append(button);
    nodes.set(Number(id),{...pos,button,note,name});
  }
  const seen=new Set();
  for(const [id,targets]of Object.entries(worldExits)){
    const from=nodes.get(Number(id));
    for(const target of targets){
      const to=nodes.get(target),key=[Number(id),target].sort((a,b)=>a-b).join('/');
      if(!from||!to||from===to||seen.has(key))continue;
      seen.add(key);
      const line=document.createElementNS(svg.namespaceURI,'line');
      for(const [key,value]of Object.entries({x1:from.x,y1:from.y,x2:to.x,y2:to.y}))line.setAttribute(key,value);
      svg.append(line);
    }
  }
  const viewport=board.parentElement;
  let scale=1,panX=0,panY=0,drag=null,moved=false;
  const paint=()=>{board.style.transform='translate('+panX+'px,'+panY+'px) scale('+scale+')';};
  function zoom(factor,x=viewport.clientWidth/2,y=viewport.clientHeight/2){
    const next=Math.max(.22,Math.min(2,scale*factor)),ratio=next/scale;
    panX=x-(x-panX)*ratio;panY=y-(y-panY)*ratio;scale=next;paint();
  }
  nodes.center=id=>{const node=nodes.get(id);if(!node)return;scale=.95;panX=viewport.clientWidth/2-node.x*scale;panY=viewport.clientHeight/2-node.y*scale;paint();};
  nodes.zoom=zoom;
  nodes.fit=()=>{scale=Math.min(viewport.clientWidth/2400,viewport.clientHeight/1600);panX=0;panY=0;paint();};
  viewport.onwheel=e=>{e.preventDefault();const box=viewport.getBoundingClientRect();zoom(e.deltaY<0?1.15:1/1.15,e.clientX-box.left,e.clientY-box.top);};
  viewport.onpointerdown=e=>{if(e.button!==0)return;drag={x:e.clientX,y:e.clientY,px:panX,py:panY};moved=false;};
  viewport.onpointermove=e=>{
    if(!drag)return;
    const dx=e.clientX-drag.x,dy=e.clientY-drag.y;
    if(Math.hypot(dx,dy)>5){moved=true;viewport.setPointerCapture(e.pointerId);}
    if(moved){panX=drag.px+dx;panY=drag.py+dy;paint();}
  };
  viewport.onpointerup=viewport.onpointercancel=()=>{drag=null;};
  viewport.onclick=e=>{if(moved){e.preventDefault();e.stopPropagation();}};
  viewport.addEventListener('click',e=>{if(moved){e.stopImmediatePropagation();moved=false;}},{capture:true});
  nodes.fit();
  return nodes;
}
