import * as ui from "./ui.js";
import * as auth from "./auth.js";
import storage from "./storage.js";

const accountKey = 'virtual-authenticated-accounts';
let dialog = null;
let busy = false;
let linked = [];
const identity = () => JSON.stringify([storage.get('code'), storage.get('password')]);
const validSeatCode = seatCode => /^[1-9][0-9][0-9]$/.test(String(seatCode || ''));
const validAccounts = value => Array.isArray(value) ? value.filter(account => account && validSeatCode(account.seatCode)) : [];

function accounts() {
  try {
    const value = JSON.parse(localStorage.getItem(accountKey) || '[]');
    return Array.isArray(value) ? value.filter(item => item && validSeatCode(item.seatCode) && (typeof item.password === 'string')) : [];
  } catch {
    return [];
  }
}

function remember(info, password) {
  if (!info || !validSeatCode(info.seatCode)) return;
  const saved = accounts().filter(item => item.seatCode !== info.seatCode);
  saved.push({ seatCode: info.seatCode, courses: info.courses, password: String(password) });
  localStorage.setItem(accountKey, JSON.stringify(saved));
}

export function forgetSwitcherAccounts() {
  localStorage.removeItem(accountKey);
}

function signInAgain() {
  dialog?.close();
  storage.delete('password');
  ui.view('settings/code', true);
}

async function switchAccount(seatCode, password, confirmReserved = false) {
  const original = identity();
  if (confirmReserved && !linked.some(account => String(account.seatCode) === String(seatCode)) && !/^[1-9][1-6][1-5]$/.test(String(seatCode))) {
    const hiddenDialogs = [...document.querySelectorAll('dialog[open]')].map(element => ({
      element, visibility: element.style.visibility, inert: element.inert,
    }));
    hiddenDialogs.forEach(({ element }) => {
      element.style.visibility = 'hidden';
      element.inert = true;
    });
    let confirmed;
    try {
    confirmed = await new Promise(resolve => {
      let accepted = false;
      const confirmation = ui.modal({
        title: 'Reserved Seat Code',
        body: '<p>An invalid seat code was entered. Are you sure you want to use this code?</p>',
        buttons: [
          { text: 'Back', class: 'cancel-button', close: true },
          { text: `Use ${seatCode}`, class: 'submit-button', close: true, onclick: () => { accepted = true; } },
        ],
      });
      confirmation.addEventListener('close', () => resolve(accepted), { once: true });
      confirmation.querySelector('.submit-button')?.focus();
    });
    } finally {
      hiddenDialogs.forEach(({ element, visibility, inert }) => {
        element.style.visibility = visibility;
        element.inert = inert;
      });
    }
    if (!confirmed) return false;
    if (identity() !== original) throw new Error('The active account changed. Open Seat Code Switcher again.');
  }
  ui.toast('Authenticating...', 2000, 'info', 'bi bi-key');
  const result = await auth.authenticateAccountSwitch(seatCode, password);
  if (!result?.current || !result?.account || !validSeatCode(result.current.seatCode) || !validSeatCode(result.account.seatCode)) {
    throw new Error('The seat code switcher returned an invalid account. Refresh and try again.');
  }
  if (identity() !== original) throw new Error('The active account changed. Open Seat Code Switcher again.');
  if (ui.unsavedChanges && !window.confirm('Switch accounts and discard your unsaved work?')) return;
  remember(result.current, storage.get('password'));
  remember(result.account, password);
  await storage.idbReady;
  await storage.idbDelete('cache');
  await storage.idbDelete('adminCache');
  storage.delete('cache');
  if (identity() !== original) throw new Error('The active account changed. Open Seat Code Switcher again.');
  window.__drawInstance?.destroy?.();
  const next = { code: result.account.seatCode, password: String(password) };
  if (storage.get('developer')) next.developer = true;
  localStorage.setItem(storage.id, JSON.stringify(next));
  storage.syncWithCookie();
  ui.setUnsavedChanges?.(false);
  const url = new URL(window.location.href);
  url.search = '';
  url.hash = '';
  url.searchParams.set('code', result.account.seatCode);
  window.location.replace(url.href);
}

let addingAccount = false;

export function isAddingAccount() {
  return addingAccount;
}

function addAccount(seat = '', message = '') {
  dialog?.close();
  addingAccount = true;
  ui.view('settings/code', true);
  const input = document.querySelector('.code-input');
  const section = document.querySelector('[data-link-account]');
  const password = document.getElementById('link-seat-password');
  input.value = seat;
  password.value = '';
  section.hidden = false;
  if (message) ui.toast(message, 5000, 'error', 'bi bi-exclamation-triangle-fill');
  const settings = document.querySelector('dialog[data-modal-page="settings"]');
  function resetAddingAccount() {
    addingAccount = false;
    section.hidden = true;
    password.value = '';
    settings.removeEventListener('close', resetAddingAccount);
    settings.removeEventListener('view', resetAddingAccount);
  }
  settings.addEventListener('close', resetAddingAccount);
  settings.addEventListener('view', resetAddingAccount);
  input.focus();
}

export async function submitAddedAccount(seat) {
  if (!addingAccount || busy) return;
  const password = document.getElementById('link-seat-password');
  if (!validSeatCode(seat) || !password.value) {
    ui.toast('Enter a valid three-digit seat code and password.', 5000, 'error', 'bi bi-exclamation-triangle-fill');
    return;
  }
  busy = true;
  const submit = document.querySelector('.save-code-button, #save-code-button');
  submit.disabled = true;
  let cancelled = false;
  try {
    cancelled = (await switchAccount(seat, password.value, true)) === false;
  } catch (error) {
    ui.toast(error.message, 5000, 'error', 'bi bi-exclamation-triangle-fill');
    if (error.account === 'current') {
      addingAccount = false;
      ui.view('');
      signInAgain();
    }
  } finally {
    busy = false;
    submit.disabled = false;
  }
  if (cancelled) {
    const settings = document.querySelector('dialog[data-modal-page="settings"]');
    if (settings?.open) settings.close();
    addingAccount = false;
    await openAccountSwitcher();
  }
}
function renderAccounts() {
  const list = dialog.querySelector('.account-switch-list');
  list.replaceChildren();
  for (const account of validAccounts(linked)) {
    const row = document.createElement('div');
    row.className = 'button-grid';
    const current = account.seatCode === String(storage.get('code'));
    const select = document.createElement('button');
    const courses = Array.isArray(account.courses) ? account.courses.filter(name => typeof name === 'string').join(', ') : '';
    select.textContent = `Seat ${account.seatCode}${courses ? ` - ${courses}` : ''}${current ? ' (Current)' : ''}`;
    select.style.width = 'inherit';
    select.style.textAlign = 'left';
    select.disabled = current;
    select.addEventListener('click', async () => {
      if (busy) return;
      const saved = accounts().find(item => item.seatCode === account.seatCode);
      if (!saved) {
        addAccount(account.seatCode);
        return;
      }
      busy = true;
      select.disabled = true;
      const status = dialog.querySelector('.account-switch-status');
      status.textContent = 'Switching accounts...';
      try {
        await switchAccount(account.seatCode, saved.password);
        status.textContent = '';
      } catch (error) {
        status.textContent = error.message;
        if (error.account === 'current') {
          signInAgain();
        } else if (error.account === 'target') {
          addAccount(account.seatCode, error.message);
        }
      } finally {
        busy = false;
        select.disabled = current;
      }
    });
    row.append(select);
    if (!current) {
      const remove = document.createElement('button');
      remove.innerHTML = '<i class="bi bi-x"></i>';
      remove.setAttribute('square', '');
      remove.setAttribute('aria-label', 'Forget');
      remove.addEventListener('click', async () => {
        if (busy) return;
        busy = true;
        const status = dialog.querySelector('.account-switch-status');
        try {
          linked = validAccounts(await auth.linkedAccounts(account.seatCode));
          localStorage.setItem(accountKey, JSON.stringify(accounts().filter(item => item.seatCode !== account.seatCode)));
          renderAccounts();
          status.textContent = '';
        } catch (error) {
          status.textContent = error.message;
          if (error.account === 'current') signInAgain();
        } finally {
          busy = false;
        }
      });
      row.append(remove);
    }
    list.append(row);
  }
}

export async function openAccountSwitcher() {
  if (!storage.get('code') || !storage.get('password')) {
    ui.view('settings/code', true);
    return;
  }
  if (dialog?.open || busy) return;
  ui.view();
  dialog = ui.modal({
    title: 'Seat Code Switcher',
    body: '<p>Switch between seat codes.</p><p class="account-switch-status" role="status">Loading seat codes...</p><div class="account-switch-list col"></div>',
    buttons: [{ text: 'Add Seat Code', class: 'account-switch-add', close: false, onclick: () => { if (!busy) addAccount(); } }],
  });
  const opened = dialog;
  const add = dialog.querySelector('.account-switch-add');
  add.disabled = true;
  const original = identity();
  try {
    linked = validAccounts(await auth.linkedAccounts());
    for (const saved of accounts()) {
      if (linked.some(account => account.seatCode === saved.seatCode)) continue;
      if (localStorage.getItem('virtual-accounts-migrated')) break;
      try {
        await auth.authenticateAccountSwitch(saved.seatCode, saved.password);
      } catch (error) {
        if (error.account !== 'target') throw error;
      }
    }
    linked = validAccounts(await auth.linkedAccounts());
    localStorage.setItem('virtual-accounts-migrated', 'true');
    if ((identity() !== original) || (dialog !== opened) || !opened.open) return;
    remember(linked.find(account => account.seatCode === String(storage.get('code'))), storage.get('password'));
    renderAccounts();
    dialog.querySelector('.account-switch-status').textContent = '';
    add.disabled = false;
  } catch (error) {
    if ((identity() !== original) || (dialog !== opened) || !opened.open) return;
    dialog.querySelector('.account-switch-status').textContent = error.message;
    if (error.account === 'current') signInAgain();
  }
}

window.addEventListener('storage', event => {
  if (event.key !== storage.id) return;
  try {
    const before = JSON.parse(event.oldValue || '{}');
    const after = JSON.parse(event.newValue || '{}');
    if (String(before.code || '') !== String(after.code || '')) window.location.reload();
  } catch {
    window.location.reload();
  }
});
