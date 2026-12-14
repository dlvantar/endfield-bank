(() => {
  'use strict';

  const $ = (selector, root = document) => root.querySelector(selector);
  const $$ = (selector, root = document) => Array.from(root.querySelectorAll(selector));
  const EN = String(document.documentElement.lang || '').toLowerCase().startsWith('en');
  const numberFormat = new Intl.NumberFormat('en-US');
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const pad = (value) => String(value).padStart(2, '0');
  const formatNumber = (value) => numberFormat.format(Math.round(Number(value) || 0));
  const formatRate = (value) => (Number.isFinite(Number(value)) ? Number(value) : 0).toFixed(2);
  const clamp = (value, min, max) => Math.min(Math.max(value, min), max);

  const SUPABASE_TIMEOUT = 15000;
  const SUPABASE = window.EFB_SUPABASE || null;

  const DEFAULT_AMOUNT = 1000000;
  const DEFAULT_SETTINGS = {
    weeklyRate: 2.00,
    minAmount: 100000,
    maxAmount: 10000000,
    productNameZh: '联合清算活期存单',
    productNameEn: 'Joint Clearing Demand Deposit',
    noticeZh: '',
    noticeEn: ''
  };

  let weeklyRate = DEFAULT_SETTINGS.weeklyRate;
  let minAmount = DEFAULT_SETTINGS.minAmount;
  let maxAmount = DEFAULT_SETTINGS.maxAmount;
  let productNameZh = DEFAULT_SETTINGS.productNameZh;
  let productNameEn = DEFAULT_SETTINGS.productNameEn;
  let noticeZh = DEFAULT_SETTINGS.noticeZh;
  let noticeEn = DEFAULT_SETTINGS.noticeEn;

  const COPY = EN ? {
    quickAria: (amount) => `Fill ${formatNumber(amount)} DC`,
    depositorError: 'Enter a depositor name of at least 2 characters.',
    accountError: 'Enter a valid settlement account or company code.',
    amountError: (min, max) => `Enter an amount between ${formatNumber(min)} and ${formatNumber(max)} DC.`,
    consentError: 'Please accept the deposit terms before submitting.',
    alertCount: (count) => `Please review ${count} highlighted ${count === 1 ? 'field' : 'fields'} and submit again.`,
    saving: 'Adding the deposit instruction to the review queue…',
    sent: 'Demand deposit instruction added to the review queue. The bank email notification will be sent by Supabase.',
    failed: (message) => `Submit failed: ${message}`,
    notSentAlert: 'The deposit instruction was not saved. Check your connection and try again.',
    dbUnavailable: 'The deposit database is not configured. Please contact the bank administrator.',
    button: 'Submit Deposit',
    buttonSending: 'Sending deposit…',
    buttonSub: 'SUBMIT DEPOSIT',
    buttonSubSending: 'SENDING VIA SECURE MAIL',
    receiptLede: (days) => `Your demand deposit instruction is in the bank review queue. Certificate issuance follows review within ${days} business days; weekly interest accrues from the value date.`,
    subject: (id, depositor, amount) => `[EFB EN] Demand Deposit ${id} · ${depositor} · ${formatNumber(amount)} DC`,
    fromName: 'Endfield Settlement Bank · Demand Deposit',
    consentValue: 'Accepted',
    emailFields: {
      certificate: 'Certificate_ID',
      depositor: 'Depositor',
      account: 'Settlement_Account',
      principal: 'Principal_DC',
      product: 'Product_Type',
      rate: 'Weekly_Rate',
      weeklyInterest: 'Estimated_Weekly_Interest',
      valueDate: 'Value_Date',
      instructions: 'Instructions',
      submittedAt: 'Submitted_At',
      source: 'Source_Page',
      consent: 'Terms'
    }
  } : {
    quickAria: (amount) => `填入 ${formatNumber(amount)} 调度券`,
    depositorError: '请输入至少 2 个字符的存款人名称。',
    accountError: '请输入有效的结算账户或公司代码。',
    amountError: (min, max) => `存入金额需在 ${formatNumber(min)}–${formatNumber(max)} DC 之间。`,
    consentError: '提交前请确认活期存单条款。',
    alertCount: (count) => `请检查 ${count} 项标记的资料后重新提交。`,
    saving: '正在将存单写入审核队列…',
    sent: '活期存单已提交至审核队列，银行通知邮件将由 Supabase 发送。',
    failed: (message) => `提交失败：${message}`,
    notSentAlert: '存单未能进入审核队列，请检查网络后重试。',
    dbUnavailable: '存单数据库尚未配置，请联系银行管理员。',
    button: '提交存单',
    buttonSending: '正在发送存单…',
    buttonSub: 'SUBMIT DEPOSIT',
    buttonSubSending: 'SENDING VIA SECURE MAIL',
    receiptLede: (days) => `活期存单申请已进入银行审核队列。核验后将在 ${days} 个工作日内完成存单开立，周利息自起息日起计算。`,
    subject: (id, depositor, amount) => `[EFB] 活期存单申请 ${id} · ${depositor} · ${formatNumber(amount)} DC`,
    fromName: '终末地联合结算银行 · 活期存单',
    consentValue: '已确认',
    emailFields: {
      certificate: '存单编号',
      depositor: '存款人',
      account: '结算账户',
      principal: '存入金额',
      product: '存单类型',
      rate: '周利率',
      weeklyInterest: '每周预计收益',
      valueDate: '起息日',
      instructions: '备注',
      submittedAt: '提交时间',
      source: '来源页面',
      consent: '协议确认'
    }
  };

  const liveDate = $('#live-date');
  const liveTime = $('#live-time');
  const syncTime = $('#deposit-sync');
  const form = $('#deposit-form');
  const depositorInput = $('#depositor');
  const accountInput = $('#deposit-account');
  const amountInput = $('#deposit-amount');
  const notesInput = $('#deposit-notes');
  const consentInput = $('#deposit-consent');
  const consentRow = $('#deposit-consent-row');
  const formAlert = $('#deposit-alert');
  const submitStatus = $('#deposit-submit-status');
  const submitButton = form ? form.querySelector('.submit-button') : null;
  const submitButtonTitle = submitButton ? submitButton.querySelector('.submit-copy b') : null;
  const submitButtonSubtitle = submitButton ? submitButton.querySelector('.submit-copy em') : null;
  const botcheckInput = $('#deposit-botcheck');
  const successDialog = $('#deposit-success-dialog');
  const submitAnother = $('#deposit-submit-another');
  const certificateBookBody = $('#certificate-book-body');
  const certificateBookState = $('#certificate-book-state');
  const certificateBookRefresh = $('#certificate-refresh');

  const errorMap = {
    depositor: { input: depositorInput, error: $('#depositor-error') },
    account: { input: accountInput, error: $('#account-error') },
    amount: { input: amountInput, error: $('#amount-error') },
    consent: { input: consentInput, error: $('#consent-error') }
  };

  let sending = false;

  function productName() {
    return EN ? productNameEn : productNameZh;
  }

  function updateClock() {
    const now = new Date();
    const date = `${now.getFullYear()}.${pad(now.getMonth() + 1)}.${pad(now.getDate())}`;
    const time = `${pad(now.getHours())}:${pad(now.getMinutes())}:${pad(now.getSeconds())}`;
    if (liveDate) liveDate.textContent = date;
    if (liveTime) liveTime.textContent = time;
    if (syncTime) syncTime.textContent = time;
  }

  function setText(id, value) {
    const element = document.getElementById(id);
    if (element) element.textContent = value;
  }

  function getAmount() {
    if (!amountInput) return 0;
    const digits = amountInput.value.replace(/\D/g, '');
    return digits ? Number(digits) : 0;
  }

  function formatAmountField(preserveCaret = false) {
    if (!amountInput) return;
    const previous = amountInput.value;
    const caret = preserveCaret && amountInput.selectionStart !== null ? amountInput.selectionStart : previous.length;
    const digitsBefore = previous.slice(0, caret).replace(/\D/g, '').length;
    const digits = previous.replace(/\D/g, '').replace(/^0+(?=\d)/, '').slice(0, 12);
    const formatted = digits ? formatNumber(Number(digits)) : '';
    amountInput.value = formatted;

    if (preserveCaret && document.activeElement === amountInput) {
      let digitCount = 0;
      let nextCaret = formatted.length;
      if (digitsBefore === 0) {
        nextCaret = 0;
      } else {
        for (let index = 0; index < formatted.length; index += 1) {
          if (/\d/.test(formatted[index])) digitCount += 1;
          if (digitCount === digitsBefore) {
            nextCaret = index + 1;
            break;
          }
        }
      }
      amountInput.setSelectionRange(nextCaret, nextCaret);
    }
  }

  function formatDate(date) {
    return `${date.getFullYear()}.${pad(date.getMonth() + 1)}.${pad(date.getDate())}`;
  }

  function formatISODate(date) {
    return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
  }

  function formatMailTime(date) {
    return `${formatDate(date)} ${pad(date.getHours())}:${pad(date.getMinutes())}`;
  }

  function amountHelpText() {
    if (EN) {
      return `Minimum ${formatNumber(minAmount)} DC · maximum ${formatNumber(maxAmount)} DC per certificate · fixed ${formatRate(weeklyRate)}% weekly rate.`;
    }
    return `起存金额 ${formatNumber(minAmount)} DC，单笔上限 ${formatNumber(maxAmount)} DC，周利率固定 ${formatRate(weeklyRate)}%。`;
  }

  function applySettings(settings) {
    if (!settings) return;
    const nextRate = Number(settings.weeklyRate);
    const nextMin = Number(settings.minAmount);
    const nextMax = Number(settings.maxAmount);

    if (Number.isFinite(nextRate) && nextRate > 0) weeklyRate = nextRate;
    if (Number.isFinite(nextMin) && nextMin > 0) minAmount = nextMin;
    if (Number.isFinite(nextMax) && nextMax >= minAmount) maxAmount = nextMax;
    if (maxAmount < minAmount) maxAmount = minAmount;
    productNameZh = String(settings.productNameZh || productNameZh);
    productNameEn = String(settings.productNameEn || productNameEn);
    noticeZh = String(settings.noticeZh || '');
    noticeEn = String(settings.noticeEn || '');

    setText('deposit-hero-rate', `${formatRate(weeklyRate)}%`);
    setText('deposit-rate-stat', formatRate(weeklyRate));
    setText('deposit-fixed-rate', `${formatRate(weeklyRate)}%`);
    setText('deposit-rate-inline', `${formatRate(weeklyRate)}%`);
    setText('deposit-terms-rate', `${formatRate(weeklyRate)}%`);
    setText('deposit-min-value', formatNumber(minAmount));
    setText('deposit-hero-title', productName());
    setText('deposit-product-type', productName());

    const help = document.getElementById('amount-help');
    if (help) help.textContent = amountHelpText();

    const notice = EN ? noticeEn : noticeZh;
    const noticeElement = document.getElementById('deposit-settings-notice');
    if (noticeElement) {
      noticeElement.textContent = notice;
      noticeElement.hidden = !notice;
    }

    if (amountInput) {
      const current = getAmount();
      if (!current || current < minAmount || current > maxAmount) {
        amountInput.value = formatNumber(clamp(DEFAULT_AMOUNT, minAmount, maxAmount));
      }
      maxAmount = Math.max(maxAmount, minAmount);
    }

    renderQuickAmounts();
    updateEstimate();
  }

  async function loadRemoteSettings() {
    if (!SUPABASE || !SUPABASE.url || !SUPABASE.key || !SUPABASE.settingsTable) return;
    const controller = new AbortController();
    const timeout = window.setTimeout(() => controller.abort(), SUPABASE_TIMEOUT);
    try {
      const response = await fetch(`${SUPABASE.url}/rest/v1/${SUPABASE.settingsTable}?select=*&id=eq.1`, {
        headers: {
          apikey: SUPABASE.key,
          Authorization: `Bearer ${SUPABASE.key}`,
          Accept: 'application/json'
        },
        cache: 'no-store',
        signal: controller.signal
      });
      if (!response.ok) return;
      const rows = await response.json();
      const row = Array.isArray(rows) ? rows[0] : null;
      if (!row) return;
      applySettings({
        weeklyRate: row.weekly_rate,
        minAmount: row.min_amount,
        maxAmount: row.max_amount,
        productNameZh: row.product_name_zh,
        productNameEn: row.product_name_en,
        noticeZh: row.notice_zh,
        noticeEn: row.notice_en
      });
    } catch (error) {
      // The public form keeps its safe defaults when settings are unavailable.
    } finally {
      window.clearTimeout(timeout);
    }
  }

  function renderQuickAmounts() {
    const container = $('#deposit-quick-amounts');
    if (!container) return;
    const candidates = [
      minAmount,
      Math.min(500000, maxAmount),
      Math.min(1000000, maxAmount),
      maxAmount
    ].map((value) => Math.round(value));
    const values = Array.from(new Set(candidates))
      .filter((value) => value >= minAmount && value <= maxAmount)
      .sort((a, b) => a - b);

    container.innerHTML = values.map((value) => `
      <button type="button" class="quick-chip${value === getAmount() ? ' is-active' : ''}" data-amount="${value}" aria-label="${COPY.quickAria(value)}" aria-pressed="${value === getAmount()}">${formatNumber(value)}</button>
    `).join('');
  }

  function updateEstimate() {
    const amount = getAmount();
    const safeAmount = Math.max(0, amount);
    const weeklyInterest = safeAmount * (weeklyRate / 100);
    const hasAmount = safeAmount > 0;

    setText('deposit-weekly-interest', hasAmount ? formatNumber(weeklyInterest) : '—');
    setText('deposit-principal', hasAmount ? formatNumber(safeAmount) : '—');
    setText('deposit-rate-inline', `${formatRate(weeklyRate)}%`);
    setText('deposit-principal-detail', hasAmount ? `${formatNumber(safeAmount)} DC` : '—');
    setText('deposit-rate-detail', `${formatRate(weeklyRate)}% / ${EN ? 'week' : '周'}`);
    setText('deposit-weekly-detail', hasAmount ? `${formatNumber(weeklyInterest)} DC` : '—');

    $$('#deposit-quick-amounts .quick-chip').forEach((chip) => {
      const active = Number(chip.dataset.amount) === safeAmount;
      chip.classList.toggle('is-active', active);
      chip.setAttribute('aria-pressed', String(active));
    });
  }

  function clearFieldError(key) {
    const entry = errorMap[key];
    if (!entry || !entry.input) return;
    const wrapper = entry.input.closest('.field, .consent-row');
    if (wrapper) wrapper.classList.remove('has-error');
    entry.input.removeAttribute('aria-invalid');
    if (entry.error) entry.error.textContent = '';
  }

  function setFieldError(key, message) {
    const entry = errorMap[key];
    if (!entry || !entry.input) return;
    const wrapper = entry.input.closest('.field, .consent-row');
    if (wrapper) wrapper.classList.add('has-error');
    entry.input.setAttribute('aria-invalid', 'true');
    if (entry.error) entry.error.textContent = message;
  }

  function clearAllErrors() {
    Object.keys(errorMap).forEach(clearFieldError);
    if (formAlert) formAlert.hidden = true;
  }

  function showFormAlert(message) {
    if (!formAlert) return;
    formAlert.hidden = false;
    const text = formAlert.querySelector('p');
    if (text) text.textContent = message;
  }

  function validateForm() {
    clearAllErrors();
    const depositor = depositorInput ? depositorInput.value.trim() : '';
    const account = accountInput ? accountInput.value.trim() : '';
    const amount = getAmount();
    const errors = [];

    if (depositor.length < 2) {
      setFieldError('depositor', COPY.depositorError);
      errors.push({ input: depositorInput });
    }
    if (account.length < 2) {
      setFieldError('account', COPY.accountError);
      errors.push({ input: accountInput });
    }
    if (!amount || amount < minAmount || amount > maxAmount) {
      setFieldError('amount', COPY.amountError(minAmount, maxAmount));
      errors.push({ input: amountInput });
    }
    if (!consentInput || !consentInput.checked) {
      setFieldError('consent', COPY.consentError);
      errors.push({ input: consentInput });
    }

    if (errors.length) {
      showFormAlert(COPY.alertCount(errors.length));
      const first = errors[0].input;
      if (first) {
        first.focus();
        if (first.closest('.consent-row')) {
          first.closest('.consent-row').scrollIntoView({
            block: 'center',
            behavior: reducedMotion ? 'auto' : 'smooth'
          });
        }
      }
      return null;
    }

    return {
      depositor,
      account,
      amount,
      notes: notesInput ? notesInput.value.trim() : ''
    };
  }

  function makeCertificateId() {
    const now = new Date();
    const serial = String(Math.floor(1000 + Math.random() * 9000));
    return `EFB-DP-${String(now.getFullYear()).slice(-2)}${pad(now.getMonth() + 1)}-${serial}`;
  }

  function buildReceipt(data) {
    return {
      certificateId: makeCertificateId(),
      weeklyInterest: data.amount * (weeklyRate / 100),
      valueDate: new Date(),
      submittedAt: new Date()
    };
  }

  function setSubmitStatus(message, tone = 'pending') {
    if (!submitStatus) return;
    submitStatus.hidden = !message;
    submitStatus.classList.remove('is-pending', 'is-success', 'is-error');
    if (message) submitStatus.classList.add(`is-${tone}`);
    submitStatus.textContent = message;
  }

  function setSubmitting(submitting) {
    if (submitButton) {
      submitButton.disabled = submitting;
      submitButton.classList.toggle('is-sending', submitting);
      submitButton.setAttribute('aria-busy', String(submitting));
    }
    if (submitButtonTitle) submitButtonTitle.textContent = submitting ? COPY.buttonSending : COPY.button;
    if (submitButtonSubtitle) submitButtonSubtitle.textContent = submitting ? COPY.buttonSubSending : COPY.buttonSub;
    if (form) form.setAttribute('aria-busy', String(submitting));
  }

  const certificateNumberFormat = new Intl.NumberFormat('en-US', {
    minimumFractionDigits: 0,
    maximumFractionDigits: 0
  });
  const certificateMoneyFormat = new Intl.NumberFormat('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2
  });

  function certificateMoney(value, digits = 2) {
    const formatter = digits === 0 ? certificateNumberFormat : certificateMoneyFormat;
    return formatter.format(Number(value) || 0);
  }

  function certificateDate(value) {
    const raw = String(value || '');
    const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(raw);
    return match ? `${match[1]}.${match[2]}.${match[3]}` : '—';
  }

  function setCertificateBookState(message, isError = false) {
    if (!certificateBookState) return;
    certificateBookState.hidden = !message;
    certificateBookState.textContent = message || '';
    certificateBookState.classList.toggle('is-error', Boolean(isError));
  }

  function certificateCell(tag, className, text) {
    const cell = document.createElement(tag);
    if (className) cell.className = className;
    if (text !== undefined) cell.textContent = text;
    return cell;
  }

  function renderCertificateBook(rows) {
    if (!certificateBookBody) return;
    certificateBookBody.replaceChildren();
    const totalPrincipal = rows.reduce((sum, row) => sum + (Number(row.principal) || 0), 0);
    const totalInterest = rows.reduce((sum, row) => sum + (Number(row.accrued_interest) || 0), 0);
    setText('certificate-count', String(rows.length));
    setText('certificate-principal', `${certificateMoney(totalPrincipal, 0)} DC`);
    setText('certificate-interest', `${certificateMoney(totalInterest, 2)} DC`);

    if (!rows.length) {
      setCertificateBookState(EN ? 'No issued certificates yet.' : '暂无已开立的存单。');
      return;
    }

    rows.forEach((row) => {
      const tr = document.createElement('tr');

      const idCell = document.createElement('td');
      const id = document.createElement('div');
      id.className = 'certificate-book__id';
      const idText = document.createElement('b');
      idText.textContent = String(row.certificate_id || '—');
      const idState = document.createElement('span');
      idState.textContent = EN ? 'ISSUED' : '已开立';
      id.append(idText, idState);
      idCell.appendChild(id);
      tr.appendChild(idCell);

      tr.appendChild(certificateCell('td', 'certificate-book__depositor', String(row.depositor_masked || '—')));

      const principal = certificateCell('td', 'certificate-book__num');
      principal.append(document.createTextNode(certificateMoney(row.principal, 0)));
      const principalUnit = document.createElement('small');
      principalUnit.textContent = ' DC';
      principal.appendChild(principalUnit);
      tr.appendChild(principal);

      tr.appendChild(certificateCell('td', 'certificate-book__rate', `${formatRate(row.weekly_rate)}%`));
      tr.appendChild(certificateCell('td', 'certificate-book__interest', `${certificateMoney(row.weekly_interest, 2)} DC`));

      const accrued = certificateCell('td', 'certificate-book__accrued');
      accrued.appendChild(document.createTextNode(`${certificateMoney(row.accrued_interest, 2)} DC`));
      const accruedNote = document.createElement('small');
      accruedNote.textContent = `${Number(row.days_elapsed) || 0} ${EN ? 'DAYS' : '天'}`;
      accrued.appendChild(accruedNote);
      tr.appendChild(accrued);

      tr.appendChild(certificateCell('td', 'certificate-book__total', `${certificateMoney(row.total_value, 2)} DC`));
      tr.appendChild(certificateCell('td', 'certificate-book__date', certificateDate(row.value_date)));
      certificateBookBody.appendChild(tr);
    });
    setCertificateBookState('');
  }

  async function loadCertificateBook() {
    if (!certificateBookBody) return;
    if (!SUPABASE || !SUPABASE.url || !SUPABASE.key) {
      setCertificateBookState(EN ? 'The certificate database is not configured.' : '存单数据库尚未配置。', true);
      return;
    }
    const table = SUPABASE.certificateBookTable || 'deposit_certificate_book';
    const controller = new AbortController();
    const timeout = window.setTimeout(() => controller.abort(), SUPABASE_TIMEOUT);
    if (certificateBookRefresh) {
      certificateBookRefresh.disabled = true;
      certificateBookRefresh.setAttribute('aria-busy', 'true');
    }
    setCertificateBookState(EN ? 'Reading certificate index…' : '正在读取存单索引…');
    try {
      const response = await fetch(`${SUPABASE.url}/rest/v1/${table}?select=certificate_id,depositor_masked,principal,weekly_rate,weekly_interest,value_date,days_elapsed,accrued_interest,total_value&order=value_date.desc,certificate_id.desc`, {
        headers: { apikey: SUPABASE.key, Accept: 'application/json' },
        signal: controller.signal
      });
      if (!response.ok) {
        if (response.status === 404) throw new Error(EN ? 'Certificate book is not enabled yet. Run supabase-deposit-book.sql.' : '存单簿尚未启用，请执行 supabase-deposit-book.sql。');
        if (response.status === 401 || response.status === 403) throw new Error(EN ? 'Certificate book access is not permitted.' : '存单簿读取权限未开放。');
        throw new Error(`HTTP ${response.status}`);
      }
      const rows = await response.json();
      renderCertificateBook(Array.isArray(rows) ? rows : []);
    } catch (error) {
      if (error.name === 'AbortError') {
        setCertificateBookState(EN ? 'Certificate index request timed out. Try again.' : '存单索引读取超时，请重试。', true);
      } else {
        setCertificateBookState(error.message || (EN ? 'Unable to read the certificate index.' : '无法读取存单索引。'), true);
      }
    } finally {
      window.clearTimeout(timeout);
      if (certificateBookRefresh) {
        certificateBookRefresh.disabled = false;
        certificateBookRefresh.setAttribute('aria-busy', 'false');
      }
    }
  }

  async function saveDeposit(data, receipt) {
    if (!SUPABASE || !SUPABASE.url || !SUPABASE.key || !SUPABASE.depositsTable) {
      throw new Error(COPY.dbUnavailable);
    }

    if (!window.EFB_AUTH || typeof window.EFB_AUTH.getRequiredIdentity !== 'function') {
      throw new Error(EN ? 'Discord login is unavailable. Refresh the page and try again.' : 'Discord 登录不可用，请刷新页面后重试。');
    }
    const identity = await window.EFB_AUTH.getRequiredIdentity();
    const controller = new AbortController();
    const timeout = window.setTimeout(() => controller.abort(), SUPABASE_TIMEOUT);
    const payload = {
      certificate_id: receipt.certificateId,
      user_id: identity.userId,
      auth_provider: identity.authProvider,
      discord_id: identity.discordId,
      discord_username: identity.discordUsername,
      discord_avatar_url: identity.discordAvatarUrl,
      fluxer_id: identity.fluxerId,
      fluxer_username: identity.fluxerUsername,
      depositor: data.depositor,
      settlement_account: data.account,
      principal: data.amount,
      weekly_rate: weeklyRate,
      weekly_interest: receipt.weeklyInterest,
      value_date: formatISODate(receipt.valueDate),
      instructions: data.notes || null,
      source_page: window.location.href.split('#')[0]
    };

    try {
      const response = await fetch(`${SUPABASE.url}/rest/v1/${SUPABASE.depositsTable}`, {
        method: 'POST',
        headers: {
          apikey: SUPABASE.key,
          Authorization: `Bearer ${identity.accessToken}`,
          'Content-Type': 'application/json',
          Accept: 'application/json',
          Prefer: 'return=minimal'
        },
        body: JSON.stringify(payload),
        signal: controller.signal
      });

      if (!response.ok) {
        let result = null;
        try {
          result = await response.json();
        } catch (error) {
          // Use the HTTP status below.
        }
        const message = result && (result.message || result.hint || result.details)
          ? (result.message || result.hint || result.details)
          : `HTTP ${response.status}`;
        throw new Error(message);
      }
      return true;
    } catch (error) {
      if (error.name === 'AbortError') {
        throw new Error(EN ? 'The deposit database timed out. Please try again.' : '存单数据库响应超时，请稍后重试。');
      }
      if (error instanceof TypeError) {
        throw new Error(EN ? 'Could not reach the deposit database. Check your connection and try again.' : '无法连接存单数据库，请检查网络后重试。');
      }
      throw error;
    } finally {
      window.clearTimeout(timeout);
    }
  }

  function showReceipt(data, receipt) {
    setText('deposit-receipt-id', receipt.certificateId);
    setText('deposit-receipt-depositor', data.depositor);
    setText('deposit-receipt-account', data.account);
    setText('deposit-receipt-amount', `${formatNumber(data.amount)} DC`);
    setText('deposit-receipt-rate', `${formatRate(weeklyRate)}% / ${EN ? 'week' : '周'}`);
    setText('deposit-receipt-yield', `${formatNumber(receipt.weeklyInterest)} DC`);
    setText('deposit-receipt-value-date', formatDate(receipt.valueDate));
    setText('deposit-success-lede', COPY.receiptLede(2));
    if (successDialog) successDialog.showModal();
  }

  function resetForm() {
    if (!form) return;
    form.reset();
    if (amountInput) amountInput.value = formatNumber(clamp(DEFAULT_AMOUNT, minAmount, maxAmount));
    renderQuickAmounts();
    clearAllErrors();
    setSubmitStatus('');
    updateEstimate();
  }

  function wireForm() {
    if (!form) return;

    if (amountInput) {
      amountInput.addEventListener('input', () => {
        formatAmountField(true);
        clearFieldError('amount');
        updateEstimate();
      });
      amountInput.addEventListener('blur', () => {
        formatAmountField(false);
        const amount = getAmount();
        if (amount > 0 && (amount < minAmount || amount > maxAmount)) {
          setFieldError('amount', COPY.amountError(minAmount, maxAmount));
        }
      });
    }

    if (depositorInput) depositorInput.addEventListener('input', () => clearFieldError('depositor'));
    if (accountInput) accountInput.addEventListener('input', () => clearFieldError('account'));
    if (consentInput) {
      consentInput.addEventListener('change', () => {
        clearFieldError('consent');
        if (consentRow) consentRow.classList.remove('has-error');
      });
    }

    const quickAmounts = $('#deposit-quick-amounts');
    if (quickAmounts) {
      quickAmounts.addEventListener('click', (event) => {
        const chip = event.target.closest('.quick-chip');
        if (!chip || !amountInput) return;
        amountInput.value = formatNumber(Number(chip.dataset.amount));
        clearFieldError('amount');
        updateEstimate();
        amountInput.focus();
        amountInput.setSelectionRange(amountInput.value.length, amountInput.value.length);
      });
    }

    form.addEventListener('submit', async (event) => {
      event.preventDefault();
      if (sending) return;
      const data = validateForm();
      if (!data) return;
      if (botcheckInput && botcheckInput.checked) return;

      const receipt = buildReceipt(data);
      sending = true;
      setSubmitting(true);
      setSubmitStatus(COPY.saving, 'pending');

      try {
        await saveDeposit(data, receipt);
        setSubmitStatus(COPY.sent, 'success');
        showReceipt(data, receipt);
        loadCertificateBook();
      } catch (error) {
        const message = error.message || (EN ? 'Unable to submit the deposit instruction.' : '无法提交存单申请。');
        if (window.EFB_RESTRICTED && window.EFB_RESTRICTED.matches(message)) {
          setSubmitStatus('', 'pending');
          window.EFB_RESTRICTED.show();
          return;
        }
        setSubmitStatus(COPY.failed(message), 'error');
        showFormAlert(COPY.notSentAlert);
        submitStatus?.scrollIntoView({ block: 'center', behavior: reducedMotion ? 'auto' : 'smooth' });
      } finally {
        sending = false;
        setSubmitting(false);
      }
    });

    if (submitAnother) {
      submitAnother.addEventListener('click', () => {
        if (successDialog) successDialog.close();
        resetForm();
        window.setTimeout(() => $('#open')?.scrollIntoView({ block: 'start', behavior: reducedMotion ? 'auto' : 'smooth' }), 80);
      });
    }
  }

  function wireDialogs() {
    $$('[data-close]').forEach((button) => {
      button.addEventListener('click', () => {
        const dialog = button.closest('dialog');
        if (dialog) dialog.close();
      });
    });
    $$('dialog').forEach((dialog) => {
      dialog.addEventListener('click', (event) => {
        if (event.target === dialog) dialog.close();
      });
    });
  }

  function init() {
    updateClock();
    window.setInterval(updateClock, 1000);
    if (amountInput) amountInput.value = formatNumber(DEFAULT_AMOUNT);
    renderQuickAmounts();
    updateEstimate();
    wireForm();
    wireDialogs();
    loadRemoteSettings();
    loadCertificateBook();
    if (certificateBookRefresh) {
      certificateBookRefresh.addEventListener('click', loadCertificateBook);
    }
  }

  init();
})();
