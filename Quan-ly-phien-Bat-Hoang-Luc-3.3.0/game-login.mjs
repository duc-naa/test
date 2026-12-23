import { nativeGame } from './native-game.mjs';
import { validAccountName, validAccountPassword } from './account-input.mjs';

const connectedTabs = new Set();
const retainedTabs=new Set(),tabQueues=new Map();
export function serializeGameTab(tabId,operation){
  const prior=tabQueues.get(tabId)||Promise.resolve(),next=prior.catch(()=>{}).then(operation);
  tabQueues.set(tabId,next);next.finally(()=>{if(tabQueues.get(tabId)===next)tabQueues.delete(tabId);}).catch(()=>{});return next;
}
export function retainGameTab(tabId){retainedTabs.add(tabId);}
export function releaseGameTab(tabId){retainedTabs.delete(tabId);return serializeGameTab(tabId,async()=>{if(connectedTabs.has(tabId))await chrome.debugger.sendCommand({tabId},'Emulation.setFocusEmulationEnabled',{enabled:false}).catch(()=>{});await disconnectGameTab(tabId);});}
export function configureGameTab(tabId,operation){return serializeGameTab(tabId,async()=>{await ensureGameTab(tabId);try{return await operation((method,params={})=>chrome.debugger.sendCommand({tabId},method,params));}finally{if(!retainedTabs.has(tabId))await disconnectGameTab(tabId);}});}
async function ensureGameTab(tabId){if(!connectedTabs.has(tabId)){await chrome.debugger.attach({tabId},'1.3');connectedTabs.add(tabId);}}

chrome.debugger.onDetach.addListener(source => {
  connectedTabs.delete(source.tabId);
});

export async function disconnectGameTab(tabId) {
  connectedTabs.delete(tabId);
  await chrome.debugger.detach({tabId}).catch(() => {});
}

export const gameUrl = 'https://bathoangluc.online/play/?server=wss://bathoangluc.online/ws';
const delay = ms => new Promise(resolve => setTimeout(resolve, ms));

export function isGameLocation(value) {
  try {
    const page = new URL(value);
    if (page.origin !== 'https://bathoangluc.online' || page.pathname !== '/play/'
      || page.username || page.password || page.searchParams.has('offline')) return false;
    // The official "Chơi ngay" link adds its default server in place after navigation.
    const servers = page.searchParams.getAll('server');
    return servers.length === 0 || (servers.length === 1 && servers[0] === 'wss://bathoangluc.online/ws');
  } catch {
    return false;
  }
}

export function withGameTab(tabId,operation){return serializeGameTab(tabId,()=>operateGameTab(tabId,operation));}
async function operateGameTab(tabId, operation) {
  const target = { tabId };
  try {
    await ensureGameTab(tabId);
  } catch {
    throw new Error('Chrome không kết nối được với tab game. Hãy đóng DevTools của tab nếu đang mở rồi thử lại.');
  }
  const send = (method, params = {}) => chrome.debugger.sendCommand(target, method, params);
  let pageChanged = false;
  const navigation = (source, method, event) => {
    if (source.tabId !== tabId || method !== 'Page.frameNavigated' || event.frame.parentId) return;
    if (!isGameLocation(event.frame.url) && event.frame.url !== 'about:blank') pageChanged = true;
  };
  chrome.debugger.onEvent.addListener(navigation);
  try {
    await send('Page.enable');
    await send('Network.enable');
    await send('Emulation.setFocusEmulationEnabled', { enabled: true });
    return await operation(async (method, params) => {
      if (pageChanged) throw new Error('Tab đã chuyển sang trang khác.');
      return send(method, params);
    });
  } finally {
    chrome.debugger.onEvent.removeListener(navigation);
    await send('Emulation.setFocusEmulationEnabled', { enabled: retainedTabs.has(tabId) }).catch(() => {});
    if(!retainedTabs.has(tabId))await disconnectGameTab(tabId);
  }
}

function loginError(code,message){const error=Error(message);error.code=code;return error;}
async function waitAuth(send,predicate,timeout,message,code='LOGIN_FAILED'){
  const deadline=Date.now()+timeout;
  while(Date.now()<deadline){
    try{const state=await nativeGame(send,'authState');if(predicate(state))return state;}
    catch(error){if(!/Unity chưa khởi động|Chưa có phiên nhân vật|Chưa kết nối được bộ điều hướng|Không nhận ra bảng hàm Unity/.test(error.message))throw error;}
    await delay(150);
  }
  throw loginError(code,message);
}
async function fillField(send,field,expected,insertText){
  const label=field==='username'?'tên tài khoản':'mật khẩu';
  await nativeGame(send,'authFocus',{field});
  async function confirm(text,timeout){
    const deadline=Date.now()+timeout;
    while(Date.now()<deadline){
      const state=await nativeGame(send,'authVerify',{field,expected:text});
      if(state.focused&&state.matches)return true;
      await delay(75);
    }
    return false;
  }
  // TMP focus and the browser IME finish on different frames in a background tab.
  await delay(150);
  if(!await confirm('',4000))
    throw loginError('LOGIN_FORM_UNAVAILABLE','Game chưa chọn được ô '+label+'.');
  const written=await nativeGame(send,'authWrite',{field,expected});
  if(written.written){
    if(await confirm(expected,4000))return;
    throw loginError('LOGIN_FORM_UNAVAILABLE','Game chưa xác nhận nội dung ô '+label+'.');
  }
  let prefix='';
  for(const character of expected){
    if(insertText)await send('Input.insertText',{text:character});
    else await send('Input.dispatchKeyEvent',{type:'char',text:character,unmodifiedText:character});
    prefix+=character;
    // Let the game consume each input event before sending the next character.
    await delay(75);
    if(!await confirm(prefix,2500))
      throw loginError('LOGIN_FORM_UNAVAILABLE','Game chưa xác nhận nội dung ô '+label+'.');
  }
  await delay(150);
  if(!await confirm(expected,3000))
    throw loginError('LOGIN_FORM_UNAVAILABLE','Game chưa xác nhận nội dung ô '+label+'.');
}
async function nativeField(send,field,expected){
  try {await fillField(send,field,expected,false);}
  catch(error){
    if(error.code!=='LOGIN_FORM_UNAVAILABLE')throw error;
    // Clear and verify the same field before retrying. Submit is never retried.
    await fillField(send,field,expected,true);
  }
}

export async function waitForGamePage(send){
  const deadline=Date.now()+30000;
  do {
    const {frameTree}=await send('Page.getFrameTree');
    const url=frameTree?.frame?.url;
    if(isGameLocation(url))return;
    if(url && url!=='about:blank')break;
    await delay(150);
  } while(Date.now()<deadline);
  throw loginError('LOGIN_PAGE','Tab chưa mở được trang chơi Bát Hoang Lục.');
}

export async function nativeSignIn(send,account,onState=async()=>{}){
  if(!validAccountName(account?.username)||!validAccountPassword(account?.password))throw loginError('LOGIN_INPUT','Tên tài khoản hoặc mật khẩu không hợp lệ.');
  let stage="tải giao diện Unity";
  try{
    const initial=await waitAuth(send,s=>s.ready||s.phase===1||s.phase===2,90000,'Game chưa sẵn sàng để đăng nhập.','LOGIN_FORM_UNAVAILABLE');
    if(initial.phase!==0)throw loginError('LOGIN_EXISTING','Tab đã có phiên đăng nhập. Hãy kiểm tra tài khoản trong tab.');
    if(initial.phase===0){
      stage='điền tên tài khoản';
      await nativeField(send,'username',account.username);
      stage='điền mật khẩu';
      await nativeField(send,'password',account.password);
      stage='gửi đăng nhập';
      await nativeGame(send,'authSubmit',{username:account.username,password:account.password});
      stage='chờ máy chủ xác nhận đăng nhập';
      const accepted=await waitAuth(send,s=>s.phase===1||s.phase===2,25000,'Game chưa xác nhận đăng nhập. Hãy kiểm tra lại tài khoản, mật khẩu hoặc kết nối.');
      account.password='';
      if(accepted.phase===2)return {state:'world',authenticated:true};
    }
    stage='chọn nhân vật';
    await onState('selecting');
    // Character entry is a separate verified step; never create or delete a character.
    try {await waitAuth(send,s=>s.phase===2||(s.phase===1&&s.characterReady),15000,'Màn chọn nhân vật chưa sẵn sàng.','LOGIN_CHARACTER_WAIT');}
    catch(error){if(error.code==='LOGIN_CHARACTER_WAIT')return {state:'character',authenticated:true};throw error;}
    const enter=await nativeGame(send,'authEnter');
    if(enter.empty || enter.waiting)return {state:'character',authenticated:true};
    if(enter.world)return {state:'world',authenticated:true};
    await onState('entering');
    try{await waitAuth(send,s=>s.phase===2,20000,'Nhân vật chưa vào thế giới game.');return {state:'world',authenticated:true};}
    catch(error){if(error.code==='LOGIN_FAILED')return {state:'character',authenticated:true};throw error;}
  }catch(error){
    if(typeof error.code==='string' && error.code.startsWith('LOGIN_'))throw error;
    if(/build|bản dựng/i.test(error.message))throw loginError('LOGIN_BUILD','Không kết nối được bản build Unity. Xem trạng thái cập nhật trong bảng điều khiển.');
    throw loginError('LOGIN_STAGE','Mất kết nối với giao diện game ở bước '+stage+'.');
  }finally{
    account.password='';
    await nativeGame(send,'authClear').catch(()=>{});
  }
}
