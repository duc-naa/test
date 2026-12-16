import { validAccountName, validAccountPassword } from './account-input.mjs';
const dashboard = new URLSearchParams(location.search).get('setup') === '1';
const list = document.querySelector('#sessions');
const template = document.querySelector('#session');
const add = document.querySelector('#add');
const login = document.querySelector('#login');
const count = document.querySelector('#count');
const empty = document.querySelector('#empty');
const notice = document.querySelector('#notice');
const loginNotice = document.querySelector('#login-notice');
const accountsForm = document.querySelector('#accounts');
const rows = new Map();
const digits = new Intl.NumberFormat('vi', { minimumIntegerDigits: 2, useGrouping: false });
const statuses = {
  loaded: 'Trang đã tải',
  loading: 'Đang tải',
  discarded: 'Chrome đã giải phóng tab',
  frozen: 'Chrome đang tạm dừng tab',
  unknown: 'Chưa rõ trạng thái'
};
const loginStatuses = {
  pending: 'Đang đăng nhập bằng Unity',
  selecting: 'Đã đăng nhập · đang chọn nhân vật',
  world: 'Đã vào game',
  entering: 'Đang vào nhân vật',
  character: 'Đã đăng nhập · cần chọn nhân vật trong tab',
  manual: 'Dừng điền · mở tab để kiểm tra'
};
let sessions = [];
let renderVersion = 0;
let submitting = false;

function showNotice(element, message, error = false) {
  element.textContent = message;
  element.hidden = !message;
  element.classList.toggle('error', error);
}

function updateTimers() {
  for (const session of sessions) {
    const timer = rows.get(session.id).querySelector('time');
    const seconds = Math.max(0, Math.floor((Date.now() - session.addedAt) / 1000));
    const hours = Math.floor(seconds / 3600);
    const minutes = Math.floor(seconds / 60) % 60;
    const remainder = seconds % 60;
    timer.textContent = [hours, minutes, remainder].map(value => digits.format(value)).join(':');
    timer.dateTime = `PT${hours}H${minutes}M${remainder}S`;
  }
}

function render(nextSessions) {
  sessions = nextSessions;
  const liveIds = new Set(sessions.map(session => session.id));
  for (const [id, row] of rows) {
    if (liveIds.has(id)) continue;
    row.remove();
    rows.delete(id);
  }
  for (const session of sessions) {
    let row = rows.get(session.id);
    if (!row) {
      row = template.content.firstElementChild.cloneNode(true);
      row.dataset.id = session.id;
      list.append(row);
      rows.set(session.id, row);
    }
    row.dataset.status = session.status;
    row.querySelector('.name').textContent = session.name;
    row.querySelector('.status').textContent = statuses[session.status];
    row.querySelector('.state').textContent = [loginStatuses[session.login],session.loginError].filter(Boolean).join(' · ');
    row.querySelector('[data-action="mute"]').textContent = session.muted ? 'Bật tiếng' : 'Tắt tiếng';
  }
  count.textContent = `${sessions.length} phiên`;
  empty.hidden = sessions.length > 0;
  updateTimers();
}

async function send(message) {
  const result = await chrome.runtime.sendMessage(message);
  if (!result || result.error) throw new Error(result?.error ?? 'Mất kết nối với tiện ích.');
  return result;
}

async function update(message = { type: 'list' }) {
  const version = ++renderVersion;
  const result = await send(message);
  if (version === renderVersion) render(result.sessions);
  return result.notice;
}

async function modify(message) {
  try {
    showNotice(notice, await update(message));
    return true;
  } catch (error) {
    showNotice(notice, error.message, true);
    return false;
  }
}

function refresh() {
  update().catch(() => showNotice(notice, 'Không đọc được danh sách phiên. Hãy mở lại tiện ích.', true));
}

login.addEventListener('click', async () => {
  const url = chrome.runtime.getURL('popup.html?setup=1');
  await chrome.tabs.create({ url });
});

async function openControlDashboard() {
  await chrome.tabs.create({ url:chrome.runtime.getURL('control.html') });
}
document.querySelector('#open-dashboard').addEventListener('click', openControlDashboard);
document.querySelector('#open-management').addEventListener('click', openControlDashboard);

add.addEventListener('click', async () => {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (tab?.id == null) return;
  await modify({ type: 'add', id: tab.id });
});

list.addEventListener('click', async event => {
  const button = event.target.closest('button[data-action]');
  if (!button) return;
  const row = button.closest('.session');
  const id = Number(row.dataset.id);
  const form = row.querySelector('form');
  const type = button.dataset.action;
  if (type === 'edit') {
    form.hidden = false;
    form.elements.name.value = sessions.find(session => session.id === id).name;
    form.elements.name.focus();
    form.elements.name.select();
  } else if (type === 'cancel') {
    form.hidden = true;
    row.querySelector('[data-action="edit"]').focus();
  } else {
    await modify({ type, id });
  }
});

list.addEventListener('submit', async event => {
  event.preventDefault();
  const form = event.target;
  const row = form.closest('.session');
  const id = Number(row.dataset.id);
  const name = form.elements.name.value;
  if (await modify({ type: 'rename', id, name })) {
    form.hidden = true;
    row.querySelector('[data-action="edit"]').focus();
  }
});

if (dashboard) {
  document.body.classList.add('dashboard');
  document.querySelector('#setup').hidden = false;
  document.querySelector('.toolbar').hidden = true;
  document.querySelector('#open-management').hidden = true;
  const container = document.querySelector('#account-fields');
  const accountTemplate = document.querySelector('#account');
  for (let index = 1; index <= 3; index++) {
    const field = accountTemplate.content.firstElementChild.cloneNode(true);
    field.querySelector('legend').textContent = `Tài khoản ${index}`;
    container.append(field);
  }
  accountsForm.addEventListener('submit', async event => {
    event.preventDefault();
    if (submitting) return;
    const accounts = Array.from(container.children, field => ({
      username: field.querySelector('[name="username"]').value.trim(),
      password: field.querySelector('[name="password"]').value
    })).filter(account => account.username || account.password);
    if (!accounts.length || accounts.some(account => !validAccountName(account.username)||!validAccountPassword(account.password))) {
      showNotice(loginNotice, 'Điền đủ tên tài khoản và mật khẩu ở những dòng bạn muốn mở.', true);
      return;
    }
    if (new Set(accounts.map(account => account.username.toLowerCase())).size !== accounts.length) {
      showNotice(loginNotice, 'Mỗi dòng cần một tài khoản khác nhau.', true);
      return;
    }
    submitting = true;
    const submit = accountsForm.querySelector('button[type="submit"]');
    submit.disabled = true;
    showNotice(loginNotice, 'Đang đăng nhập trong các tab nền. Bạn có thể ở lại bảng này hoặc dùng tab khác.');
    try {
      const result = send({ type: 'signIn', accounts });
      accountsForm.reset();
      accounts.forEach(account => { account.password = ''; });
      showNotice(loginNotice, (await result).notice);
      await update();
    } catch (error) {
      showNotice(loginNotice, error.message, true);
    } finally {
      submitting = false;
      submit.disabled = false;
    }
  });
}

refresh();
setInterval(refresh, 1500);
setInterval(updateTimers, 1000);
