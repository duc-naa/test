import { worldExits } from './world-exits.mjs';

// Logical grid positions for the published world directory.
const cells = {
  106:[0,1],39:[0,3],0:[1,2],1:[1,1],14:[2,1],2:[1,3],13:[2,3],
  18:[2,4],15:[1,4],5:[1,5],23:[2,5],16:[3,5],9:[3,4],6:[3,3],
  10:[2.5,3.5],7:[3,2],8:[3,1],19:[4,2],21:[4,1],17:[5,1],
  20:[5,0],11:[6,1],22:[7,1],77:[6,2],73:[6,3],72:[5,3],
  70:[4,3],71:[4,4],79:[5,4],78:[5,5],74:[7,3],75:[6,4],76:[7,4],
  40:[0,7],41:[1,7],42:[2,7],43:[3,7],45:[0,8],44:[1,8],46:[3,8],80:[5,7]
};

// Route longer links around labels that lie between their endpoints.
const bends = {
  '13/70':[[2.35,2.55],[3.65,2.55]],
  '7/14':[[2.4,1.65]],
  '44/46':[[1.5,8.2],[2.6,8.2]]
};

export function drawAtlas(board, catalog, choose) {
  const svg = document.createElementNS('http://www.w3.org/2000/svg','svg');
  svg.setAttribute('aria-hidden','true');
  board.replaceChildren(svg);
  const nodes = new Map();
  let extra = 0;
  for (const [id,name] of Object.entries(catalog.mapIds)) {
    const [col,row] = cells[id] ?? [extra++ % 6,9 + Math.floor((extra-1)/6)];
    const x = 72 + col*152, y = 28 + row*78;
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = name;
    button.style.left = x+'px';
    button.style.top = y+'px';
    button.onclick = () => choose(name);
    board.append(button);
    nodes.set(Number(id),{x,y,button,name});
  }
  board.style.width = Math.max(...Array.from(nodes.values(),n=>n.x+72))+'px';
  board.style.height = Math.max(...Array.from(nodes.values(),n=>n.y+28))+'px';
  const seen = new Set();
  for (const [id,destinations] of Object.entries(catalog.exits ?? worldExits)) {
    const from = nodes.get(Number(id));
    for (const dest of destinations) {
      const to = nodes.get(dest), key = [Number(id),dest].sort((a,b)=>a-b).join('/');
      if (!from || !to || from===to || seen.has(key)) continue;
      seen.add(key);
      const line = document.createElementNS(svg.namespaceURI,'polyline');
      const turns = (bends[key] ?? []).map(([col,row])=>[72+col*152,28+row*78]);
      if (Number(id)>dest) turns.reverse();
      line.setAttribute('points',[[from.x,from.y],...turns,[to.x,to.y]].map(pair=>pair.join(',')).join(' '));
      line.setAttribute('fill','none');
      svg.append(line);
    }
  }
  return nodes;
}
