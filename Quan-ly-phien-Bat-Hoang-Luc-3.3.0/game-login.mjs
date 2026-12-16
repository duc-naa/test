import { contentChanged, findEnterButton, findLoginLayout } from './layout.mjs';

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

export async function viewState(send) {
  const { result } = await send('Runtime.evaluate', {
    expression: `(() => {
      const world = performance.getEntriesByName('ef:world').length > 0;
      return {
        ready: Boolean(document.querySelector('#unity-canvas') && performance.getEntriesByName('ef:login').length && !world),
        world,
        location: location.href,
        focused: document.hasFocus(),
        width: innerWidth,
        height: innerHeight
      };
    })()`,
    returnByValue: true
  });
  const view = result.value;
  const onGamePage = isGameLocation(view?.location);
  return { ...view, ready: Boolean(view?.ready && onGamePage), world: Boolean(view?.world && onGamePage) };
}

async function takeScreenshot(send, clip) {
  const { data } = await send('Page.captureScreenshot', {
    format: 'png',
    captureBeyondViewport: true,
    clip: { ...clip, scale: 1 }
  });
  const bytes = Uint8Array.from(atob(data), character => character.charCodeAt(0));
  const bitmap = await createImageBitmap(new Blob([bytes], { type: 'image/png' }));
  try {
    const { width, height } = bitmap;
    const context = new OffscreenCanvas(width, height).getContext('2d', { willReadFrequently: true });
    context.drawImage(bitmap, 0, 0, width, height);
    return context.getImageData(0, 0, width, height);
  } finally {
    bitmap.close();
  }
}

export async function locateForm(send, view) {
  const frame = await takeScreenshot(send, { x: 0, y: 0, width: view.width, height: view.height });
  const points = findLoginLayout(frame);
  if (!points) return null;
  const xScale = view.width / frame.width;
  const yScale = view.height / frame.height;
  for (const point of Object.values(points)) {
    point.x *= xScale;
    point.y *= yScale;
    if (point.sample) {
      point.sample.x *= xScale;
      point.sample.y *= yScale;
      point.sample.width *= xScale;
      point.sample.height *= yScale;
    }
  }
  return points;
}

export async function click(send, { x, y }) {
  const point = { x, y };
  await send('Input.dispatchMouseEvent', { type: 'mouseMoved', ...point });
  for (const type of ['mousePressed', 'mouseReleased']) {
    const pressed = type === 'mousePressed';
    await send('Input.dispatchMouseEvent', { type, ...point, button: 'left', buttons: pressed ? 1 : 0, clickCount: 1 });
    if (pressed) await delay(75);
  }
}

export async function keyPress(send, key, code, windowsVirtualKeyCode, modifiers = 0, duration = 35) {
  const event = { key, code, windowsVirtualKeyCode, modifiers };
  await send('Input.dispatchKeyEvent', { type: 'rawKeyDown', ...event });
  await delay(duration);
  await send('Input.dispatchKeyEvent', { type: 'keyUp', ...event });
}

async function clearField(send) {
  const control = { key: 'Control', code: 'ControlLeft', windowsVirtualKeyCode: 17 };
  await send('Input.dispatchKeyEvent', { type: 'rawKeyDown', ...control, modifiers: 2 });
  try {
    await keyPress(send, 'a', 'KeyA', 65, 2);
  } finally {
    await send('Input.dispatchKeyEvent', { type: 'keyUp', ...control });
  }
  await keyPress(send, 'Backspace', 'Backspace', 8);
  await delay(100);
}

async function typeText(send, value) {
  for (const character of value) {
    await send('Input.dispatchKeyEvent', { type: 'char', text: character, unmodifiedText: character });
    await delay(15);
  }
  await delay(130);
}

async function requireStableView(send, layout) {
  if (!sameLayout(layout, await viewState(send))) throw new Error('Tab game đã đổi kích thước hoặc mất tiêu điểm.');
}

async function readFields(send, layout, points) {
  await requireStableView(send, layout);
  const first = points.username.sample;
  const second = points.password.sample;
  const x = Math.floor(Math.min(first.x, second.x));
  const y = Math.floor(first.y);
  const width = Math.ceil(Math.max(first.x + first.width, second.x + second.width)) - x;
  const height = Math.ceil(second.y + second.height) - y;
  const frame = await takeScreenshot(send, { x, y, width, height });
  const context = new OffscreenCanvas(frame.width, frame.height).getContext('2d', { willReadFrequently: true });
  context.putImageData(frame, 0, 0);
  const read = region => context.getImageData(
    Math.round((region.x - x) * frame.width / width),
    Math.round((region.y - y) * frame.height / height),
    Math.round(region.width * frame.width / width),
    Math.round(region.height * frame.height / height)
  );
  return { username: read(first), password: read(second) };
}

async function fillField(send, layout, points, field, value) {
  const sibling = field === 'username' ? 'password' : 'username';
  await requireStableView(send, layout);
  await click(send, points[field]);
  await delay(160);
  await requireStableView(send, layout);
  await clearField(send);
  const empty = await readFields(send, layout, points);

  // Check which field received a harmless probe before entering credentials.
  await typeText(send, 'W7M4');
  const probe = await readFields(send, layout, points);
  await clearField(send);
  const cleared = await readFields(send, layout, points);
  if (!contentChanged(empty[field], probe[field]) || contentChanged(empty[sibling], probe[sibling])
    || contentChanged(empty[field], cleared[field]) || contentChanged(empty[sibling], cleared[sibling])) {
    return null;
  }

  await requireStableView(send, layout);
  await typeText(send, value);
  const filled = await readFields(send, layout, points);
  if (!contentChanged(cleared[field], filled[field]) || contentChanged(cleared[sibling], filled[sibling])) {
    throw new Error('Không xác nhận được dữ liệu đã vào đúng ô.');
  }
  return filled;
}

export async function fillLogin(send, { username, password }) {
  const deadline = Date.now() + 90000;
  let firstReady;
  let points;
  let layoutView;
  while (Date.now() < deadline) {
    const view = await viewState(send);
    if (view?.ready) {
      firstReady ??= Date.now();
      const candidate = await locateForm(send, view);
      await delay(250);
      if (candidate && sameLayout(view, await viewState(send))) {
        points = candidate;
        layoutView = view;
        break;
      }
      if (Date.now() - firstReady > 7500) break;
    } else if (view?.location && view.location !== 'about:blank' && !isGameLocation(view.location)) {
      throw new Error('Tab chưa mở đúng trang Bát Hoang Lục.');
    }
    await delay(650);
  }
  if (!points) throw new Error('Chưa nhận ra màn hình đăng nhập. Bạn có thể đăng nhập trong tab đã mở.');
  for (let attempt = 0; attempt < 2; attempt += 1) {
    const accountFields = await fillField(send, layoutView, points, 'username', username);
    if (!accountFields) continue;
    const fields = await fillField(send, layoutView, points, 'password', password);
    if (!fields) continue;
    if (contentChanged(accountFields.username, fields.username)) {
      throw new Error('Ô tài khoản đã thay đổi khi đang điền mật khẩu.');
    }
    return { view: layoutView, points, fields };
  }
  throw new Error('Không xác nhận được ô đang nhận bàn phím.');
}

function sameLayout(reference, current) {
  return current.ready && current.focused && current.width === reference.width && current.height === reference.height;
}

export async function submitLogin(send, login) {
  const fields = await readFields(send, login.view, login.points);
  if (contentChanged(login.fields.username, fields.username) || contentChanged(login.fields.password, fields.password)) {
    throw new Error('Thông tin trong form đã thay đổi trước khi gửi.');
  }
  await click(send, login.points.submit);
  await delay(1800);
}

async function getEnterButton(send, view) {
  const frame = await takeScreenshot(send, { x: 0, y: 0, width: view.width, height: view.height });
  const button = findEnterButton(frame);
  return button && { x: button.x * view.width / frame.width, y: button.y * view.height / frame.height };
}

export async function enterDefaultCharacter(send) {
  const selectionDeadline = Date.now() + 17000;
  while (Date.now() < selectionDeadline) {
    const view = await viewState(send);
    if (view.world) return 'world';
    if (view.ready && view.focused) {
      const button = await getEnterButton(send, view);
      if (button) {
        await delay(300);
        const current = await viewState(send);
        if (current.world) return 'world';
        const confirmed = sameLayout(view, current) && await getEnterButton(send, current);
        if (confirmed && Math.hypot(button.x - confirmed.x, button.y - confirmed.y) <= 3) {
          await requireStableView(send, current);
          await click(send, confirmed);
          const worldDeadline = Date.now() + 16000;
          while (Date.now() < worldDeadline) {
            await delay(800);
            if ((await viewState(send)).world) return 'world';
          }
          return 'entering';
        }
      }
    }
    await delay(850);
  }
  return 'character';
}
