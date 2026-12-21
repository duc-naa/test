// Fields verified against the current game's SnapshotMsg and live guest frames.
export function unpackFrames(bytes) {
  if (!(bytes instanceof Uint8Array) || !bytes.length) return [];
  if (bytes[0] !== 222) return [bytes];
  const frames = [];
  let at = 1;
  while (at < bytes.length) {
    let encoded = 0, factor = 1, complete = false;
    for (let i = 0; i < 5 && at < bytes.length; i++) {
      const byte = bytes[at++];
      encoded += (byte & 127) * factor;
      if (!(byte & 128)) { complete = true; break; }
      factor *= 128;
    }
    const length = encoded / 2;
    if (!complete || !Number.isInteger(length) || length < 1 || at + length > bytes.length) return [];
    frames.push(bytes.subarray(at, at + length));
    at += length;
  }
  return frames;
}
// Snapshot packets begin with Op.Snapshot (0x46), then tick, clock, ack, vitals.
export function parseSnapshot(bytes) {
  if (!(bytes instanceof Uint8Array) || bytes.length < 12 || bytes[0] !== 0x46) return null;
  let at = 1;
  const uvar = () => {
    let value = 0;
    let factor = 1;
    for (let i = 0; i < 10 && at < bytes.length; i++) {
      const byte = bytes[at++];
      value += (byte & 0x7f) * factor;
      if (!Number.isSafeInteger(value)) throw new Error('Invalid integer');
      if (!(byte & 0x80)) return value;
      factor *= 128;
    }
    throw new Error('Truncated integer');
  };
  const signed = () => {
    const value = uvar();
    return value % 2 ? -(value + 1) / 2 : value / 2;
  };
  try {
    const tick = uvar();
    if (at + 4 > bytes.length) return null;
    const clock = new DataView(bytes.buffer, bytes.byteOffset + at, 4).getFloat32(0, true);
    at += 4;
    const ackSeq = uvar();
    const hp = signed(), maxHp = signed(), mp = signed(), maxMp = signed();
    if (![tick, clock, ackSeq, hp, maxHp, mp, maxMp].every(Number.isFinite)
      || hp < 0 || maxHp < 1 || hp > maxHp || mp < 0 || maxMp < 1 || mp > maxMp
      || maxHp > 1_000_000_000 || maxMp > 1_000_000_000) return null;
    return { hp, maxHp, mp, maxMp, tick, clock, ackSeq };
  } catch {
    return null;
  }
}

// EnterMsg observed in the current live build: Op, four signed varints,
// a UTF-8 Record string, Seed byte, signed Shard varint.
export function parseEnter(bytes) {
  if (!(bytes instanceof Uint8Array) || bytes[0] !== 0x44) return null;
  let at = 1;
  const uvar = () => {
    let value = 0, factor = 1;
    for (let i = 0; i < 10 && at < bytes.length; i++) {
      const byte = bytes[at++];
      value += (byte & 127) * factor;
      if (!Number.isSafeInteger(value)) throw Error('integer');
      if (!(byte & 128)) return value;
      factor *= 128;
    }
    throw Error('truncated');
  };
  const signed = () => { const value = uvar(); return value % 2 ? -(value + 1) / 2 : value / 2; };
  try {
    const mapId = signed(), x = signed(), y = signed(), netId = signed();
    const length = uvar();
    if (length < 20 || length > 500_000 || at + length >= bytes.length) return null;
    const record = new TextDecoder('utf-8', { fatal:true }).decode(bytes.subarray(at, at + length)).split('|');
    at += length;
    at += 1; // Seed is a byte in the observed packet.
    const shard = signed();
    if (at !== bytes.length || record.length < 13 || !/^\d+$/.test(record[0])
      || record[1].length < 3 || record[1].length > 30 || Number(record[9]) !== mapId
      || Number(record[10]) !== x || Number(record[11]) !== y
      || ![mapId,x,y,netId,shard].every(Number.isSafeInteger)) return null;
    const number = index => /^\d+$/.test(record[index]) ? Number(record[index]) : null;
    const questCounts = (record[25] || '').split(';', 1)[0].split(',').flatMap(row => {
      const match = /^(\d{1,8}):\d+:(\d{1,9}(?:\.\d{1,9}){0,31})$/.exec(row);
      return match ? [{ id:Number(match[1]), counts:match[2].split('.').map(Number) }] : [];
    });
    return { fields:record, mapId, x, y, netId, shard, questCounts, name:record[1], level:number(4),
      exp:number(5), hp:number(6), mp:number(7), coins:number(8), readAt:Date.now() };
  } catch { return null; }
}

export async function observeVitals(tabId, send, timeoutMs = 3500) {
  let finish;
  const found = new Promise(resolve => { finish = resolve; });
  const event = (source, method, params) => {
    if (source.tabId !== tabId || method !== 'Network.webSocketFrameReceived'
      || params?.response?.opcode !== 2 || typeof params.response.payloadData !== 'string') return;
    try {
      const bytes = Uint8Array.from(atob(params.response.payloadData), char => char.charCodeAt(0));
      for (const frame of unpackFrames(bytes)) {
        const snapshot = parseSnapshot(frame);
        if (snapshot) finish(snapshot);
      }
    } catch { /* Ignore unrelated WebSocket frames. */ }
  };
  chrome.debugger.onEvent.addListener(event);
  let timer;
  try {
    await send('Network.enable');
    return await Promise.race([found, new Promise(resolve => { timer = setTimeout(() => resolve(null), timeoutMs); })]);
  } finally {
    clearTimeout(timer);
    chrome.debugger.onEvent.removeListener(event);
  }
}

export function parseShardState(bytes) {
  if (!(bytes instanceof Uint8Array) || bytes[0] !== 170) return null;
  let at = 1;
  const byte = () => {
    if (at >= bytes.length) throw Error('Truncated shard state');
    return bytes[at++];
  };
  const unsigned = () => {
    let value = 0, factor = 1;
    for (let i = 0; i < 5; i++) {
      const part = byte();
      value += (part & 127) * factor;
      if (!(part & 128)) return value;
      factor *= 128;
    }
    throw Error('Invalid shard integer');
  };
  const signed = () => {
    const value = unsigned();
    return value % 2 ? -(value + 1) / 2 : value / 2;
  };
  try {
    const mapId = signed(), flags = byte(), mine = signed();
    const softCap = signed(), hardCap = signed();
    // Two server timers precede the suggested shard and priority fields.
    if (at + 8 > bytes.length) return null;
    const cooldown = new DataView(bytes.buffer, bytes.byteOffset + at, 8);
    if (![cooldown.getFloat32(0, true), cooldown.getFloat32(4, true)].every(Number.isFinite)) return null;
    at += 8;
    const suggest = signed(), priority = signed(), total = unsigned(), count = unsigned();
    if (count > 200 || total > 200 || softCap < 1 || hardCap < softCap) return null;
    const rows = [];
    for (let i = 0; i < count; i++) {
      const shard = signed(), players = signed(), load = byte(), mates = signed(), rowFlags = byte();
      if (shard < 0 || shard >= 200 || players < 0 || mates < 0 || rowFlags > 15) return null;
      rows.push({ shard, players, load, mates, flags:rowFlags });
    }
    if (at !== bytes.length || new Set(rows.map(row => row.shard)).size !== rows.length) return null;
    return { mapId, flags, mine, softCap, hardCap, suggest, priority, total, rows, at:Date.now() };
  } catch { return null; }
}

export async function requestShardState(tabId, send, mapId, request) {
  if (!Number.isInteger(mapId) || mapId < 0 || mapId > 10000) throw Error('Mã bản đồ không hợp lệ.');
  let resolveFrame;
  const received = new Promise(resolve => { resolveFrame = resolve; });
  const onFrame = (source, method, params) => {
    if (source.tabId !== tabId || method !== 'Network.webSocketFrameReceived' || params?.response?.opcode !== 2) return;
    try {
      const bytes = Uint8Array.from(atob(params.response.payloadData), c => c.charCodeAt(0));
      for (const frame of unpackFrames(bytes)) {
        const state = parseShardState(frame);
        if (state?.mapId === mapId && (state.flags & 16)) resolveFrame(state);
      }
    } catch { /* Unrelated frame. */ }
  };
  chrome.debugger.onEvent.addListener(onFrame);
  let timer;
  try {
    await send('Network.enable');
    await request();
    const state = await Promise.race([received, new Promise(resolve => { timer = setTimeout(() => resolve(null), 5000); })]);
    if (!state) throw Error('Máy chủ chưa trả dữ liệu khu cho bản đồ này.');
    return state;
  } finally {
    clearTimeout(timer);
    chrome.debugger.onEvent.removeListener(onFrame);
  }
}
