(() => {
  'use strict';

  const $ = (selector, root = document) => root.querySelector(selector);
  const $$ = (selector, root = document) => Array.from(root.querySelectorAll(selector));
  const CONFIG = window.EFB_SUPABASE || null;
  const SUPABASE_URL = CONFIG && CONFIG.url ? String(CONFIG.url).replace(/\/+$/, '') : '';
  const SUPABASE_KEY = CONFIG && CONFIG.key ? String(CONFIG.key) : '';
  const SESSION_KEY = 'efb-deposit-admin-session-v1';
  const numberFormat = new Intl.NumberFormat('en-US');
  const formatNumber = (value) => numberFormat.format(Math.round(Number(value) || 0));
  const formatDecimal = (value) => numberFormat.format(Number(value) || 0);
  const pad = (value) => String(value).padStart(2, '0');
  const escapeHTML = (value) => String(value ?? '').replace(/[&<>"']/g, (character) => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;'
  }[character]));

  const STATUS_LABELS = {
    submitted: '待核验',
    verified: '已核验',
    issued: '已开立',
    cancelled: '已取消'
  };

  const els = {
    loginView: $('#admin-login-view'),
    consoleView: $('#admin-console-view'),
    loginForm: $('#admin-login-form'),
    loginEmail: $('#admin-email'),
    loginPassword: $('#admin-password'),
    loginError: $('#admin-login-error'),
    loginSubmit: $('#admin-login-submit'),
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
    detailDialog: $('#deposit-detail-dialog'),
    detailForm: $('#detail-form'),
    detailId: $('#detail-id'),
    detailCertificate: $('#detail-certificate'),
    detailCreated: $('#detail-created'),
    detailDepositor: $('#detail-depositor'),
    detailAccount: $('#detail-account'),
    detailPrincipal: $('#detail-principal'),
    detailRate: $('#detail-rate'),
    detailWeekly: $('#detail-weekly'),
    detailStatus: $('#detail-status'),
    detailNotes: $('#detail-notes'),
    detailError: $('#detail-error'),
    detailStatusMessage: $('#detail-status-message'),
    detailDelete: $('#detail-delete'),
    detailClose: $('#detail-close')
  };

  let session = null;
  let deposits = [];
  let settings = null;
  let activeView = 'deposits';
  let activeDetail = null;
  let loading = false;

  function updateClock() {
    const now = new Date();
    if (els.liveDate) els.liveDate.textContent = `${now.getFullYear()}.${pad(now.getMonth() + 1)}.${pad(now.getDate())}`;
    if (els.liveTime) els.liveTime.textContent = `${pad(now.getHours())}:${pad(now.getMinutes())}:${pad(now.getSeconds())}`;
  }

  function formatDateTime(value) {
    if (!value) return '—';
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return '—';
    return `${date.getFullYear()}.${pad(date.getMonth() + 1)}.${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}`;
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
    if (title) title.textContent = busy ? '正在验证…' : '登录管理端';
    if (subtitle) subtitle.textContent = busy ? 'AUTHENTICATING' : 'SIGN IN';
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

  function readSession() {
    try {
      const raw = sessionStorage.getItem(SESSION_KEY);
      return raw ? JSON.parse(raw) : null;
    } catch (error) {
      return null;
    }
  }

  function saveSession() {
    if (!session) return;
    try {
      sessionStorage.setItem(SESSION_KEY, JSON.stringify(session));
    } catch (error) {
      // Session storage can be unavailable in hardened browser modes.
    }
  }

  function clearSession() {
    session = null;
    try {
      sessionStorage.removeItem(SESSION_KEY);
    } catch (error) {
      // Ignore.
    }
  }

  function sessionFromPayload(payload, fallbackEmail = '') {
    return {
      accessToken: payload.access_token,
      refreshToken: payload.refresh_token,
      expiresAt: Date.now() + (Number(payload.expires_in) || 3600) * 1000,
      email: payload.user?.email || fallbackEmail
    };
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

  async function signIn(email, password) {
    if (!SUPABASE_URL || !SUPABASE_KEY) {
      throw new Error('Supabase 配置缺失，无法连接管理端。');
    }
    const response = await fetch(`${SUPABASE_URL}/auth/v1/token?grant_type=password`, {
      method: 'POST',
      headers: {
        apikey: SUPABASE_KEY,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({ email, password })
    });
    const payload = await parseJson(response);
    if (!response.ok || !payload || !payload.access_token) {
      const message = errorMessage(payload, `登录失败（HTTP ${response.status}）`);
      if (/invalid login credentials/i.test(message)) throw new Error('管理员邮箱或密码不正确。');
      if (/email not confirmed/i.test(message)) throw new Error('管理员邮箱尚未验证，请先在 Supabase 完成验证。');
      throw new Error(message);
    }
    session = sessionFromPayload(payload, email);
    saveSession();
  }

  async function refreshSession() {
    if (!session || !session.refreshToken) throw new Error('会话已过期，请重新登录。');
    const response = await fetch(`${SUPABASE_URL}/auth/v1/token?grant_type=refresh_token`, {
      method: 'POST',
      headers: {
        apikey: SUPABASE_KEY,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({ refresh_token: session.refreshToken })
    });
    const payload = await parseJson(response);
    if (!response.ok || !payload || !payload.access_token) {
      throw new Error('会话已过期，请重新登录。');
    }
    const email = session.email;
    session = sessionFromPayload(payload, email);
    saveSession();
  }

  async function validateSession() {
    if (!session || !session.accessToken) return false;
    try {
      if (session.expiresAt <= Date.now() + 60000) await refreshSession();
      const response = await fetch(`${SUPABASE_URL}/auth/v1/user`, {
        headers: {
          apikey: SUPABASE_KEY,
          Authorization: `Bearer ${session.accessToken}`
        }
      });
      if (response.ok) {
        const user = await parseJson(response);
        if (user && user.email) {
          session.email = user.email;
          saveSession();
        }
        return true;
      }
      if (response.status === 401) {
        await refreshSession();
        return true;
      }
      return false;
    } catch (error) {
      return false;
    }
  }

  async function authFetch(path, options = {}) {
    if (!session || !session.accessToken) throw new Error('请先登录管理端。');
    if (session.expiresAt <= Date.now() + 30000) {
      await refreshSession();
    }

    const headers = {
      apikey: SUPABASE_KEY,
      Authorization: `Bearer ${session.accessToken}`,
      Accept: 'application/json',
      ...(options.headers || {})
    };
    if (options.body && !headers['Content-Type']) headers['Content-Type'] = 'application/json';

    let response = await fetch(`${SUPABASE_URL}${path}`, { ...options, headers });
    if (response.status === 401) {
      await refreshSession();
      headers.Authorization = `Bearer ${session.accessToken}`;
      response = await fetch(`${SUPABASE_URL}${path}`, { ...options, headers });
    }
    return response;
  }

  async function rest(path, options = {}) {
    const response = await authFetch(`/rest/v1/${path}`, options);
    const payload = response.status === 204 ? null : await parseJson(response);
    if (!response.ok) {
      const error = new Error(errorMessage(payload, `数据库请求失败（HTTP ${response.status}）`));
      error.status = response.status;
      throw error;
    }
    return payload;
  }

  function showLogin(message = '') {
    setHidden(els.loginView, false);
    setHidden(els.consoleView, true);
    setHidden(els.logout, true);
    setHidden(els.userEmail, true);
    if (els.userEmail) els.userEmail.textContent = '';
    setLoginError(message);
    switchView('deposits', false);
    setLoginBusy(false);
    if (els.loginPassword) els.loginPassword.value = '';
    if (els.loginEmail) els.loginEmail.focus();
  }

  async function enterConsole() {
    if (!session) return;
    setHidden(els.loginView, true);
    setHidden(els.consoleView, false);
    setHidden(els.logout, false);
    if (els.userEmail) {
      els.userEmail.textContent = session.email || '';
      els.userEmail.hidden = false;
      els.userEmail.title = session.email || '';
    }
    setLoginError('');
    switchView('deposits', false);
    await loadData();
  }

  function setNavActive(view) {
    $$('[data-admin-view]').forEach((button) => {
      button.classList.toggle('is-active', button.dataset.adminView === view);
    });
  }

  function switchView(view, scroll = true) {
    if (!session) return;
    activeView = view === 'settings' ? 'settings' : 'deposits';
    setNavActive(activeView);
    setHidden(els.depositsView, activeView !== 'deposits');
    setHidden(els.settingsView, activeView !== 'settings');
    if (scroll) {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  }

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
        <td><span class="admin-depositor">${escapeHTML(record.depositor || '—')}</span><span class="admin-account">${escapeHTML(record.settlement_account || '—')}</span></td>
        <td><span class="admin-money">${formatNumber(record.principal)} DC</span></td>
        <td><span class="admin-money">${formatNumber(record.weekly_interest)} DC</span></td>
        <td>${statusBadge(record.status)}</td>
        <td><span class="admin-money">${formatDateTime(record.created_at)}</span></td>
        <td><button type="button" class="admin-row-action" data-record-id="${escapeHTML(record.id)}">详情 <span aria-hidden="true">↗</span></button></td>
      </tr>
    `).join('');
    if (els.depositsEmpty) els.depositsEmpty.hidden = rows.length > 0 || loading;
  }

  function showDepositError(error) {
    setListError(error?.message || '存单列表加载失败。');
  }

  async function loadData() {
    if (!session) return;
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
      if (els.lastRefresh) els.lastRefresh.textContent = `同步于 ${todayLabel()}`;
    } catch (error) {
      if (error.status === 401) {
        clearSession();
        showLogin('登录状态已过期，请重新登录。');
        return;
      }
      showDepositError(error);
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
    if (els.detailDepositor) els.detailDepositor.value = record.depositor || '';
    if (els.detailAccount) els.detailAccount.value = record.settlement_account || '';
    if (els.detailPrincipal) els.detailPrincipal.value = Number(record.principal || 0);
    if (els.detailRate) els.detailRate.value = `${Number(record.weekly_rate || 0).toFixed(2)}% / 周`;
    if (els.detailWeekly) els.detailWeekly.value = Number(record.weekly_interest || 0).toFixed(2);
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

  function wireEvents() {
    if (els.loginForm) {
      els.loginForm.addEventListener('submit', async (event) => {
        event.preventDefault();
        const email = (els.loginEmail?.value || '').trim();
        const password = els.loginPassword?.value || '';
        if (!email || !password) {
          setLoginError('请输入管理员邮箱和密码。');
          return;
        }
        setLoginError('');
        setLoginBusy(true);
        try {
          await signIn(email, password);
          await enterConsole();
        } catch (error) {
          setLoginError(error.message || '登录失败，请重试。');
          clearSession();
        } finally {
          setLoginBusy(false);
        }
      });
    }

    if (els.logout) {
      els.logout.addEventListener('click', async () => {
        try {
          if (session && session.accessToken) {
            await fetch(`${SUPABASE_URL}/auth/v1/logout`, {
              method: 'POST',
              headers: {
                apikey: SUPABASE_KEY,
                Authorization: `Bearer ${session.accessToken}`
              }
            });
          }
        } catch (error) {
          // Local logout still applies.
        }
        clearSession();
        deposits = [];
        settings = null;
        showLogin('');
      });
    }

    $$('[data-admin-view]').forEach((button) => {
      button.addEventListener('click', () => {
        if (!session) return;
        switchView(button.dataset.adminView);
        if (button.dataset.adminView === 'settings') fillSettingsForm();
      });
    });

    if (els.search) els.search.addEventListener('input', renderTable);
    if (els.statusFilter) els.statusFilter.addEventListener('change', renderTable);
    if (els.refresh) els.refresh.addEventListener('click', loadData);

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
    }

    if (els.settingsForm) els.settingsForm.addEventListener('submit', saveSettings);

    // Keep keyboard escape behavior but release our pointer to the record.
    if (els.detailDialog) {
      els.detailDialog.addEventListener('close', () => {
        activeDetail = null;
      });
    }
  }

  async function boot() {
    updateClock();
    window.setInterval(updateClock, 1000);
    wireEvents();

    if (!SUPABASE_URL || !SUPABASE_KEY) {
      showLogin('Supabase 配置缺失，管理端尚未连接数据库。');
      if (els.loginSubmit) els.loginSubmit.disabled = true;
      return;
    }

    session = readSession();
    if (!session) {
      showLogin('');
      return;
    }

    const valid = await validateSession();
    if (!valid) {
      clearSession();
      showLogin('登录状态已过期，请重新登录。');
      return;
    }
    await enterConsole();
  }

  boot();
})();
