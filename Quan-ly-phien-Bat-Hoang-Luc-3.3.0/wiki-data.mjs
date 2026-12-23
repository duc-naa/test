import { catalog } from './catalog.mjs';

const base = 'https://bathoangluc.online/wiki/data/';
let directory;

async function wikiFile(path) {
  const response = await fetch(base + path, {
    credentials: 'omit',
    redirect: 'error',
    signal: AbortSignal.timeout(6000)
  });
  if (!response.ok) throw new Error('Không tải được dữ liệu Bách khoa.');
  return response.json();
}

export function readWorld({ maps, npcs, bosses }) {
  if (!Array.isArray(maps) || !maps.length || !Array.isArray(npcs) || !npcs.length) {
    throw new Error('Danh mục bản đồ hoặc NPC bị thiếu.');
  }
  const names = new Map(maps.map(map => [map.id, map.n]));
  if (names.size !== maps.length || maps.some(map => !Number.isInteger(map.id) || !map.n || typeof map.n !== 'string')) {
    throw new Error('Danh mục bản đồ không hợp lệ.');
  }
  if (npcs.some(npc => !npc.n || typeof npc.n !== 'string' || !Array.isArray(npc.maps))) {
    throw new Error('Danh mục NPC không hợp lệ.');
  }
  const parsedBosses = Array.isArray(bosses)
    ? bosses
        .filter(b => b && (typeof b.n === 'string' || typeof b.name === 'string'))
        .map(b => ({
          id: b.type ?? b.id ?? b.Id ?? b.n ?? b.name,
          name: b.n || b.name,
          rank: Number.isInteger(b.r) ? b.r : (Number.isInteger(b.rank) ? b.rank : null),
          rankName: typeof b.rn === 'string' ? b.rn : (typeof b.rankName === 'string' ? b.rankName : ''),
          mapId: Number.isInteger(b.mapId) ? b.mapId : (Number.isInteger(b.m) ? b.m : null)
        }))
    : [];
  return {
    mapIds:Object.fromEntries(names),
    ...(maps.every(map => Array.isArray(map.exits)) ? {
      exits:Object.fromEntries(maps.map(map => [map.id,map.exits.filter(id => names.has(id))]))
    } : {}),
    maps: [...new Set(names.values())],
    npcs: npcs.map(npc => ({ id:npc.type, name:npc.n, role:npc.role, maps:npc.maps.map(id => names.get(id)).filter(Boolean) })),
    ...(parsedBosses.length ? { bosses: parsedBosses } : {})
  };
}

export function readQuestDirectory({ quests }) {
  if (!Array.isArray(quests) || !quests.length || quests.some(quest => !quest.n || typeof quest.n !== 'string')) {
    throw new Error('Danh mục nhiệm vụ không hợp lệ.');
  }
  return quests.map(quest => ({
    id:quest.id, steps:quest.steps || [], name:quest.n, category:quest.k, giver:quest.giverName, turnIn:quest.turnInName,
    objectives:Array.isArray(quest.steps) ? quest.steps.map(step => step.d).filter(text => typeof text === 'string') : [],
    description:typeof quest.d==='string'?quest.d:'',
    rankName:typeof quest.rankName==='string'?quest.rankName:'',
    rewardText:typeof quest.reward?.text==='string'?quest.reward.text:''
  }));
}

export function wikiDirectory() {
  directory ??= Promise.all([
    wikiFile('world.json').then(readWorld).catch(() => null),
    wikiFile('quests.json').then(readQuestDirectory).catch(async () => {
      const cached = await fetch(chrome.runtime.getURL('wiki-quests.json'));
      return readQuestDirectory(await cached.json());
    }).catch(() => [])
  ]).then(([world, quests]) => {
    if (world) Object.assign(catalog, world);
    return { catalog, quests };
  });
  return directory;
}
