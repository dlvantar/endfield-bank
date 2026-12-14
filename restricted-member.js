(() => {
  'use strict';

  const english = String(document.documentElement.lang || '').toLowerCase().startsWith('en');
  const COPY = english ? {
    eyebrow: 'ACCESS DENIED / 04',
    title: 'Application rejected',
    message: 'Pursuant to the Anti-FOXV Regulation, Endfield refuses to provide services to FOXV members.',
    note: 'This application was not added to the review queue.',
    close: 'Understood'
  } : {
    eyebrow: 'ACCESS DENIED / 04',
    title: '申请被拒绝',
    message: '根据《反FOXV条例》，终末地拒绝向FOXV成员提供服务',
    note: '本次申请未进入审核队列。',
    close: '我知道了'
  };

  let dialog = null;

  function ensureDialog() {
    if (dialog) return dialog;
    const style = document.createElement('style');
    style.textContent = `
      #efb-restricted-dialog {
        border: 0;
        padding: 0;
        background: transparent;
        color: #121514;
        max-width: min(620px, calc(100vw - 32px));
        width: 100%;
        font-family: Bahnschrift, "Microsoft YaHei UI", "Microsoft YaHei", "Noto Sans SC", sans-serif;
      }
      #efb-restricted-dialog::backdrop {
        background: rgba(5, 6, 5, .82);
        backdrop-filter: blur(3px);
      }
      .efb-restricted-card {
        position: relative;
        overflow: hidden;
        border: 1px solid #e8c94b;
        background: #0b0c09;
        color: #f4f1e8;
        box-shadow: 0 24px 80px rgba(0, 0, 0, .55);
      }
      .efb-restricted-card::before {
        content: "";
        display: block;
        height: 8px;
        background: repeating-linear-gradient(135deg, #e8c94b 0 12px, #0b0c09 12px 24px);
      }
      .efb-restricted-top {
        display: flex;
        justify-content: space-between;
        gap: 16px;
        padding: 22px 26px 0;
        color: #a4a89d;
        font-family: "Cascadia Mono", Consolas, monospace;
        font-size: 10px;
        letter-spacing: .12em;
        text-transform: uppercase;
      }
      .efb-restricted-top b {
        color: #e8c94b;
        font-weight: 500;
      }
      .efb-restricted-body {
        padding: 22px 26px 26px;
      }
      .efb-restricted-mark {
        display: inline-grid;
        place-items: center;
        width: 36px;
        height: 36px;
        margin-bottom: 18px;
        background: #e8c94b;
        color: #0b0c09;
        font-family: Bahnschrift, sans-serif;
        font-size: 22px;
        font-weight: 800;
      }
      .efb-restricted-body h2 {
        margin: 0;
        color: #f4f1e8;
        font-size: clamp(26px, 4vw, 38px);
        line-height: 1.1;
        font-weight: 800;
        letter-spacing: .01em;
      }
      .efb-restricted-message {
        margin: 18px 0 0;
        color: #e8c94b;
        font-size: clamp(17px, 2.4vw, 22px);
        line-height: 1.65;
        font-weight: 700;
      }
      .efb-restricted-note {
        margin: 14px 0 0;
        color: #a4a89d;
        font-family: "Cascadia Mono", Consolas, monospace;
        font-size: 11px;
        line-height: 1.7;
      }
      .efb-restricted-actions {
        display: flex;
        justify-content: flex-end;
        margin-top: 26px;
      }
      .efb-restricted-close {
        appearance: none;
        border: 1px solid #e8c94b;
        background: #e8c94b;
        color: #121514;
        padding: 11px 20px;
        font-family: inherit;
        font-size: 13px;
        font-weight: 700;
        cursor: pointer;
      }
      .efb-restricted-close:hover,
      .efb-restricted-close:focus-visible {
        background: transparent;
        color: #e8c94b;
      }
    `;
    document.head.appendChild(style);

    dialog = document.createElement('dialog');
    dialog.id = 'efb-restricted-dialog';
    dialog.setAttribute('aria-labelledby', 'efb-restricted-title');
    dialog.setAttribute('aria-describedby', 'efb-restricted-message');
    dialog.innerHTML = `
      <div class="efb-restricted-card">
        <div class="efb-restricted-top"><span id="efb-restricted-eyebrow"></span><b>RESTRICTED / 04</b></div>
        <div class="efb-restricted-body">
          <span class="efb-restricted-mark" aria-hidden="true">!</span>
          <h2 id="efb-restricted-title"></h2>
          <p class="efb-restricted-message" id="efb-restricted-message"></p>
          <p class="efb-restricted-note" id="efb-restricted-note"></p>
          <div class="efb-restricted-actions"><button type="button" class="efb-restricted-close" id="efb-restricted-close"></button></div>
        </div>
      </div>
    `;
    document.body.appendChild(dialog);
    dialog.querySelector('#efb-restricted-close').addEventListener('click', () => dialog.close());
    dialog.addEventListener('click', (event) => {
      if (event.target === dialog) dialog.close();
    });
    return dialog;
  }

  function textOf(value) {
    if (!value) return '';
    if (typeof value === 'string') return value;
    return [value.message, value.hint, value.details, value.error].filter(Boolean).join(' ');
  }

  function matches(value) {
    return /反FOXV条例|Anti-FOXV Regulation/i.test(textOf(value));
  }

  function show() {
    const target = ensureDialog();
    target.querySelector('#efb-restricted-eyebrow').textContent = COPY.eyebrow;
    target.querySelector('#efb-restricted-title').textContent = COPY.title;
    target.querySelector('#efb-restricted-message').textContent = COPY.message;
    target.querySelector('#efb-restricted-note').textContent = COPY.note;
    target.querySelector('#efb-restricted-close').textContent = COPY.close;
    if (target.open) target.close();
    target.showModal();
    target.querySelector('#efb-restricted-close').focus();
  }

  window.EFB_RESTRICTED = Object.freeze({ matches, show, copy: COPY });
})();
