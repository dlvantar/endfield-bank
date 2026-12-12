/**
 * Shared Discord login for the public deposit and loan pages.
 *
 * Supabase Auth performs the Discord OAuth exchange. The Discord client
 * secret is configured only in Supabase, never in this file.
 */
(function () {
  'use strict';

  const config = window.EFB_SUPABASE || {};
  const required = config.discordAuthRequired !== false;
  const english = (document.documentElement.lang || '').toLowerCase().startsWith('en');
  const copy = english
    ? {
        loading: 'Checking Discord session…',
        signInTitle: 'Discord verification required',
        signInBody: 'Sign in with Discord before submitting an application. Your Discord ID will be attached to the application.',
        signInButton: 'Continue with Discord',
        signedTitle: 'Signed in with Discord',
        signedBody: 'This Discord identity will be attached to your application.',
        signOut: 'Sign out',
        unavailable: 'Discord login is unavailable right now. Please refresh and try again.',
        loginError: 'Discord login could not be started. Make sure the Discord provider is enabled in Supabase.',
        gate: 'Please sign in with Discord before submitting the application.',
        sessionError: 'Your Discord session has expired. Please sign in again.',
        legacy: 'Legacy application'
      }
    : {
        loading: '正在验证 Discord 会话…',
        signInTitle: '申请前需要 Discord 身份',
        signInBody: '请先使用 Discord 登录。提交时会自动绑定你的 Discord ID，不需要填写邮箱。',
        signInButton: '使用 Discord 登录',
        signedTitle: '已使用 Discord 登录',
        signedBody: '本次申请会自动绑定当前 Discord 身份。',
        signOut: '退出登录',
        unavailable: 'Discord 登录暂不可用，请刷新页面后重试。',
        loginError: '无法发起 Discord 登录。请确认 Supabase 已启用 Discord Provider。',
        gate: '请先使用 Discord 登录后再提交申请。',
        sessionError: 'Discord 会话已过期，请重新登录。',
        legacy: '历史申请'
      };

  let client = null;
  let session = null;
  let ready = false;
  let lastError = '';

  function escapeHtml(value) {
    return String(value == null ? '' : value)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function identityFrom(currentSession) {
    if (!currentSession || !currentSession.user) return null;
    const user = currentSession.user;
    const meta = user.user_metadata || {};
    const discordId = String(meta.provider_id || meta.sub || '');
    const username = String(
      meta.preferred_username ||
      meta.user_name ||
      meta.full_name ||
      meta.name ||
      'Discord User'
    );
    const avatarUrl = String(meta.avatar_url || '');
    return {
      userId: user.id,
      discordId,
      username,
      avatarUrl,
      accessToken: currentSession.access_token || ''
    };
  }

  function containers() {
    return Array.from(document.querySelectorAll('[data-discord-auth]'));
  }

  function renderOne(container) {
    if (!required) {
      container.hidden = true;
      container.innerHTML = '';
      return;
    }

    container.hidden = false;
    const identity = identityFrom(session);

    if (!ready) {
      container.className = 'discord-auth is-loading';
      container.innerHTML = `
        <div class="discord-auth__main">
          <span class="discord-auth__mark" aria-hidden="true">DC</span>
          <div class="discord-auth__copy"><b>${copy.loading}</b></div>
          <span class="discord-auth__spinner" aria-hidden="true"></span>
        </div>`;
      return;
    }

    if (lastError && !identity) {
      container.className = 'discord-auth is-error';
      container.innerHTML = `
        <div class="discord-auth__main">
          <span class="discord-auth__mark" aria-hidden="true">DC</span>
          <div class="discord-auth__copy"><b>${copy.unavailable}</b><p>${escapeHtml(lastError)}</p></div>
          <button type="button" class="discord-auth__button" data-discord-login>${copy.signInButton}</button>
        </div>`;
      return;
    }

    if (identity) {
      const avatar = identity.avatarUrl
        ? `<img class="discord-auth__avatar" src="${escapeHtml(identity.avatarUrl)}" alt="" loading="lazy" referrerpolicy="no-referrer">`
        : `<span class="discord-auth__avatar discord-auth__avatar--fallback" aria-hidden="true">${escapeHtml((identity.username || 'D').slice(0, 1).toUpperCase())}</span>`;
      container.className = 'discord-auth is-authed';
      container.innerHTML = `
        <div class="discord-auth__main">
          ${avatar}
          <div class="discord-auth__copy">
            <span class="discord-auth__eyebrow">DISCORD / VERIFIED</span>
            <b>${escapeHtml(identity.username)}</b>
            <p>${copy.signedBody}${identity.discordId ? ` · ID ${escapeHtml(identity.discordId)}` : ''}</p>
          </div>
          <button type="button" class="discord-auth__link" data-discord-logout>${copy.signOut}</button>
        </div>`;
      return;
    }

    container.className = 'discord-auth is-signed-out';
    container.innerHTML = `
      <div class="discord-auth__main">
        <span class="discord-auth__mark" aria-hidden="true">DC</span>
        <div class="discord-auth__copy">
          <b>${copy.signInTitle}</b>
          <p>${copy.signInBody}</p>
        </div>
        <button type="button" class="discord-auth__button" data-discord-login>${copy.signInButton}</button>
      </div>`;
  }

  function renderAll() {
    containers().forEach(renderOne);
  }

  function announce() {
    window.dispatchEvent(new CustomEvent('efb:discord-auth', {
      detail: { session, identity: identityFrom(session), ready, required }
    }));
  }

  async function getSession() {
    if (!client) return null;
    try {
      const result = await client.auth.getSession();
      session = result && result.data ? result.data.session : null;
      if (session) lastError = '';
    } catch (error) {
      lastError = error && error.message ? error.message : '';
    }
    renderAll();
    announce();
    return session;
  }

  async function signIn() {
    if (!client) {
      lastError = copy.unavailable;
      renderAll();
      return;
    }
    lastError = '';
    const redirectTo = `${window.location.origin}${window.location.pathname}`;
    const result = await client.auth.signInWithOAuth({
      provider: 'discord',
      options: { redirectTo }
    });
    if (result && result.error) {
      lastError = result.error.message || copy.loginError;
      renderAll();
    }
  }

  async function getRequiredIdentity() {
    const current = await getSession();
    if (!current) throw new Error(copy.sessionError);
    const identity = identityFrom(current);
    if (!identity || !identity.userId || !identity.accessToken) {
      throw new Error(copy.sessionError);
    }
    return identity;
  }

  async function signOut() {
    if (!client) return;
    await client.auth.signOut();
    session = null;
    lastError = '';
    renderAll();
    announce();
  }

  function showGateMessage(container) {
    if (!container) return;
    const message = container.querySelector('.discord-auth__gate');
    if (message) message.remove();
    const note = document.createElement('p');
    note.className = 'discord-auth__gate';
    note.textContent = copy.gate;
    container.querySelector('.discord-auth__main')?.appendChild(note);
    container.scrollIntoView({ block: 'center', behavior: 'smooth' });
  }

  function guardSubmit(event) {
    if (!required) return;
    const form = event.target;
    if (!(form instanceof HTMLFormElement) || !form.matches('[data-discord-gated]')) return;
    if (session) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    const box = form.querySelector('[data-discord-auth]');
    if (!ready) lastError = copy.loading;
    renderAll();
    showGateMessage(box);
  }

  document.addEventListener('submit', guardSubmit, true);

  document.addEventListener('click', (event) => {
    if (event.target.closest('[data-discord-login]')) {
      event.preventDefault();
      void signIn();
      return;
    }
    if (event.target.closest('[data-discord-logout]')) {
      event.preventDefault();
      void signOut();
    }
  });

  function showFatal(message) {
    ready = true;
    lastError = message;
    renderAll();
    announce();
  }

  if (!required) {
    renderAll();
    window.EFB_AUTH = {
      required,
      client: null,
      ready: true,
      getSession: async () => null,
      getIdentity: () => null,
      getRequiredIdentity: async () => { throw new Error(copy.sessionError); },
      signIn,
      signOut
    };
    return;
  }

  if (!config.url || !config.key) {
    showFatal(copy.unavailable);
  } else if (!window.supabase || typeof window.supabase.createClient !== 'function') {
    showFatal('Supabase Auth SDK 未能加载，请刷新页面。');
  } else {
    client = window.supabase.createClient(config.url, config.key, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true,
        flowType: 'implicit'
      }
    });

    window.EFB_AUTH = {
      required,
      client,
      ready: () => ready,
      getSession,
      getIdentity: (current) => identityFrom(current || session),
      getRequiredIdentity,
      signIn,
      signOut
    };

    function applySession(nextSession) {
      session = nextSession || null;
      ready = true;
      if (session) lastError = '';
      renderAll();
      announce();
    }

    async function syncSession() {
      try {
        const result = await client.auth.getSession();
        applySession(result && result.data ? result.data.session : null);
      } catch (error) {
        ready = true;
        lastError = error && error.message ? error.message : copy.unavailable;
        renderAll();
        announce();
      }
    }

    function callbackState() {
      const query = new URLSearchParams(window.location.search);
      const hash = new URLSearchParams(window.location.hash.replace(/^#/, ''));
      const error = query.get('error_description') || hash.get('error_description') ||
        query.get('error') || hash.get('error');
      const present = Boolean(
        query.get('code') || hash.get('access_token') || hash.get('refresh_token') || error
      );
      return { present, error };
    }

    (async function boot() {
      // Register the listener before reading the URL. The SDK may exchange
      // the OAuth callback and emit SIGNED_IN while getSession() is pending.
      client.auth.onAuthStateChange((event, nextSession) => {
        applySession(nextSession);
      });

      try {
        await syncSession();
        const callback = callbackState();
        if (callback.error) {
          lastError = callback.error;
          renderAll();
          announce();
        }

        if (callback.present) {
          // OAuth callbacks can be processed a moment after the first
          // getSession(); poll briefly rather than leaving the form locked.
          for (let i = 0; i < 14 && !session; i += 1) {
            await new Promise((resolve) => window.setTimeout(resolve, 250));
            await syncSession();
          }
          if (!session && !lastError) {
            lastError = 'Discord 登录已返回，但会话尚未建立。请刷新页面后重试；若仍失败，请检查 Supabase 的 Site URL 与 Redirect URLs。';
            renderAll();
            announce();
          }
        }
      } catch (error) {
        showFatal(error && error.message ? error.message : copy.unavailable);
      }

      // Recover when the tab regains focus or the page is restored from cache.
      window.addEventListener('focus', () => { void syncSession(); });
      window.addEventListener('pageshow', () => { void syncSession(); });
      document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'visible') void syncSession();
      });
      window.setTimeout(() => { void syncSession(); }, 1500);
    })();
  }

  // Always expose the API, including the error state.
  if (!window.EFB_AUTH) {
    window.EFB_AUTH = {
      required,
      client: null,
      ready: () => true,
      getSession: async () => null,
      getIdentity: () => null,
      getRequiredIdentity: async () => { throw new Error(copy.sessionError); },
      signIn,
      signOut
    };
  }
})();
