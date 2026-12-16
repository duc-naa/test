import { nativeGame } from './native-game.mjs';
import { validAccountName, validAccountPassword } from './account-input.mjs';

const connectedTabs = new Set();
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

export async function withGameTab(tabId, operation) {
  const target = { tabId };
  try {
    if (!connectedTabs.has(tabId)) {
      await chrome.debugger.attach(target, '1.3');
      connectedTabs.add(tabId);
    }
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
    await send('Emulation.setFocusEmulationEnabled', { enabled: false }).catch(() => {});
    await disconnectGameTab(tabId);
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
async function nativeField(send,field,expected){
  await nativeGame(send,'authFocus',{field});
  await delay(50);
  let ready=false;
  const deadline=Date.now()+3000;
  while(Date.now()<deadline){const state=await nativeGame(send,'authVerify',{field,expected:''});if(state.focused&&state.matches){ready=true;break;}await delay(50);}
  if(!ready)throw loginError('LOGIN_FORM_UNAVAILABLE','Game chưa xác nhận ô nhập đang được chọn.');
  for(const character of expected)await send('Input.dispatchKeyEvent',{type:'char',text:character,unmodifiedText:character});
  const verifyDeadline=Date.now()+3000;
  while(Date.now()<verifyDeadline){const result=await nativeGame(send,'authVerify',{field,expected});if(result.focused&&result.matches)return;await delay(50);}
  throw loginError('LOGIN_FORM_UNAVAILABLE','Nội dung nhập chưa được game xác nhận.');
}
export async function nativeSignIn(send,account,onState=async()=>{}){
  if(!validAccountName(account?.username)||!validAccountPassword(account?.password))throw loginError('LOGIN_INPUT','Tên tài khoản hoặc mật khẩu không hợp lệ.');
  try{
    const initial=await waitAuth(send,s=>s.ready||s.phase===1||s.phase===2,90000,'Game chưa sẵn sàng để đăng nhập.','LOGIN_FORM_UNAVAILABLE');
    if(initial.phase!==0)throw loginError('LOGIN_EXISTING','Tab đã có phiên đăng nhập. Hãy kiểm tra tài khoản trong tab.');
    if(initial.phase===0){
      await nativeField(send,'username',account.username);
      await nativeField(send,'password',account.password);
      await nativeGame(send,'authSubmit',{username:account.username,password:account.password});
      const accepted=await waitAuth(send,s=>s.phase===1||s.phase===2,25000,'Game chưa xác nhận đăng nhập. Hãy kiểm tra lại tài khoản, mật khẩu hoặc kết nối.');
      account.password='';
      if(accepted.phase===2)return {state:'world',authenticated:true};
    }
    await onState('selecting');
    // Character entry is a separate verified step; never create or delete a character.
    await waitAuth(send,s=>s.phase===2||(s.phase===1&&s.characterReady),5000,'Màn chọn nhân vật chưa sẵn sàng.','LOGIN_FORM_UNAVAILABLE');
    const enter=await nativeGame(send,'authEnter');
    if(enter.empty)return {state:'character',authenticated:true};
    if(enter.world)return {state:'world',authenticated:true};
    await onState('entering');
    try{await waitAuth(send,s=>s.phase===2,20000,'Nhân vật chưa vào thế giới game.');return {state:'world',authenticated:true};}
    catch(error){if(error.code==='LOGIN_FAILED')return {state:'character',authenticated:true};throw error;}
  }finally{
    account.password='';
    await nativeGame(send,'authClear').catch(()=>{});
  }
}
