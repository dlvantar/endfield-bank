(() => {
  'use strict';

  const $ = (selector, root = document) => root.querySelector(selector);
  const $$ = (selector, root = document) => Array.from(root.querySelectorAll(selector));
  const EN = String(document.documentElement.lang || '').toLowerCase().startsWith('en');
  const numberFormat = new Intl.NumberFormat('en-US');
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const pad = (value) => String(value).padStart(2, '0');
  const formatNumber = (value) => numberFormat.format(Math.round(Number(value) || 0));
  const rateText = (value) => (Number.isFinite(Number(value)) ? Number(value) : 0).toFixed(2);
  const clamp = (value, min, max) => Math.min(Math.max(value, min), max);
  const escapeHTML = (value) => String(value ?? '').replace(/[&<>"']/g, (character) => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;'
  }[character]));

  const WEB3FORMS_ENDPOINT = 'https://api.web3forms.com/submit';
  const WEB3FORMS_ACCESS_KEY = 'a05fb9e5-054b-4fe2-a19d-33fd2a3016ef';
  const WEB3FORMS_TIMEOUT = 20000;

  const MIN_AMOUNT = 100000;
  const MAX_AMOUNT = 10000000;
  const DEFAULT_AMOUNT = 1000000;
  const DEFAULT_TERM = 12;
  const TERMS = [
    { weeks: 4, rate: 0.18 },
    { weeks: 8, rate: 0.24 },
    { weeks: 12, rate: 0.32 },
    { weeks: 26, rate: 0.45 }
  ];

  const COPY = EN ? {
    rateTerm: (weeks) => `${pad(weeks)} WEEKS`,
    rateUnit: ' / WK',
    maturityMeta: (weeks, rate) => `TOTAL RETURN ~${rateText(rate * weeks)}%`,
    weekLabel: 'WK',
    termHero: (weeks) => `${weeks}-WEEK TERM`,
    rateCardAria: (weeks) => `Select a ${weeks}-week deposit term`,
    quickAria: (amount) => `Fill ${formatNumber(amount)} DC`,
    depositorError: 'Enter a depositor name of at least 2 characters.',
    accountError: 'Enter a valid settlement account or company code.',
    emailError: 'Enter a valid contact email address.',
    amountError: `Enter an amount between ${formatNumber(MIN_AMOUNT)} and ${formatNumber(MAX_AMOUNT)} DC.`,
    consentError: 'Please accept the deposit terms before submitting.',
    alertCount: (count) => `Please review ${count} highlighted ${count === 1 ? 'field' : 'fields'} and submit again.`,
    sending: 'Sending the deposit instruction through Web3Forms…',
    sent: 'Deposit instruction sent to the bank review inbox.',
    failed: (message) => `Send failed: ${message}`,
    notSentAlert: 'The deposit instruction was not sent. Check your connection and try again.',
    button: 'Submit Deposit',
    buttonSending: 'Sending deposit…',
    buttonSub: 'SUBMIT DEPOSIT',
    buttonSubSending: 'SENDING VIA SECURE MAIL',
    receiptLede: (days) => `Your deposit instruction has been delivered to the bank review inbox. Certificate issuance follows review within ${days} business days.`,
    subject: (id, depositor, amount) => `[EFB EN] Term Deposit ${id} · ${depositor} · ${formatNumber(amount)} DC`,
    fromName: 'Endfield Settlement Bank · Term Deposit',
    consentValue: 'Accepted',
    emailFields: {
      certificate: 'Certificate_ID',
      depositor: 'Depositor',
      account: 'Settlement_Account',
      contact: 'Contact_Email',
      principal: 'Principal_DC',
      term: 'Term_Weeks',
      rate: 'Weekly_Rate',
      yield: 'Estimated_Yield_DC',
      maturityValue: 'Maturity_Value_DC',
      valueDate: 'Value_Date',
      maturityDate: 'Maturity_Date',
      instructions: 'Instructions',
      submittedAt: 'Submitted_At',
      source: 'Source_Page',
      consent: 'Terms'
    }
  } : {
    rateTerm: (weeks) => `${weeks} 周`,
    rateUnit: ' / 周',
    maturityMeta: (weeks, rate) => `到期收益约 ${rateText(rate * weeks)}%`,
    weekLabel: '周',
    termHero: (weeks) => `${weeks} 周存期`,
    rateCardAria: (weeks) => `选择 ${weeks} 周存期`,
    quickAria: (amount) => `填入 ${formatNumber(amount)} 调度券`,
    depositorError: '请输入至少 2 个字符的存款人名称。',
    accountError: '请输入有效的结算账户或公司代码。',
    emailError: '请输入有效的联系邮箱。',
    amountError: `存入金额需在 ${formatNumber(MIN_AMOUNT)}–${formatNumber(MAX_AMOUNT)} DC 之间。`,
    consentError: '提交前请确认存单条款。',
    alertCount: (count) => `请检查 ${count} 项标记的资料后重新提交。`,
    sending: '正在通过 Web3Forms 提交存单…',
    sent: '存单申请已发送至银行审核邮箱。',
    failed: (message) => `发送失败：${message}`,
    notSentAlert: '存单申请未能发送，请检查网络后重试。',
    button: '提交存单',
    buttonSending: '正在发送存单…',
    buttonSub: 'SUBMIT DEPOSIT',
    buttonSubSending: 'SENDING VIA SECURE MAIL',
    receiptLede: (days) => `存单申请已送达银行审核邮箱，核验后将在 ${days} 个工作日内完成存单开立。`,
    subject: (id, depositor, amount) => `[EFB] 存单申请 ${id} · ${depositor} · ${formatNumber(amount)} DC`,
    fromName: '终末地联合结算银行 · 定期存单',
    consentValue: '已确认',
    emailFields: {
      certificate: '存单编号',
      depositor: '存款人',
      account: '结算账户',
      contact: '联系邮箱',
      principal: '存入金额',
      term: '存期',
      rate: '周利率',
      yield: '预计到期收益',
      maturityValue: '到期本息合计',
      valueDate: '起息日',
      maturityDate: '到期日',
      instructions: '备注',
      submittedAt: '提交时间',
      source: '来源页面',
      consent: '协议确认'
    }
  };

  const liveDate = $('#live-date');
  const liveTime = $('#live-time');
  const syncTime = $('#deposit-sync');
  const rateGrid = $('#deposit-rate-grid');
  const termOptions = $('#deposit-term-options');
  const heroRate = $('#deposit-hero-rate');
  const heroTerm = $('#deposit-hero-term');
  const form = $('#deposit-form');
  const depositorInput = $('#depositor');
  const accountInput = $('#deposit-account');
  const emailInput = $('#contact-email');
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

  const errorMap = {
    depositor: { input: depositorInput, error: $('#depositor-error') },
    account: { input: accountInput, error: $('#account-error') },
    email: { input: emailInput, error: $('#email-error') },
    amount: { input: amountInput, error: $('#amount-error') },
    consent: { input: consentInput, error: $('#consent-error') }
  };

  let currentTerm = DEFAULT_TERM;
  let sending = false;

  function updateClock() {
    const now = new Date();
    const date = `${now.getFullYear()}.${pad(now.getMonth() + 1)}.${pad(now.getDate())}`;
    const time = `${pad(now.getHours())}:${pad(now.getMinutes())}:${pad(now.getSeconds())}`;
    if (liveDate) liveDate.textContent = date;
    if (liveTime) liveTime.textContent = time;
    if (syncTime) syncTime.textContent = time;
  }

  function productFor(weeks) {
    return TERMS.find((product) => Number(product.weeks) === Number(weeks)) || TERMS.find((product) => Number(product.weeks) === DEFAULT_TERM) || TERMS[0];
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
    const digits = previous.replace(/\D/g, '').replace(/^0+(?=\d)/, '').slice(0, 9);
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

  function addDays(date, days) {
    const next = new Date(date.getTime());
    next.setDate(next.getDate() + days);
    return next;
  }

  function formatDate(date) {
    return `${date.getFullYear()}.${pad(date.getMonth() + 1)}.${pad(date.getDate())}`;
  }

  function formatMailTime(date) {
    return `${formatDate(date)} ${pad(date.getHours())}:${pad(date.getMinutes())}`;
  }

  function renderRateCards() {
    if (!rateGrid) return;
    rateGrid.innerHTML = TERMS.map((product) => {
      const active = Number(product.weeks) === Number(currentTerm);
      return `
        <button type="button" class="deposit-rate-card${active ? ' is-active' : ''}" data-weeks="${product.weeks}" aria-label="${escapeHTML(COPY.rateCardAria(product.weeks))}" aria-pressed="${active}">
          <span class="deposit-rate-term">${COPY.rateTerm(product.weeks)}</span>
          <span class="deposit-rate-value">${rateText(product.rate)}%<em>${COPY.rateUnit}</em></span>
          <span class="deposit-rate-maturity">${COPY.maturityMeta(product.weeks, product.rate)}</span>
        </button>
      `;
    }).join('');
  }

  function renderTermButtons() {
    if (!termOptions) return;
    termOptions.innerHTML = TERMS.map((product) => {
      const active = Number(product.weeks) === Number(currentTerm);
      return `<button type="button" class="term-option${active ? ' is-active' : ''}" data-weeks="${product.weeks}" aria-pressed="${active}"><b>${product.weeks}</b><span>${COPY.weekLabel}</span><em>W</em></button>`;
    }).join('');
  }

  function renderQuickAmounts() {
    const container = $('#deposit-quick-amounts');
    if (!container) return;
    const values = [100000, 500000, 1000000, 10000000].filter((value) => value >= MIN_AMOUNT && value <= MAX_AMOUNT);
    container.innerHTML = values.map((value) => `
      <button type="button" class="quick-chip${value === DEFAULT_AMOUNT ? ' is-active' : ''}" data-amount="${value}" aria-label="${escapeHTML(COPY.quickAria(value))}" aria-pressed="${value === DEFAULT_AMOUNT}">${formatNumber(value)}</button>
    `).join('');
  }

  function setSelection(weeks, options = {}) {
    const { focusButton = false } = options;
    currentTerm = productFor(weeks).weeks;
    const hiddenTerm = $('#deposit-term');
    if (hiddenTerm) hiddenTerm.value = String(currentTerm);

    $$('[data-weeks]').forEach((button) => {
      const active = Number(button.dataset.weeks) === Number(currentTerm);
      button.classList.toggle('is-active', active);
      button.setAttribute('aria-pressed', String(active));
      if (active && focusButton) button.focus();
    });

    renderRateCards();
    renderTermButtons();
    updateEstimate();
  }

  function updateEstimate() {
    const product = productFor(currentTerm);
    const amount = getAmount();
    const safeAmount = Math.max(0, amount);
    const interest = safeAmount * (product.rate / 100) * product.weeks;
    const maturity = safeAmount + interest;
    const valueDate = new Date();
    const maturityDate = addDays(valueDate, product.weeks * 7);
    const hasAmount = safeAmount > 0;

    const maturityValue = $('#deposit-maturity-value');
    const principal = $('#deposit-principal');
    const yieldValue = $('#deposit-yield');
    const maturityDateElement = $('#deposit-maturity-date');
    const termLabel = $('#deposit-term-label');
    const rateDetail = $('#deposit-rate-detail');
    const yieldDetail = $('#deposit-yield-detail');
    const principalDetail = $('#deposit-principal-detail');
    const termRateEn = $('#term-rate-en');

    if (!hasAmount) {
      if (maturityValue) maturityValue.textContent = '—';
      if (principal) principal.textContent = '—';
      if (yieldValue) yieldValue.textContent = '—';
    } else {
      if (maturityValue) maturityValue.textContent = formatNumber(maturity);
      if (principal) principal.textContent = formatNumber(safeAmount);
      if (yieldValue) yieldValue.textContent = formatNumber(interest);
    }
    if (maturityDateElement) maturityDateElement.textContent = formatDate(maturityDate);
    if (termLabel) termLabel.textContent = EN ? `${product.weeks} weeks` : `${product.weeks} 周`;
    if (rateDetail) rateDetail.textContent = `${rateText(product.rate)}% / ${EN ? 'week' : '周'}`;
    if (yieldDetail) yieldDetail.textContent = hasAmount ? `${formatNumber(interest)} DC` : '—';
    if (principalDetail) principalDetail.textContent = hasAmount ? `${formatNumber(safeAmount)} DC` : '—';
    if (termRateEn) termRateEn.textContent = `TERM / WEEKLY ${rateText(product.rate)}%`;

    if (heroRate) heroRate.textContent = `${rateText(product.rate)}%`;
    if (heroTerm) heroTerm.textContent = COPY.termHero(product.weeks);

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
    const contact = emailInput ? emailInput.value.trim() : '';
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
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(contact)) {
      setFieldError('email', COPY.emailError);
      errors.push({ input: emailInput });
    }
    if (!amount || amount < MIN_AMOUNT || amount > MAX_AMOUNT) {
      setFieldError('amount', COPY.amountError);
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
        if (first.closest('.consent-row')) first.closest('.consent-row').scrollIntoView({ block: 'center', behavior: reducedMotion ? 'auto' : 'smooth' });
      }
      return null;
    }

    return {
      depositor,
      account,
      contact,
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
    const product = productFor(currentTerm);
    const interest = data.amount * (product.rate / 100) * product.weeks;
    return {
      certificateId: makeCertificateId(),
      term: product.weeks,
      rate: product.rate,
      interest,
      maturityValue: data.amount + interest,
      valueDate: new Date(),
      maturityDate: addDays(new Date(), product.weeks * 7),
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

  async function sendDepositEmail(data, receipt) {
    const controller = new AbortController();
    const timeout = window.setTimeout(() => controller.abort(), WEB3FORMS_TIMEOUT);
    const labels = COPY.emailFields;
    const payload = {
      access_key: WEB3FORMS_ACCESS_KEY,
      subject: COPY.subject(receipt.certificateId, data.depositor, data.amount),
      from_name: COPY.fromName,
      email: data.contact,
      botcheck: false,
      [labels.certificate]: receipt.certificateId,
      [labels.depositor]: data.depositor,
      [labels.account]: data.account,
      [labels.contact]: data.contact,
      [labels.principal]: `${formatNumber(data.amount)} DC`,
      [labels.term]: `${receipt.term} ${EN ? 'weeks' : '周'}`,
      [labels.rate]: `${rateText(receipt.rate)}% / ${EN ? 'week' : '周'}`,
      [labels.yield]: `${formatNumber(receipt.interest)} DC`,
      [labels.maturityValue]: `${formatNumber(receipt.maturityValue)} DC`,
      [labels.valueDate]: formatDate(receipt.valueDate),
      [labels.maturityDate]: formatDate(receipt.maturityDate),
      [labels.instructions]: data.notes || (EN ? 'None' : '无'),
      [labels.submittedAt]: formatMailTime(receipt.submittedAt),
      [labels.source]: window.location.href.split('#')[0],
      [labels.consent]: COPY.consentValue
    };

    try {
      const response = await fetch(WEB3FORMS_ENDPOINT, {
        method: 'POST',
        mode: 'cors',
        cache: 'no-store',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json'
        },
        body: JSON.stringify(payload),
        signal: controller.signal
      });

      let result = null;
      try {
        result = await response.json();
      } catch (error) {
        // Status-specific errors below.
      }

      if (response.status === 429) throw new Error(EN ? 'Too many submissions. Please try again later.' : '提交过于频繁，请稍后再试。');
      if (!response.ok || !result || result.success !== true) {
        const message = result && (result.message || result.error) ? (result.message || result.error) : `HTTP ${response.status}`;
        throw new Error(message);
      }
      return result;
    } catch (error) {
      if (error.name === 'AbortError') throw new Error(EN ? 'The email service timed out. Please try again.' : '邮件服务响应超时，请稍后重试。');
      if (error instanceof TypeError) throw new Error(EN ? 'Could not reach the email service. Check your connection and try again.' : '无法连接邮件服务，请检查网络后重试。');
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
    setText('deposit-receipt-term', EN ? `${receipt.term} weeks` : `${receipt.term} 周`);
    setText('deposit-receipt-rate', `${rateText(receipt.rate)}% / ${EN ? 'week' : '周'}`);
    setText('deposit-receipt-yield', `${formatNumber(receipt.interest)} DC`);
    setText('deposit-receipt-total', `${formatNumber(receipt.maturityValue)} DC`);
    setText('deposit-receipt-maturity', formatDate(receipt.maturityDate));
    setText('deposit-receipt-email', data.contact);
    setText('deposit-success-lede', COPY.receiptLede(2));
    if (successDialog) successDialog.showModal();
  }

  function resetForm() {
    if (!form) return;
    form.reset();
    currentTerm = DEFAULT_TERM;
    if (amountInput) amountInput.value = formatNumber(DEFAULT_AMOUNT);
    renderQuickAmounts();
    renderRateCards();
    renderTermButtons();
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
        if (amount > 0 && (amount < MIN_AMOUNT || amount > MAX_AMOUNT)) setFieldError('amount', COPY.amountError);
      });
    }

    if (depositorInput) depositorInput.addEventListener('input', () => clearFieldError('depositor'));
    if (accountInput) accountInput.addEventListener('input', () => clearFieldError('account'));
    if (emailInput) emailInput.addEventListener('input', () => clearFieldError('email'));
    if (notesInput) notesInput.addEventListener('input', () => {});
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

    if (termOptions) {
      termOptions.addEventListener('click', (event) => {
        const button = event.target.closest('.term-option');
        if (!button) return;
        setSelection(Number(button.dataset.weeks));
      });
    }

    if (rateGrid) {
      rateGrid.addEventListener('click', (event) => {
        const card = event.target.closest('.deposit-rate-card');
        if (!card) return;
        setSelection(Number(card.dataset.weeks));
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
      setSubmitStatus(COPY.sending, 'pending');
      setSubmitting(true);

      try {
        await sendDepositEmail(data, receipt);
        setSubmitStatus(COPY.sent, 'success');
        showReceipt(data, receipt);
      } catch (error) {
        const message = error.message || (EN ? 'Unable to send the deposit instruction.' : '无法发送存单申请。');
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
    renderRateCards();
    renderTermButtons();
    updateEstimate();
    wireForm();
    wireDialogs();
  }

  init();
})();
