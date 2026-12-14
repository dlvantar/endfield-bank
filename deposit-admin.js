(() => {
  'use strict';

  const $ = (selector, root = document) => root.querySelector(selector);
  const $$ = (selector, root = document) => Array.from(root.querySelectorAll(selector));
  const CONFIG = window.EFB_SUPABASE || null;
  const SUPABASE_URL = CONFIG && CONFIG.url ? String(CONFIG.url).replace(/\/+$/, '') : '';
  const SUPABASE_KEY = CONFIG && CONFIG.key ? String(CONFIG.key) : '';
  const KEY_SESSION = 'efb-deposit-key-session-v2';
  const numberFormat = new Intl.NumberFormat('en-US');
  const formatNumber = (value) => numberFormat.format(Math.round(Number(value) || 0));
  const pad = (value) => String(value).padStart(2, '0');
  const escapeHTML = (value) => String(value ?? '').replace(/[&<>"']/g, (character) => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;'
  }[character]));

  const KEY_PERIOD_SECONDS = 120;
  const KEY_PERIOD_MS = KEY_PERIOD_SECONDS * 1000;
  const STATUS_LABELS = {
    submitted: '待核验',
    verified: '已核验',
    issued: '已开立',
    cancelled: '已取消'
  };

  const LOAN_STATUS_LABELS = {
    submitted: '待审核',
    reviewing: '审核中',
    approved: '已批准',
    declined: '已拒绝',
    funded: '已放款'
  };

  const MATERIAL_STATUS_LABELS = {
    submitted: '待确认',
    confirmed: '已确认',
    preparing: '备货中',
    delivered: '已交付',
    cancelled: '已取消'
  };

  const els = {
    loginView: $('#admin-login-view'),
    consoleView: $('#admin-console-view'),
    loginForm: $('#admin-login-form'),
    loginKey: $('#admin-key'),
    loginError: $('#admin-login-error'),
    loginSubmit: $('#admin-login-submit'),
    keyCountdown: $('#admin-key-countdown'),
    userEmail: $('#admin-user-email'),
    logout: $('#admin-logout'),
    liveDate: $('#live-date'),
    liveTime: $('#live-time'),
    lastRefresh: $('#admin-last-refresh'),
    stats: {
      total: $('#stat-total'),
      submitted: $('#stat-submitted'),
      issued: $('#stat-issued'),
      principal: $('#stat-principal'),
      weekly: $('#stat-weekly')
    },
    depositsView: $('#admin-view-deposits'),
    settingsView: $('#admin-view-settings'),
    depositsBody: $('#deposits-body'),
    depositsEmpty: $('#deposits-empty'),
    depositsLoading: $('#deposits-loading'),
    depositsError: $('#deposits-error'),
    search: $('#deposit-search'),
    statusFilter: $('#status-filter'),
    refresh: $('#deposits-refresh'),
    settingsForm: $('#settings-form'),
    settingsRate: $('#settings-rate'),
    settingsMin: $('#settings-min'),
    settingsMax: $('#settings-max'),
    settingsNameZh: $('#settings-name-zh'),
    settingsNameEn: $('#settings-name-en'),
    settingsNoticeZh: $('#settings-notice-zh'),
    settingsNoticeEn: $('#settings-notice-en'),
    settingsStatus: $('#settings-status'),
    loansView: $('#admin-view-loans'),
    siteView: $('#admin-view-site'),
    materialsView: $('#admin-view-materials'),
    materialSearch: $('#material-search'),
    materialStatusFilter: $('#material-status-filter'),
    materialsRefresh: $('#materials-refresh'),
    materialsBody: $('#material-orders-body'),
    materialsEmpty: $('#material-orders-empty'),
    materialsLoading: $('#material-orders-loading'),
    materialsError: $('#material-orders-error'),
    materialStatTotal: $('#material-stat-total'),
    materialStatSubmitted: $('#material-stat-submitted'),
    materialStatActive: $('#material-stat-active'),
    materialStatTotalDc: $('#material-stat-total-dc'),
    loansBody: $('#loans-body'),
    loansEmpty: $('#loans-empty'),
    loansLoading: $('#loans-loading'),
    loansError: $('#loans-error'),
    loanSearch: $('#loan-search'),
    loanStatusFilter: $('#loan-status-filter'),
    loansRefresh: $('#loans-refresh'),
    loanSiteFrame: $('#loan-site-frame'),
    loanSiteOpen: $('#loan-site-open'),
    detailDialog: $('#deposit-detail-dialog'),
    detailForm: $('#detail-form'),
    detailId: $('#detail-id'),
    detailCertificate: $('#detail-certificate'),
    detailCreated: $('#detail-created'),
    detailDiscord: $('#detail-discord'),
    detailDepositor: $('#detail-depositor'),
    detailAccount: $('#detail-account'),
    detailPrincipal: $('#detail-principal'),
    detailRate: $('#detail-rate'),
    detailWeekly: $('#detail-weekly'),
    detailValueDate: $('#detail-value-date'),
    detailWeeks: $('#detail-weeks'),
    detailAccrued: $('#detail-accrued'),
    detailNextInterest: $('#detail-next-interest'),
    detailStatus: $('#detail-status'),
    detailNotes: $('#detail-notes'),
    detailError: $('#detail-error'),
    detailStatusMessage: $('#detail-status-message'),
    detailDelete: $('#detail-delete'),
    detailClose: $('#detail-close')
  };

  let deposits = [];
  let settings = null;
  let loanApplications = [];
  let materialOrders = [];
  let activeView = 'deposits';
  let activeDetail = null;
  let loading = false;
  let keyCountdownTimer = null;

  function normalizeAccessKey(value) {
    return String(value || '').toUpperCase().replace(/[^0-9A-Z]/g, '').slice(0, 32);
  }

  function formatAccessKey(value) {
    return normalizeAccessKey(value).replace(/(.{4})(?=.)/g, '$1 ');
  }

  function updateClock() {
    const now = new Date();
    if (els.liveDate) els.liveDate.textContent = `${now.getFullYear()}.${pad(now.getMonth() + 1)}.${pad(now.getDate())}`;
    if (els.liveTime) els.liveTime.textContent = `${pad(now.getHours())}:${pad(now.getMinutes())}:${pad(now.getSeconds())}`;
  }

  function updateKeyCountdown() {
    if (!els.keyCountdown) return;
    const remaining = Math.max(1, Math.ceil((KEY_PERIOD_MS - (Date.now() % KEY_PERIOD_MS)) / 1000));
    els.keyCountdown.textContent = String(remaining).padStart(2, '0');
  }

  function formatDateTime(value) {
    if (!value) return '—';
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return '—';
    return `${date.getFullYear()}.${pad(date.getMonth() + 1)}.${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}`;
  }

  function formatDateOnly(date) {
    if (!date || Number.isNaN(date.getTime())) return '—';
    return `${date.getFullYear()}.${pad(date.getMonth() + 1)}.${pad(date.getDate())}`;
  }

  function depositAccrual(record, now = new Date()) {
    const valueDateText = String(record?.value_date || '').slice(0, 10);
    const valueDate = valueDateText ? new Date(`${valueDateText}T00:00:00`) : null;
    const validDate = valueDate && !Number.isNaN(valueDate.getTime());
    const active = Boolean(validDate && record?.status === 'issued');
    let weeks = 0;
    let accrued = 0;
    let nextInterest = null;

    if (validDate) {
      const elapsed = Math.max(0, now.getTime() - valueDate.getTime());
      weeks = Math.floor(elapsed / (7 * 24 * 60 * 60 * 1000));
      accrued = active ? weeks * Number(record.weekly_interest || 0) : 0;
      nextInterest = active
        ? new Date(valueDate.getTime() + (weeks + 1) * 7 * 24 * 60 * 60 * 1000)
        : null;
    }

    return { valueDate: validDate ? valueDate : null, active, weeks, accrued, nextInterest };
  }

  function accrualCell(record) {
    const accrual = depositAccrual(record);
    if (!accrual.valueDate) return '<span class="admin-accrual-pending">—</span>';
    if (!accrual.active) {
      return `<span class="admin-accrual-pending">${record.status === 'cancelled' ? '已取消' : '待开立'}</span>`;
    }
    return `<span class="admin-money">${accrual.weeks} 周</span><span class="admin-account">${formatNumber(accrual.accrued)} DC</span>`;
  }

  function updateDetailAccrual(record) {
    if (!record) return;
    const accrual = depositAccrual(record);
    if (els.detailValueDate) els.detailValueDate.textContent = accrual.valueDate ? formatDateOnly(accrual.valueDate) : '—';
    if (els.detailWeeks) {
      if (!accrual.valueDate) els.detailWeeks.textContent = '—';
      else if (!accrual.active) els.detailWeeks.textContent = record.status === 'cancelled' ? '已取消' : '待开立';
      else els.detailWeeks.textContent = `${accrual.weeks} 周`;
    }
    if (els.detailAccrued) {
      els.detailAccrued.textContent = accrual.active ? `${formatNumber(accrual.accrued)} DC` : '—';
    }
    if (els.detailNextInterest) {
      els.detailNextInterest.textContent = accrual.active && accrual.nextInterest
        ? formatDateOnly(accrual.nextInterest)
        : '—';
    }
  }

  function todayLabel() {
    const now = new Date();
    return `${pad(now.getHours())}:${pad(now.getMinutes())}:${pad(now.getSeconds())}`;
  }

  function setHidden(element, hidden) {
    if (element) element.hidden = Boolean(hidden);
  }

  function setLoginError(message) {
    if (!els.loginError) return;
    els.loginError.hidden = !message;
    const text = els.loginError.querySelector('p');
    if (text) text.textContent = message || '';
  }

  function setLoginBusy(busy) {
    if (!els.loginSubmit) return;
    els.loginSubmit.disabled = busy;
    els.loginSubmit.setAttribute('aria-busy', String(busy));
    const title = els.loginSubmit.querySelector('.submit-copy b');
    const subtitle = els.loginSubmit.querySelector('.submit-copy em');
    if (title) title.textContent = busy ? '验证中…' : '验证并进入';
    if (subtitle) subtitle.textContent = busy ? 'VERIFYING' : 'VERIFY KEY';
  }

  function setListError(message) {
    if (!els.depositsError) return;
    els.depositsError.hidden = !message;
    const text = els.depositsError.querySelector('p');
    if (text) text.textContent = message || '';
  }

  function setListLoading(value) {
    loading = Boolean(value);
    if (els.depositsLoading) els.depositsLoading.hidden = !loading;
  }

  function setSettingsStatus(message, tone = 'success') {
    if (!els.settingsStatus) return;
    els.settingsStatus.hidden = !message;
    els.settingsStatus.classList.remove('is-pending', 'is-success', 'is-error');
    if (message) els.settingsStatus.classList.add(`is-${tone}`);
    els.settingsStatus.textContent = message || '';
  }

  function setDetailStatus(message, tone = 'success') {
    if (!els.detailStatusMessage) return;
    els.detailStatusMessage.hidden = !message;
    els.detailStatusMessage.classList.remove('is-pending', 'is-success', 'is-error');
    if (message) els.detailStatusMessage.classList.add(`is-${tone}`);
    els.detailStatusMessage.textContent = message || '';
  }

  function setDetailError(message) {
    if (!els.detailError) return;
    els.detailError.hidden = !message;
    const text = els.detailError.querySelector('p');
    if (text) text.textContent = message || '';
  }

  function statusBadge(status) {
    const safeStatus = STATUS_LABELS[status] ? status : 'submitted';
    return `<span class="admin-status admin-status--${safeStatus}">${STATUS_LABELS[safeStatus]}</span>`;
  }

  function getSessionToken() {
    try {
      return sessionStorage.getItem(KEY_SESSION) || '';
    } catch (error) {
      return '';
    }
  }

  function setSessionToken(token) {
    try {
      if (token) sessionStorage.setItem(KEY_SESSION, token);
      else sessionStorage.removeItem(KEY_SESSION);
    } catch (error) {
      // Session storage can be unavailable in hardened browser modes.
    }
  }

  function keySessionActive() {
    return Boolean(getSessionToken());
  }

  async function parseJson(response) {
    try {
      return await response.json();
    } catch (error) {
      return null;
    }
  }

  function errorMessage(payload, fallback) {
    if (!payload) return fallback;
    return payload.error_description
      || payload.msg
      || payload.message
      || payload.error
      || payload.hint
      || payload.details
      || fallback;
  }

  async function createAdminSession(accessKey) {
    const response = await fetch(`${SUPABASE_URL}/rest/v1/rpc/admin_create_session`, {
      method: 'POST',
      headers: {
        apikey: SUPABASE_KEY,
        'Content-Type': 'application/json',
        Accept: 'application/json'
      },
      body: JSON.stringify({ candidate_key: accessKey })
    });
    const payload = await parseJson(response);
    if (!response.ok) {
      const message = errorMessage(payload, '密钥验证失败。');
      if (/invalid access key/i.test(message)) {
        throw new Error('密钥错误或已过期。请使用本地 EndfieldKeygen-Secure 获取当前周期密钥。');
      }
      throw new Error(message);
    }
    const token = typeof payload === 'string' ? payload : payload?.token;
    if (!token || typeof token !== 'string') throw new Error('服务端未返回有效会话。');
    return token;
  }

  async function checkAdminSession() {
    const token = getSessionToken();
    if (!token) return false;
    const response = await fetch(`${SUPABASE_URL}/rest/v1/rpc/admin_session_valid`, {
      method: 'POST',
      headers: {
        apikey: SUPABASE_KEY,
        'x-admin-session': token,
        'Content-Type': 'application/json',
        Accept: 'application/json'
      },
      body: '{}'
    });
    if (!response.ok) return false;
    const payload = await parseJson(response);
    return payload === true;
  }

  async function revokeAdminSession() {
    const token = getSessionToken();
    if (!token) return;
    try {
      await fetch(`${SUPABASE_URL}/rest/v1/rpc/admin_revoke_session`, {
        method: 'POST',
        headers: {
          apikey: SUPABASE_KEY,
          'Content-Type': 'application/json',
          Accept: 'application/json'
        },
        body: JSON.stringify({ session_token: token })
      });
    } catch (error) {
      // Local logout still applies if the network is unavailable.
    }
  }

  async function adminFetch(path, options = {}) {
    if (!keySessionActive()) throw new Error('请先验证动态密钥。');
    const headers = {
      apikey: SUPABASE_KEY,
      'x-admin-session': getSessionToken(),
      Accept: 'application/json',
      ...(options.headers || {})
    };
    if (options.body && !headers['Content-Type']) headers['Content-Type'] = 'application/json';
    return fetch(`${SUPABASE_URL}${path}`, { ...options, headers });
  }

  async function rest(path, options = {}) {
    const response = await adminFetch(`/rest/v1/${path}`, options);
    const payload = response.status === 204 ? null : await parseJson(response);
    if (!response.ok) {
      const error = new Error(errorMessage(payload, `数据库请求失败（HTTP ${response.status}）`));
      error.status = response.status;
      throw error;
    }
    return payload;
  }

  function showKeyLogin(message = '') {
    setHidden(els.loginView, false);
    setHidden(els.consoleView, true);
    setHidden(els.logout, true);
    setHidden(els.userEmail, true);
    if (els.userEmail) els.userEmail.textContent = '';
    if (els.loginKey) {
      els.loginKey.value = '';
      els.loginKey.focus();
    }
    setLoginError(message);
    setLoginBusy(false);
    setNavActive('deposits');
    setHidden(els.depositsView, false);
    setHidden(els.settingsView, true);
    setHidden(els.loansView, true);
    setHidden(els.siteView, true);
    if (els.loanSiteFrame) {
      els.loanSiteFrame.removeAttribute('src');
      els.loanSiteFrame.dataset.loaded = '';
    }
    updateKeyCountdown();
  }

  async function enterConsole() {
    if (!keySessionActive()) return;
    setHidden(els.loginView, true);
    setHidden(els.consoleView, false);
    setHidden(els.logout, false);
    if (els.userEmail) {
      els.userEmail.textContent = '动态密钥 / VERIFIED';
      els.userEmail.hidden = false;
      els.userEmail.title = '32 位动态密钥已验证';
    }
    setLoginError('');
    const requestedView = new URLSearchParams(window.location.search).get('view');
    switchView(requestedView || 'deposits', false);
    await loadData();
  }

  function setNavActive(view) {
    $$('[data-admin-view]').forEach((button) => {
      button.classList.toggle('is-active', button.dataset.adminView === view);
    });
  }

  function switchView(view, scroll = true) {
    if (!keySessionActive()) return;
    const allowed = ['deposits', 'settings', 'loans', 'materials', 'site'];
    activeView = allowed.indexOf(view) >= 0 ? view : 'deposits';
    setNavActive(activeView);
    setHidden(els.depositsView, activeView !== 'deposits');
    setHidden(els.settingsView, activeView !== 'settings');
    setHidden(els.loansView, activeView !== 'loans');
    setHidden(els.materialsView, activeView !== 'materials');
    setHidden(els.siteView, activeView !== 'site');
    if (activeView === 'site') loadLoanSiteFrame();
    if (scroll) window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function sendLoanSiteSession() {
    if (!els.loanSiteFrame || !els.loanSiteFrame.contentWindow) return;
    const token = getSessionToken();
    if (!token) return;
    els.loanSiteFrame.contentWindow.postMessage({
      type: 'efb-admin-session',
      token
    }, window.location.origin);
  }

  function loadLoanSiteFrame() {
    if (!els.loanSiteFrame) return;
    if (els.loanSiteFrame.dataset.loaded !== '1') {
      els.loanSiteFrame.dataset.loaded = '1';
      els.loanSiteFrame.src = './loan-admin.html?embed=1&v=9';
      els.loanSiteFrame.addEventListener('load', sendLoanSiteSession, { once: true });
    } else {
      sendLoanSiteSession();
    }
  }

  window.addEventListener('message', (event) => {
    if (event.origin !== window.location.origin) return;
    if (!event.data || event.data.type !== 'efb-loan-admin-ready') return;
    if (!els.loanSiteFrame || event.source !== els.loanSiteFrame.contentWindow) return;
    sendLoanSiteSession();
  });

  function renderStats() {
    const total = deposits.length;
    const submitted = deposits.filter((record) => record.status === 'submitted').length;
    const issued = deposits.filter((record) => record.status === 'issued').length;
    const principal = deposits.reduce((sum, record) => sum + Number(record.principal || 0), 0);
    const weekly = deposits.reduce((sum, record) => sum + Number(record.weekly_interest || 0), 0);
    if (els.stats.total) els.stats.total.textContent = formatNumber(total);
    if (els.stats.submitted) els.stats.submitted.textContent = formatNumber(submitted);
    if (els.stats.issued) els.stats.issued.textContent = formatNumber(issued);
    if (els.stats.principal) els.stats.principal.textContent = formatNumber(principal);
    if (els.stats.weekly) els.stats.weekly.textContent = formatNumber(weekly);
  }

  function filteredDeposits() {
    const search = (els.search?.value || '').trim().toLowerCase();
    const status = els.statusFilter?.value || 'all';
    return deposits.filter((record) => {
      if (status !== 'all' && record.status !== status) return false;
      if (!search) return true;
      return [
        record.certificate_id,
        record.depositor,
        record.settlement_account
      ].some((value) => String(value || '').toLowerCase().includes(search));
    });
  }

  function renderTable() {
    if (!els.depositsBody) return;
    const rows = filteredDeposits();
    els.depositsBody.innerHTML = rows.map((record) => `
      <tr>
        <td><span class="admin-cert">${escapeHTML(record.certificate_id || '—')}</span></td>
        <td><span class="admin-depositor">${escapeHTML(record.depositor || '—')}</span><span class="admin-account">${escapeHTML(record.settlement_account || '—')}</span><span class="admin-discord">${escapeHTML(identityLabel(record))}</span></td>
        <td><span class="admin-money">${formatNumber(record.principal)} DC</span></td>
        <td><span class="admin-money">${formatNumber(record.weekly_interest)} DC</span></td>
        <td>${accrualCell(record)}</td>
        <td>${statusBadge(record.status)}</td>
        <td><span class="admin-money">${formatDateTime(record.created_at)}</span></td>
        <td><button type="button" class="admin-row-action" data-record-id="${escapeHTML(record.id)}">详情 <span aria-hidden="true">↗</span></button></td>
      </tr>
    `).join('');
    if (els.depositsEmpty) els.depositsEmpty.hidden = rows.length > 0 || loading;
  }

  function identityLabel(record) {
    const parts = [];
    const discordName = String(record?.discord_username || '').trim();
    const discordId = String(record?.discord_id || '').trim();
    const fluxerName = String(record?.fluxer_username || '').trim();
    const fluxerId = String(record?.fluxer_id || '').trim();

    if (discordName || discordId) {
      parts.push(`Discord @${discordName || 'linked'}${discordId ? ` · ${discordId}` : ''}`);
    }
    if (fluxerName || fluxerId) {
      parts.push(`Fluxer @${fluxerName || 'linked'}${fluxerId ? ` · ${fluxerId}` : ''}`);
    }
    return parts.length ? parts.join(' / ') : '未绑定身份';
  }

  function setMaterialError(message) {
    if (!els.materialsError) return;
    els.materialsError.hidden = !message;
    const text = els.materialsError.querySelector('p');
    if (text) text.textContent = message || '';
  }

  function materialStatusOptions(selected) {
    return Object.keys(MATERIAL_STATUS_LABELS).map((status) => (
      `<option value="${status}"${status === selected ? ' selected' : ''}>${MATERIAL_STATUS_LABELS[status]}</option>`
    )).join('');
  }

  function filteredMaterialOrders() {
    const search = String(els.materialSearch?.value || '').trim().toLowerCase();
    const status = els.materialStatusFilter?.value || 'all';
    return materialOrders.filter((record) => {
      if (status !== 'all' && record.status !== status) return false;
      if (!search) return true;
      return [
        record.order_no,
        record.buyer_name,
        record.company_code,
        record.delivery_node,
        record.discord_username,
        record.fluxer_username
      ].filter(Boolean).join(' ').toLowerCase().includes(search);
    });
  }

  function renderMaterialStats() {
    const submitted = materialOrders.filter((record) => record.status === 'submitted').length;
    const active = materialOrders.filter((record) => ['confirmed', 'preparing'].includes(record.status)).length;
    const totalDc = materialOrders.reduce((sum, record) => sum + (Number(record.total_dc) || 0), 0);
    if (els.materialStatTotal) els.materialStatTotal.textContent = String(materialOrders.length);
    if (els.materialStatSubmitted) els.materialStatSubmitted.textContent = String(submitted);
    if (els.materialStatActive) els.materialStatActive.textContent = String(active);
    if (els.materialStatTotalDc) els.materialStatTotalDc.textContent = `${formatNumber(totalDc)} DC`;
  }

  function renderMaterialTable() {
    if (!els.materialsBody) return;
    const rows = filteredMaterialOrders();
    renderMaterialStats();
    els.materialsBody.innerHTML = rows.map((record) => {
      const items = Array.isArray(record.items) ? record.items : [];
      const itemHtml = items.map((item) => (
        `<span class="admin-material-item"><b>${escapeHTML(item.code || '—')}</b> × ${Number(item.qty) || 0}</span>`
      )).join('') || '<span class="admin-material-note">—</span>';
      return `
        <tr>
          <td><span class="admin-cert">${escapeHTML(record.order_no || '—')}</span><span class="admin-account">${escapeHTML(record.auth_provider === 'fluxer' ? 'FLUXER / PRUN' : 'DISCORD')}</span></td>
          <td><span class="admin-depositor">${escapeHTML(record.buyer_name || '—')}</span><span class="admin-account">公司代码 / CODE · ${escapeHTML(record.company_code || '—')}</span><span class="admin-account">收货节点 / NODE · ${escapeHTML(record.delivery_node || '—')}</span>${record.notes ? `<span class="admin-material-note">${escapeHTML(record.notes)}</span>` : ''}</td>
          <td><span class="admin-discord">${escapeHTML(identityLabel(record))}</span></td>
          <td><div class="admin-material-items">${itemHtml}</div></td>
          <td><span class="admin-money">${formatNumber(record.total_dc)} DC</span></td>
          <td><select class="admin-loan-status" data-material-id="${escapeHTML(record.id)}" aria-label="更新建材采购单状态">${materialStatusOptions(record.status)}</select></td>
          <td><span class="admin-money">${formatDateTime(record.created_at)}</span></td>
        </tr>`;
    }).join('');
    if (els.materialsEmpty) els.materialsEmpty.hidden = rows.length > 0 || Boolean(els.materialsLoading && !els.materialsLoading.hidden);
  }

  async function updateMaterialStatus(id, status) {
    setMaterialError('');
    try {
      const updated = await rest(`material_orders?id=eq.${encodeURIComponent(id)}`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Prefer: 'return=representation'
        },
        body: JSON.stringify({ status })
      });
      const record = Array.isArray(updated) ? updated[0] : updated;
      if (record) {
        materialOrders = materialOrders.map((item) => String(item.id) === String(record.id) ? record : item);
      } else {
        materialOrders = materialOrders.map((item) => String(item.id) === String(id) ? { ...item, status } : item);
      }
      renderMaterialTable();
    } catch (error) {
      setMaterialError(error.message || '建材采购单状态更新失败。');
      renderMaterialTable();
    }
  }

  function setLoanError(message) {
    if (!els.loansError) return;
    els.loansError.hidden = !message;
    const text = els.loansError.querySelector('p');
    if (text) text.textContent = message || '';
  }

  function filteredLoans() {
    const search = (els.loanSearch?.value || '').trim().toLowerCase();
    const status = els.loanStatusFilter?.value || 'all';
    return loanApplications.filter((record) => {
      if (status !== 'all' && record.status !== status) return false;
      if (!search) return true;
      return [
        record.application_id,
        record.applicant,
        record.company
      ].some((value) => String(value || '').toLowerCase().includes(search));
    });
  }

  function loanStatusOptions(selected) {
    return Object.keys(LOAN_STATUS_LABELS).map((status) => (
      `<option value="${status}"${status === selected ? ' selected' : ''}>${LOAN_STATUS_LABELS[status]}</option>`
    )).join('');
  }

  function renderLoanTable() {
    if (!els.loansBody) return;
    const rows = filteredLoans();
    els.loansBody.innerHTML = rows.map((record) => {
      const rate = (Number(record.weekly_rate || 0) * 100).toFixed(2);
      return `
        <tr>
          <td><span class="admin-cert">${escapeHTML(record.application_id || '—')}</span></td>
          <td><span class="admin-depositor">${escapeHTML(record.applicant || '—')}</span><span class="admin-account">${escapeHTML(record.company || '无公司')}</span><span class="admin-discord">${escapeHTML(identityLabel(record))}</span></td>
          <td><span class="admin-money">${formatNumber(record.amount)} DC</span></td>
          <td><span class="admin-money">${escapeHTML(String(record.term_weeks || '—'))} 周 · ${rate}%</span></td>
          <td><span class="admin-money">${formatNumber(record.total_repayment)} DC</span></td>
          <td><select class="admin-loan-status" data-loan-id="${escapeHTML(record.id)}" aria-label="更新借款申请状态">${loanStatusOptions(record.status)}</select></td>
          <td><span class="admin-money">${formatDateTime(record.created_at)}</span></td>
          <td><button type="button" class="admin-row-delete" data-loan-delete="${escapeHTML(record.id)}" title="删除借款申请" aria-label="删除借款申请"><svg><use href="#i-trash"></use></svg></button></td>
        </tr>
      `;
    }).join('');
    if (els.loansEmpty) els.loansEmpty.hidden = rows.length > 0 || Boolean(els.loansLoading && !els.loansLoading.hidden);
  }

  async function updateLoanStatus(id, status) {
    setLoanError('');
    try {
      const rows = await rest(`loan_applications?id=eq.${encodeURIComponent(id)}`, {
        method: 'PATCH',
        headers: { Prefer: 'return=representation' },
        body: JSON.stringify({ status })
      });
      const updated = Array.isArray(rows) ? rows[0] : null;
      if (updated) {
        loanApplications = loanApplications.map((item) => String(item.id) === String(updated.id) ? updated : item);
      } else {
        loanApplications = loanApplications.map((item) => String(item.id) === String(id) ? { ...item, status } : item);
      }
      renderLoanTable();
    } catch (error) {
      setLoanError(error.message || '借款状态更新失败。');
      renderLoanTable();
    }
  }

  async function deleteLoan(id) {
    const record = loanApplications.find((item) => String(item.id) === String(id));
    if (!record) return;
    if (!window.confirm(`确认删除借款申请 ${record.application_id}？此操作不可撤销。`)) return;
    setLoanError('');
    try {
      await rest(`loan_applications?id=eq.${encodeURIComponent(id)}`, { method: 'DELETE' });
      loanApplications = loanApplications.filter((item) => String(item.id) !== String(id));
      renderLoanTable();
    } catch (error) {
      setLoanError(error.message || '借款申请删除失败。');
    }
  }

  async function loadData() {
    if (!keySessionActive()) return;
    const valid = await checkAdminSession();
    if (!valid) {
      setSessionToken('');
      deposits = [];
      settings = null;
      showKeyLogin('管理会话已过期，请重新验证动态密钥。');
      return;
    }
    setListError('');
    setListLoading(true);
    try {
      const [records, settingRows] = await Promise.all([
        rest('deposits?select=*&order=created_at.desc'),
        rest('deposit_settings?select=*&id=eq.1')
      ]);
      deposits = Array.isArray(records) ? records : [];
      settings = Array.isArray(settingRows) ? settingRows[0] || null : null;
      renderStats();
      renderTable();
      fillSettingsForm();
      if (els.loansLoading) els.loansLoading.hidden = false;
      try {
        const loanRows = await rest('loan_applications?select=*&order=created_at.desc');
        loanApplications = Array.isArray(loanRows) ? loanRows : [];
        setLoanError('');
      } catch (loanError) {
        loanApplications = [];
        setLoanError(loanError.message || '借款申请加载失败。');
      } finally {
        if (els.loansLoading) els.loansLoading.hidden = true;
      }
      renderLoanTable();
      if (els.materialsLoading) els.materialsLoading.hidden = false;
      try {
        const materialRows = await rest('material_orders?select=*&order=created_at.desc');
        materialOrders = Array.isArray(materialRows) ? materialRows : [];
        setMaterialError('');
      } catch (materialError) {
        materialOrders = [];
        setMaterialError(materialError.message || '建材采购单加载失败。');
      } finally {
        if (els.materialsLoading) els.materialsLoading.hidden = true;
      }
      renderMaterialTable();
      if (els.lastRefresh) els.lastRefresh.textContent = `同步于 ${todayLabel()}`;
    } catch (error) {
      if (error.status === 401 || error.status === 403) {
        setSessionToken('');
        showKeyLogin('管理会话已过期，请重新验证动态密钥。');
      } else {
        setListError(error.message || '存单列表加载失败。');
      }
    } finally {
      setListLoading(false);
      if (els.depositsEmpty) els.depositsEmpty.hidden = filteredDeposits().length > 0 || loading;
    }
  }

  function fillSettingsForm() {
    if (!settings) return;
    if (els.settingsRate) els.settingsRate.value = Number(settings.weekly_rate);
    if (els.settingsMin) els.settingsMin.value = Number(settings.min_amount);
    if (els.settingsMax) els.settingsMax.value = Number(settings.max_amount);
    if (els.settingsNameZh) els.settingsNameZh.value = settings.product_name_zh || '';
    if (els.settingsNameEn) els.settingsNameEn.value = settings.product_name_en || '';
    if (els.settingsNoticeZh) els.settingsNoticeZh.value = settings.notice_zh || '';
    if (els.settingsNoticeEn) els.settingsNoticeEn.value = settings.notice_en || '';
  }

  function recalcDetailWeekly() {
    if (!activeDetail || !els.detailPrincipal || !els.detailWeekly) return;
    const principal = Number(els.detailPrincipal.value || 0);
    const rate = Number(activeDetail.weekly_rate || 0);
    const weekly = principal > 0 ? principal * rate / 100 : 0;
    els.detailWeekly.value = weekly.toFixed(2);
  }

  function openDetail(id) {
    const record = deposits.find((item) => String(item.id) === String(id));
    if (!record) return;
    activeDetail = record;
    if (els.detailId) els.detailId.value = record.id;
    if (els.detailCertificate) els.detailCertificate.textContent = record.certificate_id || '—';
    if (els.detailCreated) els.detailCreated.textContent = `提交于 ${formatDateTime(record.created_at)}`;
    if (els.detailDiscord) els.detailDiscord.textContent = identityLabel(record);
    if (els.detailDepositor) els.detailDepositor.value = record.depositor || '';
    if (els.detailAccount) els.detailAccount.value = record.settlement_account || '';
    if (els.detailPrincipal) els.detailPrincipal.value = Number(record.principal || 0);
    if (els.detailRate) els.detailRate.value = `${Number(record.weekly_rate || 0).toFixed(2)}% / 周`;
    if (els.detailWeekly) els.detailWeekly.value = Number(record.weekly_interest || 0).toFixed(2);
    updateDetailAccrual(record);
    if (els.detailStatus) els.detailStatus.value = record.status || 'submitted';
    if (els.detailNotes) els.detailNotes.value = record.instructions || '';
    setDetailError('');
    setDetailStatus('');
    if (els.detailDialog) els.detailDialog.showModal();
  }

  function closeDetail() {
    if (els.detailDialog) els.detailDialog.close();
    activeDetail = null;
  }

  async function saveDetail(options = {}) {
    if (!activeDetail) return false;
    const depositor = (els.detailDepositor?.value || '').trim();
    const account = (els.detailAccount?.value || '').trim();
    const principal = Number(els.detailPrincipal?.value || 0);
    const status = els.detailStatus?.value || 'submitted';

    if (depositor.length < 2) {
      setDetailError('存款人名称至少需要 2 个字符。');
      return false;
    }
    if (account.length < 2) {
      setDetailError('结算账户至少需要 2 个字符。');
      return false;
    }
    if (!principal || principal <= 0) {
      setDetailError('存入金额必须大于 0。');
      return false;
    }

    setDetailError('');
    setDetailStatus('正在保存…', 'pending');
    const weeklyInterest = principal * Number(activeDetail.weekly_rate || 0) / 100;
    try {
      const rows = await rest(`deposits?id=eq.${encodeURIComponent(activeDetail.id)}`, {
        method: 'PATCH',
        headers: { Prefer: 'return=representation' },
        body: JSON.stringify({
          depositor,
          settlement_account: account,
          principal,
          weekly_interest: weeklyInterest,
          status,
          instructions: (els.detailNotes?.value || '').trim()
        })
      });
      const updated = Array.isArray(rows) ? rows[0] : null;
      if (updated) {
        deposits = deposits.map((item) => String(item.id) === String(updated.id) ? updated : item);
        activeDetail = updated;
      } else {
        activeDetail = {
          ...activeDetail,
          depositor,
          settlement_account: account,
          principal,
          weekly_interest: weeklyInterest,
          status,
          instructions: (els.detailNotes?.value || '').trim()
        };
        deposits = deposits.map((item) => String(item.id) === String(activeDetail.id) ? activeDetail : item);
      }
      renderStats();
      renderTable();
      updateDetailAccrual(activeDetail);
      setDetailStatus('变更已保存。', 'success');
      if (!options.silent) setDetailStatusMessageTimer();
      return true;
    } catch (error) {
      setDetailStatus('');
      setDetailError(error.message || '保存失败，请重试。');
      return false;
    }
  }

  let detailStatusTimer = null;

  function setDetailStatusMessageTimer() {
    window.clearTimeout(detailStatusTimer);
    detailStatusTimer = window.setTimeout(() => setDetailStatus(''), 3500);
  }

  async function deleteDetail() {
    if (!activeDetail) return;
    const confirmed = window.confirm(`确认删除存单 ${activeDetail.certificate_id}？此操作不可撤销。`);
    if (!confirmed) return;
    setDetailError('');
    setDetailStatus('正在删除…', 'pending');
    try {
      await rest(`deposits?id=eq.${encodeURIComponent(activeDetail.id)}`, { method: 'DELETE' });
      deposits = deposits.filter((item) => String(item.id) !== String(activeDetail.id));
      closeDetail();
      renderStats();
      renderTable();
    } catch (error) {
      setDetailStatus('');
      setDetailError(error.message || '删除失败，请重试。');
    }
  }

  async function markDetailStatus(status) {
    if (!activeDetail || !els.detailStatus) return;
    els.detailStatus.value = status;
    await saveDetail({ silent: false });
  }

  async function saveSettings(event) {
    event.preventDefault();
    const rate = Number(els.settingsRate?.value || 0);
    const min = Number(els.settingsMin?.value || 0);
    const max = Number(els.settingsMax?.value || 0);
    const nameZh = (els.settingsNameZh?.value || '').trim();
    const nameEn = (els.settingsNameEn?.value || '').trim();

    if (!rate || rate <= 0 || rate > 100) {
      setSettingsStatus('周利率必须在 0–100% 之间。', 'error');
      return;
    }
    if (!min || min <= 0) {
      setSettingsStatus('起存金额必须大于 0。', 'error');
      return;
    }
    if (!max || max < min) {
      setSettingsStatus('单笔上限必须大于或等于起存金额。', 'error');
      return;
    }
    if (!nameZh || !nameEn) {
      setSettingsStatus('中英文产品名称均不能为空。', 'error');
      return;
    }

    const submit = els.settingsForm?.querySelector('.admin-settings-submit');
    if (submit) submit.disabled = true;
    setSettingsStatus('正在保存产品参数…', 'pending');
    try {
      const rows = await rest('deposit_settings?id=eq.1', {
        method: 'PATCH',
        headers: { Prefer: 'return=representation' },
        body: JSON.stringify({
          weekly_rate: rate,
          min_amount: min,
          max_amount: max,
          product_name_zh: nameZh,
          product_name_en: nameEn,
          notice_zh: (els.settingsNoticeZh?.value || '').trim(),
          notice_en: (els.settingsNoticeEn?.value || '').trim()
        })
      });
      settings = Array.isArray(rows) ? rows[0] || settings : settings;
      fillSettingsForm();
      setSettingsStatus('产品参数已保存，公开存单页会在下一次打开时同步。', 'success');
    } catch (error) {
      setSettingsStatus(error.message || '产品参数保存失败。', 'error');
    } finally {
      if (submit) submit.disabled = false;
    }
  }

  function handleKeyInput() {
    if (!els.loginKey) return;
    const formatted = formatAccessKey(els.loginKey.value);
    if (els.loginKey.value !== formatted) els.loginKey.value = formatted;
    setLoginError('');
  }

  function wireEvents() {
    if (els.loginKey) els.loginKey.addEventListener('input', handleKeyInput);

    if (els.loginForm) {
      els.loginForm.addEventListener('submit', async (event) => {
        event.preventDefault();
        const entered = normalizeAccessKey(els.loginKey?.value || '');
        if (entered.length !== 32) {
          setLoginError(`请输入完整的 32 位密钥。当前已输入 ${entered.length} 位。`);
          return;
        }
        setLoginError('');
        setLoginBusy(true);
        try {
          const token = await createAdminSession(entered);
          setSessionToken(token);
          await enterConsole();
        } catch (error) {
          setSessionToken('');
          setLoginError(error.message || '密钥验证失败，请重试。');
        } finally {
          setLoginBusy(false);
        }
      });
    }

    if (els.logout) {
      els.logout.addEventListener('click', async () => {
        await revokeAdminSession();
        setSessionToken('');
        deposits = [];
        settings = null;
        loanApplications = [];
        materialOrders = [];
        showKeyLogin('');
      });
    }

    $$('[data-admin-view]').forEach((button) => {
      button.addEventListener('click', () => {
        if (!keySessionActive()) return;
        switchView(button.dataset.adminView);
        if (button.dataset.adminView === 'settings') fillSettingsForm();
      });
    });

    if (els.search) els.search.addEventListener('input', renderTable);
    if (els.statusFilter) els.statusFilter.addEventListener('change', renderTable);
    if (els.refresh) els.refresh.addEventListener('click', loadData);
    if (els.loanSearch) els.loanSearch.addEventListener('input', renderLoanTable);
    if (els.loanStatusFilter) els.loanStatusFilter.addEventListener('change', renderLoanTable);
    if (els.loansRefresh) els.loansRefresh.addEventListener('click', loadData);
    if (els.loansBody) {
      els.loansBody.addEventListener('change', (event) => {
        const select = event.target.closest('.admin-loan-status');
        if (!select) return;
        updateLoanStatus(select.dataset.loanId, select.value);
      });
      els.loansBody.addEventListener('click', (event) => {
        const button = event.target.closest('[data-loan-delete]');
        if (!button) return;
        deleteLoan(button.dataset.loanDelete);
      });
    }

    if (els.materialSearch) els.materialSearch.addEventListener('input', renderMaterialTable);
    if (els.materialStatusFilter) els.materialStatusFilter.addEventListener('change', renderMaterialTable);
    if (els.materialsRefresh) els.materialsRefresh.addEventListener('click', loadData);
    if (els.materialsBody) {
      els.materialsBody.addEventListener('change', (event) => {
        const select = event.target.closest('.admin-loan-status');
        if (!select) return;
        updateMaterialStatus(select.dataset.materialId, select.value);
      });
    }

    if (els.depositsBody) {
      els.depositsBody.addEventListener('click', (event) => {
        const button = event.target.closest('[data-record-id]');
        if (!button) return;
        openDetail(button.dataset.recordId);
      });
    }

    if (els.detailPrincipal) els.detailPrincipal.addEventListener('input', recalcDetailWeekly);
    if (els.detailForm) {
      els.detailForm.addEventListener('submit', async (event) => {
        event.preventDefault();
        await saveDetail();
      });
    }
    if (els.detailDelete) els.detailDelete.addEventListener('click', deleteDetail);
    if (els.detailClose) els.detailClose.addEventListener('click', closeDetail);

    $$('[data-mark-status]').forEach((button) => {
      button.addEventListener('click', () => markDetailStatus(button.dataset.markStatus));
    });

    if (els.detailDialog) {
      els.detailDialog.addEventListener('click', (event) => {
        if (event.target === els.detailDialog) closeDetail();
      });
      els.detailDialog.addEventListener('close', () => {
        activeDetail = null;
      });
    }

    if (els.settingsForm) els.settingsForm.addEventListener('submit', saveSettings);
  }

  async function boot() {
    updateClock();
    window.setInterval(updateClock, 1000);
    updateKeyCountdown();
    keyCountdownTimer = window.setInterval(updateKeyCountdown, 1000);
    wireEvents();
    window.setInterval(() => {
      if (!keySessionActive()) return;
      if (activeView === 'deposits') renderTable();
      if (activeView === 'materials') renderMaterialTable();
      if (activeDetail) updateDetailAccrual(activeDetail);
    }, 60000);

    if (!SUPABASE_URL || !SUPABASE_KEY) {
      showKeyLogin('Supabase 配置缺失，管理端尚未连接数据库。');
      if (els.loginSubmit) els.loginSubmit.disabled = true;
      return;
    }

    if (keySessionActive()) {
      const valid = await checkAdminSession();
      if (valid) {
        await enterConsole();
      } else {
        setSessionToken('');
        showKeyLogin('管理会话已过期，请重新验证动态密钥。');
      }
    } else {
      showKeyLogin('');
    }
  }

  boot();
})();
