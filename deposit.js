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

  const WEB3FORMS_ENDPOINT = 'https://api.web3forms.com/submit';
  const WEB3FORMS_ACCESS_KEY = 'a05fb9e5-054b-4fe2-a19d-33fd2a3016ef';
  const WEB3FORMS_TIMEOUT = 20000;

  const MIN_AMOUNT = 100000;
  const MAX_AMOUNT = 10000000;
  const DEFAULT_AMOUNT = 1000000;
  const WEEKLY_RATE = 2.00;

  const COPY = EN ? {
    weeklyUnit: '% / WK',
    quickAria: (amount) => `Fill ${formatNumber(amount)} DC`,
    depositorError: 'Enter a depositor name of at least 2 characters.',
    accountError: 'Enter a valid settlement account or company code.',
    emailError: 'Enter a valid contact email address.',
    amountError: `Enter an amount between ${formatNumber(MIN_AMOUNT)} and ${formatNumber(MAX_AMOUNT)} DC.`,
    consentError: 'Please accept the deposit terms before submitting.',
    alertCount: (count) => `Please review ${count} highlighted ${count === 1 ? 'field' : 'fields'} and submit again.`,
    sending: 'Sending the deposit instruction through Web3Forms…',
    sent: 'Demand deposit instruction sent to the bank review inbox.',
    failed: (message) => `Send failed: ${message}`,
    notSentAlert: 'The deposit instruction was not sent. Check your connection and try again.',
    button: 'Submit Deposit',
    buttonSending: 'Sending deposit…',
    buttonSub: 'SUBMIT DEPOSIT',
    buttonSubSending: 'SENDING VIA SECURE MAIL',
    receiptLede: (days) => `Your demand deposit instruction has been delivered to the bank review inbox. Certificate issuance follows review within ${days} business days; weekly interest accrues from the value date.`,
    subject: (id, depositor, amount) => `[EFB EN] Demand Deposit ${id} · ${depositor} · ${formatNumber(amount)} DC`,
    fromName: 'Endfield Settlement Bank · Demand Deposit',
    consentValue: 'Accepted',
    emailFields: {
      certificate: 'Certificate_ID',
      depositor: 'Depositor',
      account: 'Settlement_Account',
      contact: 'Contact_Email',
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
    weeklyUnit: '% / 周',
    quickAria: (amount) => `填入 ${formatNumber(amount)} 调度券`,
    depositorError: '请输入至少 2 个字符的存款人名称。',
    accountError: '请输入有效的结算账户或公司代码。',
    emailError: '请输入有效的联系邮箱。',
    amountError: `存入金额需在 ${formatNumber(MIN_AMOUNT)}–${formatNumber(MAX_AMOUNT)} DC 之间。`,
    consentError: '提交前请确认活期存单条款。',
    alertCount: (count) => `请检查 ${count} 项标记的资料后重新提交。`,
    sending: '正在通过 Web3Forms 提交活期存单…',
    sent: '活期存单申请已发送至银行审核邮箱。',
    failed: (message) => `发送失败：${message}`,
    notSentAlert: '活期存单申请未能发送，请检查网络后重试。',
    button: '提交存单',
    buttonSending: '正在发送存单…',
    buttonSub: 'SUBMIT DEPOSIT',
    buttonSubSending: 'SENDING VIA SECURE MAIL',
    receiptLede: (days) => `活期存单申请已送达银行审核邮箱。核验后将在 ${days} 个工作日内完成存单开立，周利息自起息日起计算。`,
    subject: (id, depositor, amount) => `[EFB] 活期存单申请 ${id} · ${depositor} · ${formatNumber(amount)} DC`,
    fromName: '终末地联合结算银行 · 活期存单',
    consentValue: '已确认',
    emailFields: {
      certificate: '存单编号',
      depositor: '存款人',
      account: '结算账户',
      contact: '联系邮箱',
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

  let sending = false;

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

  function formatDate(date) {
    return `${date.getFullYear()}.${pad(date.getMonth() + 1)}.${pad(date.getDate())}`;
  }

  function formatMailTime(date) {
    return `${formatDate(date)} ${pad(date.getHours())}:${pad(date.getMinutes())}`;
  }

  function renderQuickAmounts() {
    const container = $('#deposit-quick-amounts');
    if (!container) return;
    const values = [100000, 500000, 1000000, 10000000].filter((value) => value >= MIN_AMOUNT && value <= MAX_AMOUNT);
    container.innerHTML = values.map((value) => `
      <button type="button" class="quick-chip${value === DEFAULT_AMOUNT ? ' is-active' : ''}" data-amount="${value}" aria-label="${COPY.quickAria(value)}" aria-pressed="${value === DEFAULT_AMOUNT}">${formatNumber(value)}</button>
    `).join('');
  }

  function updateEstimate() {
    const amount = getAmount();
    const safeAmount = Math.max(0, amount);
    const weeklyInterest = safeAmount * (WEEKLY_RATE / 100);
    const hasAmount = safeAmount > 0;

    setText('deposit-weekly-interest', hasAmount ? formatNumber(weeklyInterest) : '—');
    setText('deposit-principal', hasAmount ? formatNumber(safeAmount) : '—');
    setText('deposit-rate-inline', `${formatRate(WEEKLY_RATE)}%`);
    setText('deposit-principal-detail', hasAmount ? `${formatNumber(safeAmount)} DC` : '—');
    setText('deposit-rate-detail', `${formatRate(WEEKLY_RATE)}% / ${EN ? 'week' : '周'}`);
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
    return {
      certificateId: makeCertificateId(),
      weeklyInterest: data.amount * (WEEKLY_RATE / 100),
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
      [labels.product]: EN ? 'Joint Clearing Demand Deposit' : '联合清算活期存单',
      [labels.rate]: `${formatRate(WEEKLY_RATE)}% / ${EN ? 'week' : '周'}`,
      [labels.weeklyInterest]: `${formatNumber(receipt.weeklyInterest)} DC`,
      [labels.valueDate]: formatDate(receipt.valueDate),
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
    setText('deposit-receipt-rate', `${formatRate(WEEKLY_RATE)}% / ${EN ? 'week' : '周'}`);
    setText('deposit-receipt-yield', `${formatNumber(receipt.weeklyInterest)} DC`);
    setText('deposit-receipt-value-date', formatDate(receipt.valueDate));
    setText('deposit-receipt-email', data.contact);
    setText('deposit-success-lede', COPY.receiptLede(2));
    if (successDialog) successDialog.showModal();
  }

  function resetForm() {
    if (!form) return;
    form.reset();
    if (amountInput) amountInput.value = formatNumber(DEFAULT_AMOUNT);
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
        if (amount > 0 && (amount < MIN_AMOUNT || amount > MAX_AMOUNT)) setFieldError('amount', COPY.amountError);
      });
    }

    if (depositorInput) depositorInput.addEventListener('input', () => clearFieldError('depositor'));
    if (accountInput) accountInput.addEventListener('input', () => clearFieldError('account'));
    if (emailInput) emailInput.addEventListener('input', () => clearFieldError('email'));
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
    updateEstimate();
    wireForm();
    wireDialogs();
  }

  init();
})();
