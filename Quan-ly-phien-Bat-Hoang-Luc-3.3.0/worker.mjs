import { validAccountName, validAccountPassword } from './account-input.mjs';
import {LiveHub} from './live-hub.mjs';
import {retainGameTab,releaseGameTab,configureGameTab} from './game-login.mjs';
import { getUnityUpdateStatus } from './unity-updater.mjs';
import { disconnectGameTab, waitForGamePage, nativeSignIn, gameUrl, withGameTab } from './game-login.mjs';
import { controlGame } from './game-control.mjs';
import { wikiDirectory } from './wiki-data.mjs';
import { parseEnter, unpackFrames } from './protocol.mjs';

const popup = chrome.runtime.getURL('popup.html');
const controls = chrome.runtime.getURL('control.html');
let pending = Promise.resolve();
let signingIn = false;


function enqueue(operation) {
  const result = pending.then(operation);
  pending = result.catch(() => {});
  return result;
}

async function readSessions() {
  const { sessions = [] } = await chrome.storage.session.get('sessions');
  return sessions;
}

function saveSessions(sessions) {
  return chrome.storage.session.set({ sessions });
}

function tabStatus(tab) {
  if (tab.discarded) return 'discarded';
  if (tab.frozen) return 'frozen';
  if (tab.status === 'loading') return 'loading';
  return tab.status === 'complete' ? 'loaded' : 'unknown';
}

async function snapshot() {
  const [sessions, tabs] = await Promise.all([readSessions(), chrome.tabs.query({})]);
  const entries = await chrome.storage.session.get(sessions.map(session => 'enter:' + session.id));
  const tabsById = new Map(tabs.map(tab => [tab.id, tab]));
  return sessions.flatMap(session => {
    const tab = tabsById.get(session.id);
    if (!tab) return [];
    return [{
      id: session.id,
      name: session.name,
      addedAt: session.addedAt,
      entry:entries['enter:' + session.id],
      login: session.login,
      loginError:session.loginError||'',
      status: tabStatus(tab),
      muted: tab.mutedInfo?.muted ?? false
    }];
  });
}

async function addSession(sessions, tab, login) {
  if (sessions.some(session => session.id === tab.id)) return 'Tab này đã có trong danh sách.';
  const names = new Set(sessions.map(session => session.name));
  let number = 1;
  while (names.has(`Phiên ${number}`)) number += 1;
  const session = {
    id: tab.id,
    name: `Phiên ${number}`,
    addedAt: Date.now(),
    autoDiscardable: tab.autoDiscardable,
    login
  };
  if (tab.autoDiscardable) await chrome.tabs.update(tab.id, { autoDiscardable: false });
  try {
    await saveSessions([...sessions, session]);
  } catch (error) {
    if (tab.autoDiscardable) await chrome.tabs.update(tab.id, { autoDiscardable: true }).catch(() => {});
    throw error;
  }
  return `Đã thêm ${session.name}.`;
}

function updateLogin(id, login, loginError='') {
  return enqueue(async () => {
    const sessions = await readSessions();
    const session = sessions.find(item => item.id === id);
    if (!session) return;
    session.login = login;
    session.loginError=loginError;
    await saveSessions(sessions);
  });
}

async function signIn(accounts, panel) {
  if (signingIn) throw new Error('Đang gửi một lượt đăng nhập.');
  if (!Array.isArray(accounts) || accounts.length === 0 || accounts.length > 3
    || accounts.some(account => !validAccountName(account?.username)||!validAccountPassword(account?.password))) {
    throw new Error('Kiểm tra lại tài khoản và mật khẩu ở từng dòng đã nhập.');
  }
  const names = new Set(accounts.map(account => account.username.toLowerCase()));
  if (names.size !== accounts.length) throw new Error('Mỗi dòng cần một tài khoản khác nhau.');

  signingIn = true;
  let sent = 0;
  let entered = 0;
  try {
    for (const account of accounts) {
      let tab;
      try {
        tab = await chrome.tabs.create({ url:gameUrl, windowId:panel.windowId, active:false });
        await enqueue(async () => addSession(await readSessions(), tab, 'pending'));
        const result = await withGameTab(tab.id, async send => {
          let enteredRecord = null;
          const onFrame = (source, method, params) => {
            if (source.tabId !== tab.id || method !== 'Network.webSocketFrameReceived'
              || params?.response?.opcode !== 2) return;
            try {
              const bytes = Uint8Array.from(atob(params.response.payloadData), ch => ch.charCodeAt(0));
              for (const frame of unpackFrames(bytes)) {
                const entry = parseEnter(frame);
                if (entry) { const {fields, ...info} = entry; enteredRecord = info; }
              }
            } catch { /* Ignore unrelated frames. */ }
          };
          chrome.debugger.onEvent.addListener(onFrame);
          try {
          await send('Network.enable');
          await waitForGamePage(send);
          const login=await nativeSignIn(send,account,stage=>updateLogin(tab.id,stage));
          if(login.authenticated)sent+=1;
          if (enteredRecord) await chrome.storage.session.set({ ['enter:' + tab.id]:enteredRecord });
          return login.state;
          } finally {
            chrome.debugger.onEvent.removeListener(onFrame);
          }
        });
        await updateLogin(tab.id, result);
        if (result === 'world') entered += 1;
      } catch(error) {
        const message=typeof error.code==='string' && error.code.startsWith('LOGIN_') ? error.message :
          'Chrome chưa kết nối được với tab game. Kiểm tra tab và đóng DevTools của tab nếu đang mở.';
        if (tab) await updateLogin(tab.id,'manual',message);
      } finally {
        account.password = '';
      }
    }
  } finally {
    signingIn = false;
  }
  return `Đăng nhập thành công ${sent}/${accounts.length} và xác nhận ${entered}/${accounts.length} phiên đã vào game.`;
}

async function modifySession(sessions, message) {
  const session = sessions.find(item => item.id === message.id);
  if (!session) throw new Error('Phiên này không còn trong danh sách.');

  if (message.type === 'rename') {
    const name = typeof message.name === 'string' ? message.name.trim() : '';
    if (!name || name.length > 32) throw new Error('Tên phiên cần từ 1 đến 32 ký tự.');
    session.name = name;
    await saveSessions(sessions);
    return 'Đã đổi tên phiên.';
  }
  const tab = await chrome.tabs.get(session.id);
  if (message.type === 'open') {
    await chrome.tabs.update(tab.id, { active: true });
    await chrome.windows.update(tab.windowId, { focused: true });
    return '';
  }
  if (message.type === 'mute') {
    const muted = !tab.mutedInfo?.muted;
    await chrome.tabs.update(tab.id, { muted });
    return muted ? 'Đã tắt tiếng tab.' : 'Đã bật tiếng tab.';
  }
  if (message.type === 'remove') {
    await disconnectGameTab(tab.id);
    await chrome.storage.session.remove('data:' + tab.id);
    if (tab.autoDiscardable !== session.autoDiscardable) {
      await chrome.tabs.update(tab.id, { autoDiscardable: session.autoDiscardable });
    }
    await saveSessions(sessions.filter(item => item.id !== tab.id));
    return 'Đã bỏ theo dõi. Tab vẫn mở.';
  }
  throw new Error('Thao tác không hợp lệ.');
}

chrome.runtime.onMessage.addListener((message, sender, reply) => {
  const isPanel = sender.url === `${popup}?setup=1`;
  const isControl = sender.url === controls;
  if ((!isPanel && !isControl && sender.url !== popup) || !message?.type) return false;
  const handle = async () => {
    let notice = '';
    if (isControl && message.type === 'unityUpdateStatus') return {status:await getUnityUpdateStatus()};
    if (isControl && message.type === 'wiki') return wikiDirectory();
    if (message.type === 'control') {
      if (!isControl || !Number.isInteger(message.id)) throw new Error('Hãy chọn phiên trong bảng điều khiển.');
      const id = message.id;
      try {
        const sessions = await readSessions();
        const session = sessions.find(item => item.id === id);
        if (!session) throw new Error('Phiên không còn được theo dõi.');
        if (['pending','selecting','entering'].includes(session.login)) throw new Error('Phiên đang vào game.');
        const tab = await chrome.tabs.get(id);
        if (tab.discarded || tab.frozen) throw new Error('Chrome đang tạm dừng tab game. Hãy mở lại tab một lần rồi thử lại.');
        if (!['weapons','weaponStart','weaponStop','characterLive','walkExit','bossNavigate','bag','useBagItem','settings','setPreference','reviveVillage','minimap','mapMove','mapInteract','mapStop','battle','setAttack','setAttackMode'].includes(message.action)) await wikiDirectory();
        return { result:await controlGame(id, message.action, message.query) };
      } finally {
        liveHub.invalidate(id,true);
      }
    } else if (message.type === 'signIn') {
      if (!isPanel || sender.tab?.id == null) throw new Error('Hãy mở bảng đăng nhập.');
      notice = await signIn(message.accounts, sender.tab);
    } else if (message.type !== 'list') {
      notice = await enqueue(async () => {
        const sessions = await readSessions();
        if (message.type === 'add') return addSession(sessions, await chrome.tabs.get(message.id));
        return modifySession(sessions, message);
      });
    }
    return { sessions: await snapshot(), notice };
  };
  handle().then(reply, error => reply({ error: error.message }));
  return true;
});

chrome.tabs.onRemoved.addListener(id => {
  chrome.storage.session.remove('data:' + id).catch(() => {});
  chrome.storage.session.remove('enter:' + id).catch(() => {});
  enqueue(async () => {
    const sessions = await readSessions();
    if (sessions.some(session => session.id === id)) await saveSessions(sessions.filter(session => session.id !== id));
  }).catch(console.error);
});

chrome.tabs.onReplaced.addListener((newId, oldId) => {
  enqueue(async () => {
    const sessions = await readSessions();
    const session = sessions.find(item => item.id === oldId);
    if (!session) return;
    await chrome.tabs.update(newId, { autoDiscardable: false });
    session.id = newId;
    await saveSessions(sessions);
  }).catch(console.error);
});

const liveHub=new LiveHub({chrome,readSessions,snapshot,read:controlGame,retain:retainGameTab,release:releaseGameTab,configure:configureGameTab});
chrome.runtime.onConnect.addListener(port=>{if(port.name==='game-live-v1'&&port.sender?.url===controls)liveHub.connect(port);});
