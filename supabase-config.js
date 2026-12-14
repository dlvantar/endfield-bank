/*
 * Public Supabase client configuration.
 * The publishable key is safe to expose; Row Level Security protects all data.
 */
window.EFB_SUPABASE = Object.freeze({
  url: 'https://qydnwxnpcmroktxcpgjf.supabase.co',
  key: 'sb_publishable_-ht-WuXT7ZnwoyjnZRkk5A_7M3YRNZ6',
  settingsTable: 'deposit_settings',
  depositsTable: 'deposits',
  certificateBookTable: 'deposit_certificate_book',
  functionsUrl: 'https://qydnwxnpcmroktxcpgjf.supabase.co/functions/v1',

  // Public applications require a Discord or Fluxer identity via Supabase Auth.
  // Run supabase-discord-auth.sql before enabling this in production.
  discordAuthRequired: true,
  fluxerAuthEnabled: true
});
