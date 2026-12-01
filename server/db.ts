import Database from 'better-sqlite3';
import fs from 'node:fs';
import path from 'node:path';
import { generateEd25519KeyPair, hashPassword, signLicenseLease } from './security.ts';
import { seedBlogData } from './blogSeed.ts';

const dataDir = path.resolve(process.cwd(), 'data');
if (!fs.existsSync(dataDir)) {
  fs.mkdirSync(dataDir, { recursive: true });
}

const dbPath = path.join(dataDir, 'restavo.db');
export const db = new Database(dbPath);

db.pragma('journal_mode = WAL');
db.pragma('foreign_keys = ON');

export function initDatabase() {
  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      email TEXT NOT NULL UNIQUE,
      password_hash TEXT NOT NULL,
      role TEXT NOT NULL DEFAULT 'customer', -- customer | manager | admin | super_admin
      first_name TEXT NOT NULL DEFAULT '',
      last_name TEXT NOT NULL DEFAULT '',
      phone TEXT NOT NULL DEFAULT '',
      telegram_username TEXT NOT NULL DEFAULT '',
      telegram_chat_id TEXT NOT NULL DEFAULT '',
      company_name TEXT NOT NULL DEFAULT '',
      client_type TEXT NOT NULL DEFAULT 'ip', -- ip | ooo | individual
      company_requisites TEXT NOT NULL DEFAULT '',
      preferred_contact TEXT NOT NULL DEFAULT 'telegram',
      notification_channels TEXT NOT NULL DEFAULT '{"telegram":true,"email":true,"web_push":false,"in_app":true}',
      two_factor_enabled INTEGER NOT NULL DEFAULT 0,
      email_verified INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS user_sessions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      token_hash TEXT NOT NULL UNIQUE,
      device_info TEXT NOT NULL DEFAULT 'Web Browser',
      ip_address TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      last_active_at TEXT NOT NULL DEFAULT (datetime('now')),
      expires_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS platform_secrets (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS platform_settings (
      key TEXT PRIMARY KEY,
      value_json TEXT NOT NULL,
      is_public INTEGER NOT NULL DEFAULT 0,
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS products (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      code TEXT NOT NULL UNIQUE,
      name TEXT NOT NULL,
      subtitle TEXT NOT NULL DEFAULT '',
      description TEXT NOT NULL DEFAULT '',
      status TEXT NOT NULL DEFAULT 'active', -- active | in_development | hidden | sale_disabled
      image_url TEXT NOT NULL DEFAULT '',
      features_json TEXT NOT NULL DEFAULT '[]',
      sort_order INTEGER NOT NULL DEFAULT 0
    );

    CREATE TABLE IF NOT EXISTS plans (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      product_code TEXT NOT NULL DEFAULT 'restavo_site',
      code TEXT NOT NULL UNIQUE,
      name TEXT NOT NULL,
      target_audience TEXT NOT NULL DEFAULT '',
      description TEXT NOT NULL DEFAULT '',
      monthly_price INTEGER NOT NULL,
      setup_fee INTEGER NOT NULL DEFAULT 0,
      currency TEXT NOT NULL DEFAULT 'RUB',
      trial_days INTEGER NOT NULL DEFAULT 0,
      period_discounts_json TEXT NOT NULL DEFAULT '{"1":0,"3":5,"6":10,"12":20}',
      features_json TEXT NOT NULL DEFAULT '[]',
      limits_json TEXT NOT NULL DEFAULT '{}',
      is_visible INTEGER NOT NULL DEFAULT 1,
      is_purchasable INTEGER NOT NULL DEFAULT 1,
      apply_changes_to_existing INTEGER NOT NULL DEFAULT 0,
      sort_order INTEGER NOT NULL DEFAULT 0
    );

    CREATE TABLE IF NOT EXISTS addons (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      code TEXT NOT NULL UNIQUE,
      name TEXT NOT NULL,
      description TEXT NOT NULL DEFAULT '',
      billing_type TEXT NOT NULL DEFAULT 'recurring', -- recurring | one_time | free
      price INTEGER NOT NULL DEFAULT 0,
      requires_product_code TEXT NOT NULL DEFAULT 'restavo_site',
      activation_mode TEXT NOT NULL DEFAULT 'manual', -- auto | manual
      status TEXT NOT NULL DEFAULT 'active', -- active | in_development | hidden
      sort_order INTEGER NOT NULL DEFAULT 0
    );

    CREATE TABLE IF NOT EXISTS promocodes (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      code TEXT NOT NULL UNIQUE,
      discount_type TEXT NOT NULL DEFAULT 'percent', -- percent | fixed
      discount_value INTEGER NOT NULL DEFAULT 10,
      max_uses INTEGER NOT NULL DEFAULT 100,
      used_count INTEGER NOT NULL DEFAULT 0,
      is_active INTEGER NOT NULL DEFAULT 1,
      expires_at TEXT
    );

    CREATE TABLE IF NOT EXISTS launch_stages (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      code TEXT NOT NULL UNIQUE,
      name TEXT NOT NULL,
      description TEXT NOT NULL DEFAULT '',
      color TEXT NOT NULL DEFAULT '#7047EB',
      icon TEXT NOT NULL DEFAULT 'clock',
      progress_percent INTEGER NOT NULL DEFAULT 0,
      sort_order INTEGER NOT NULL DEFAULT 0,
      notify_client INTEGER NOT NULL DEFAULT 1
    );

    CREATE TABLE IF NOT EXISTS sites (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      name TEXT NOT NULL,
      venue_type TEXT NOT NULL DEFAULT 'Ресторан доставки',
      domain TEXT NOT NULL DEFAULT '',
      admin_url TEXT NOT NULL DEFAULT '',
      demo_url TEXT NOT NULL DEFAULT '',
      stage_code TEXT NOT NULL DEFAULT 'awaiting_payment',
      system_status TEXT NOT NULL DEFAULT 'pending_payment', -- pending_payment | active | grace_period | restricted | suspended | maintenance | archived
      estimated_launch_date TEXT DEFAULT '',
      demo_approval_status TEXT NOT NULL DEFAULT 'pending', -- pending | approved | changes_requested
      demo_client_feedback TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      published_at TEXT
    );

    CREATE TABLE IF NOT EXISTS site_stage_history (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      site_id INTEGER NOT NULL REFERENCES sites(id) ON DELETE CASCADE,
      stage_code TEXT NOT NULL,
      comment TEXT NOT NULL DEFAULT '',
      demo_url TEXT NOT NULL DEFAULT '',
      changed_by INTEGER REFERENCES users(id),
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS onboarding_forms (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      site_id INTEGER NOT NULL UNIQUE REFERENCES sites(id) ON DELETE CASCADE,
      status TEXT NOT NULL DEFAULT 'draft', -- draft | submitted | revision_requested | approved
      data_json TEXT NOT NULL DEFAULT '{}',
      admin_request_note TEXT NOT NULL DEFAULT '',
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS subscriptions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      site_id INTEGER NOT NULL UNIQUE REFERENCES sites(id) ON DELETE CASCADE,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      plan_code TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'pending', -- pending | trial | active | grace_period | frozen | suspended | archived
      start_mode TEXT NOT NULL DEFAULT 'on_publish', -- on_payment | on_publish | custom_date
      period_months INTEGER NOT NULL DEFAULT 1,
      monthly_price INTEGER NOT NULL,
      personal_price INTEGER,
      grace_days INTEGER NOT NULL DEFAULT 5,
      enforcement_mode TEXT NOT NULL DEFAULT 'orders_disabled', -- notify_only | grace_period | owner_banner | orders_disabled | addon_disabled | suspended
      auto_renew INTEGER NOT NULL DEFAULT 0,
      addons_json TEXT NOT NULL DEFAULT '[]',
      starts_at TEXT,
      ends_at TEXT NOT NULL,
      frozen_at TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS orders (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      order_number TEXT NOT NULL UNIQUE,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      site_id INTEGER REFERENCES sites(id) ON DELETE SET NULL,
      order_type TEXT NOT NULL DEFAULT 'initial', -- initial | renewal | addon
      plan_code TEXT NOT NULL,
      period_months INTEGER NOT NULL DEFAULT 1,
      addons_json TEXT NOT NULL DEFAULT '[]',
      promocode TEXT DEFAULT '',
      subtotal INTEGER NOT NULL,
      discount_amount INTEGER NOT NULL DEFAULT 0,
      total_amount INTEGER NOT NULL,
      currency TEXT NOT NULL DEFAULT 'RUB',
      status TEXT NOT NULL DEFAULT 'pending', -- pending | paid | failed | refunded
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS payments (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      order_id INTEGER NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      provider TEXT NOT NULL DEFAULT 'yookassa', -- yookassa | tbank | invoice | manual
      external_id TEXT NOT NULL DEFAULT '',
      idempotency_key TEXT NOT NULL UNIQUE,
      amount INTEGER NOT NULL,
      provider_fee INTEGER NOT NULL DEFAULT 0,
      currency TEXT NOT NULL DEFAULT 'RUB',
      status TEXT NOT NULL DEFAULT 'pending', -- pending | succeeded | failed | refunded | partially_refunded
      refunded_amount INTEGER NOT NULL DEFAULT 0,
      metadata_json TEXT NOT NULL DEFAULT '{}',
      confirmed_at TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS client_expenses (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      site_id INTEGER REFERENCES sites(id) ON DELETE SET NULL,
      category TEXT NOT NULL DEFAULT 'vps', -- vps | domain | service | support
      title TEXT NOT NULL,
      monthly_cost INTEGER NOT NULL DEFAULT 0,
      renewal_date TEXT DEFAULT '',
      notes TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS instance_tokens (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      site_id INTEGER NOT NULL REFERENCES sites(id) ON DELETE CASCADE,
      token_hash TEXT NOT NULL UNIQUE,
      token_prefix TEXT NOT NULL,
      used_at TEXT,
      revoked_at TEXT,
      expires_at TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS site_instances (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      instance_uid TEXT NOT NULL UNIQUE,
      site_id INTEGER NOT NULL UNIQUE REFERENCES sites(id) ON DELETE CASCADE,
      secret_hash TEXT NOT NULL,
      domain TEXT NOT NULL DEFAULT '',
      admin_url TEXT NOT NULL DEFAULT '',
      app_version TEXT NOT NULL DEFAULT '1.0.0',
      available_version TEXT NOT NULL DEFAULT '1.4.2',
      connectivity_status TEXT NOT NULL DEFAULT 'online', -- online | offline | heartbeat_lost | maintenance | suspended_unpaid
      response_time_ms INTEGER NOT NULL DEFAULT 0,
      ssl_valid_days INTEGER NOT NULL DEFAULT 90,
      domain_expires_at TEXT DEFAULT '',
      cpu_percent INTEGER NOT NULL DEFAULT 0,
      ram_percent INTEGER NOT NULL DEFAULT 0,
      disk_free_gb REAL NOT NULL DEFAULT 0,
      backup_status TEXT NOT NULL DEFAULT 'ok', -- ok | warning | failed
      last_backup_at TEXT DEFAULT '',
      last_heartbeat_at TEXT,
      last_probe_at TEXT,
      last_lease_token TEXT NOT NULL DEFAULT '',
      vps_renewal_date TEXT DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS maintenance_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      site_id INTEGER NOT NULL REFERENCES sites(id) ON DELETE CASCADE,
      type TEXT NOT NULL DEFAULT 'update', -- update | maintenance | incident | backup
      title TEXT NOT NULL,
      description TEXT NOT NULL DEFAULT '',
      status TEXT NOT NULL DEFAULT 'scheduled', -- scheduled | in_progress | completed
      scheduled_for TEXT DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS cms_sections (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      page_slug TEXT NOT NULL DEFAULT 'home',
      section_key TEXT NOT NULL UNIQUE,
      section_type TEXT NOT NULL,
      title TEXT NOT NULL,
      nav_label TEXT NOT NULL DEFAULT '',
      is_visible INTEGER NOT NULL DEFAULT 1,
      sort_order INTEGER NOT NULL DEFAULT 0,
      draft_json TEXT NOT NULL,
      published_json TEXT NOT NULL,
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS cms_revisions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      note TEXT NOT NULL DEFAULT '',
      snapshot_json TEXT NOT NULL,
      created_by INTEGER REFERENCES users(id),
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS theme_configs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      scope TEXT NOT NULL UNIQUE, -- global | landing | portal | admin | section:hero | section:pricing
      light_tokens_json TEXT NOT NULL DEFAULT '{}',
      dark_tokens_json TEXT NOT NULL DEFAULT '{}',
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS theme_history (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      label TEXT NOT NULL DEFAULT '',
      snapshot_json TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS crm_leads (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      phone TEXT NOT NULL DEFAULT '',
      email TEXT NOT NULL DEFAULT '',
      telegram TEXT NOT NULL DEFAULT '',
      venue_name TEXT NOT NULL DEFAULT '',
      interested_products TEXT NOT NULL DEFAULT 'RESTAVO Site',
      comment TEXT NOT NULL DEFAULT '',
      source TEXT NOT NULL DEFAULT 'landing',
      utm_json TEXT NOT NULL DEFAULT '{}',
      status TEXT NOT NULL DEFAULT 'new', -- new | contacted | demo | negotiation | payment_promised | converted | lost
      next_contact_at TEXT DEFAULT '',
      promised_payment_date TEXT DEFAULT '',
      internal_notes TEXT NOT NULL DEFAULT '',
      converted_user_id INTEGER REFERENCES users(id),
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS support_tickets (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      site_id INTEGER REFERENCES sites(id) ON DELETE SET NULL,
      subject TEXT NOT NULL,
      category TEXT NOT NULL DEFAULT 'technical', -- technical | billing | onboarding | addon | design
      priority TEXT NOT NULL DEFAULT 'normal', -- low | normal | high | critical
      status TEXT NOT NULL DEFAULT 'open', -- open | in_progress | waiting_client | resolved | closed
      rating INTEGER,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS ticket_messages (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      ticket_id INTEGER NOT NULL REFERENCES support_tickets(id) ON DELETE CASCADE,
      sender_id INTEGER NOT NULL REFERENCES users(id),
      sender_role TEXT NOT NULL DEFAULT 'customer',
      body TEXT NOT NULL,
      is_internal INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS notification_templates (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      event_code TEXT NOT NULL UNIQUE,
      name TEXT NOT NULL,
      description TEXT NOT NULL DEFAULT '',
      is_enabled INTEGER NOT NULL DEFAULT 1,
      recipient_type TEXT NOT NULL DEFAULT 'client', -- client | admin_group | both
      channels_json TEXT NOT NULL DEFAULT '["telegram","in_app","email"]',
      subject TEXT NOT NULL DEFAULT '',
      body TEXT NOT NULL DEFAULT '',
      default_body TEXT NOT NULL DEFAULT '',
      telegram_emoji_id TEXT NOT NULL DEFAULT '',
      buttons_json TEXT NOT NULL DEFAULT '[]',
      schedule_days_json TEXT NOT NULL DEFAULT '[]',
      allowed_variables_json TEXT NOT NULL DEFAULT '[]',
      admin_contact_fields_json TEXT NOT NULL DEFAULT '["phone","email","telegram"]',
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS notifications (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER REFERENCES users(id) ON DELETE CASCADE,
      event_code TEXT NOT NULL,
      channel TEXT NOT NULL DEFAULT 'in_app',
      title TEXT NOT NULL,
      body TEXT NOT NULL,
      is_read INTEGER NOT NULL DEFAULT 0,
      delivery_status TEXT NOT NULL DEFAULT 'delivered',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS audit_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      actor_id INTEGER REFERENCES users(id),
      actor_email TEXT NOT NULL DEFAULT 'system',
      action TEXT NOT NULL,
      entity_type TEXT NOT NULL,
      entity_id TEXT NOT NULL DEFAULT '',
      details_json TEXT NOT NULL DEFAULT '{}',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS knowledge_articles (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      slug TEXT NOT NULL UNIQUE,
      category TEXT NOT NULL DEFAULT 'Запуск',
      title TEXT NOT NULL,
      content TEXT NOT NULL,
      is_published INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS blog_categories (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      slug TEXT NOT NULL UNIQUE,
      name TEXT NOT NULL,
      description TEXT NOT NULL DEFAULT '',
      sort_order INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS blog_posts (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      slug TEXT NOT NULL UNIQUE,
      title TEXT NOT NULL,
      excerpt TEXT NOT NULL DEFAULT '',
      content_html TEXT NOT NULL DEFAULT '',
      custom_css TEXT NOT NULL DEFAULT '',
      cover_image TEXT NOT NULL DEFAULT '',
      cover_alt TEXT NOT NULL DEFAULT '',
      category_slug TEXT NOT NULL DEFAULT 'prilozhenie-i-sajt',
      tags_json TEXT NOT NULL DEFAULT '[]',
      author_name TEXT NOT NULL DEFAULT 'Команда RESTAVO',
      author_role TEXT NOT NULL DEFAULT '',
      reading_time_min INTEGER NOT NULL DEFAULT 5,
      status TEXT NOT NULL DEFAULT 'published', -- published | draft | archived
      is_pinned INTEGER NOT NULL DEFAULT 0,
      views_count INTEGER NOT NULL DEFAULT 0,
      seo_title TEXT NOT NULL DEFAULT '',
      seo_description TEXT NOT NULL DEFAULT '',
      seo_keywords TEXT NOT NULL DEFAULT '',
      faq_json TEXT NOT NULL DEFAULT '[]',
      sources_json TEXT NOT NULL DEFAULT '[]',
      published_at TEXT NOT NULL DEFAULT (datetime('now')),
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS error_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      level TEXT NOT NULL DEFAULT 'error', -- error | warn | info
      source TEXT NOT NULL DEFAULT 'backend', -- backend | frontend | auth | payment | instance | integration
      method TEXT NOT NULL DEFAULT '',
      path TEXT NOT NULL DEFAULT '',
      status_code INTEGER NOT NULL DEFAULT 500,
      message TEXT NOT NULL,
      stack_trace TEXT NOT NULL DEFAULT '',
      context_json TEXT NOT NULL DEFAULT '{}',
      user_email TEXT NOT NULL DEFAULT 'anonymous',
      ip_address TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS integrations (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      code TEXT NOT NULL UNIQUE,
      name TEXT NOT NULL,
      category TEXT NOT NULL DEFAULT 'payment', -- payment | messenger | custom
      provider_type TEXT NOT NULL DEFAULT 'custom', -- telegram | yookassa | tribute | lava | platega | tbank | invoice | custom
      description TEXT NOT NULL DEFAULT '',
      is_enabled INTEGER NOT NULL DEFAULT 0,
      is_builtin INTEGER NOT NULL DEFAULT 0,
      config_json TEXT NOT NULL DEFAULT '{}',
      secrets_json TEXT NOT NULL DEFAULT '{}',
      last_test_status TEXT NOT NULL DEFAULT 'untested', -- untested | ok | error
      last_test_message TEXT NOT NULL DEFAULT '',
      last_tested_at TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS finance_categories (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      type TEXT NOT NULL DEFAULT 'expense', -- income | expense
      name TEXT NOT NULL,
      color TEXT NOT NULL DEFAULT '#7047EB',
      is_system INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS finance_entries (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      type TEXT NOT NULL DEFAULT 'expense', -- income | expense
      category_id INTEGER REFERENCES finance_categories(id) ON DELETE SET NULL,
      category_name TEXT NOT NULL DEFAULT 'Прочее',
      site_id INTEGER REFERENCES sites(id) ON DELETE SET NULL,
      title TEXT NOT NULL,
      amount INTEGER NOT NULL DEFAULT 0,
      is_recurring INTEGER NOT NULL DEFAULT 1,
      entry_date TEXT NOT NULL DEFAULT (date('now')),
      notes TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS broadcast_campaigns (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      title TEXT NOT NULL,
      subject TEXT NOT NULL DEFAULT '',
      body TEXT NOT NULL,
      segment_role TEXT NOT NULL DEFAULT 'all',
      segment_sub_status TEXT NOT NULL DEFAULT 'all',
      segment_json TEXT NOT NULL DEFAULT '{}',
      channels_json TEXT NOT NULL DEFAULT '["in_app"]',
      recipients_count INTEGER NOT NULL DEFAULT 0,
      telegram_sent_count INTEGER NOT NULL DEFAULT 0,
      status TEXT NOT NULL DEFAULT 'sent',
      created_by TEXT NOT NULL DEFAULT 'admin',
      created_by_email TEXT NOT NULL DEFAULT 'admin',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
  `);

  seedInitialData();

  // Safe idempotent column migrations for existing databases
  const subCols = db.prepare('PRAGMA table_info(subscriptions)').all() as Array<{ name: string }>;
  const subColNames = new Set(subCols.map((c) => c.name));
  if (!subColNames.has('custom_title')) {
    db.exec("ALTER TABLE subscriptions ADD COLUMN custom_title TEXT NOT NULL DEFAULT ''");
  }
  if (!subColNames.has('custom_terms')) {
    db.exec("ALTER TABLE subscriptions ADD COLUMN custom_terms TEXT NOT NULL DEFAULT ''");
  }

  const bcCols = db.prepare('PRAGMA table_info(broadcast_campaigns)').all() as Array<{ name: string }>;
  const bcColNames = new Set(bcCols.map((c) => c.name));
  if (!bcColNames.has('subject')) {
    db.exec("ALTER TABLE broadcast_campaigns ADD COLUMN subject TEXT NOT NULL DEFAULT ''");
  }
  if (!bcColNames.has('segment_json')) {
    db.exec("ALTER TABLE broadcast_campaigns ADD COLUMN segment_json TEXT NOT NULL DEFAULT '{}'");
  }
  if (!bcColNames.has('status')) {
    db.exec("ALTER TABLE broadcast_campaigns ADD COLUMN status TEXT NOT NULL DEFAULT 'sent'");
  }
  if (!bcColNames.has('created_by')) {
    db.exec("ALTER TABLE broadcast_campaigns ADD COLUMN created_by TEXT NOT NULL DEFAULT 'admin'");
  }

  // Ensure brand, theme mode visibility, landing sales, SVG partners & landing blocks order settings exist
  const ensurePublicSetting = db.prepare(
    'INSERT OR IGNORE INTO platform_settings (key, value_json, is_public) VALUES (?, ?, 1)'
  );
  ensurePublicSetting.run('brand_name', JSON.stringify('RESTAVO'));
  ensurePublicSetting.run('brand_tagline', JSON.stringify('Платформа для ресторанного бизнеса'));
  ensurePublicSetting.run('allow_dark_theme', JSON.stringify(true));
  ensurePublicSetting.run('allow_light_theme', JSON.stringify(true));
  ensurePublicSetting.run('default_theme_mode', JSON.stringify('dark'));
  ensurePublicSetting.run('allow_landing_purchase', JSON.stringify(true));
  ensurePublicSetting.run(
    'domain_routing',
    JSON.stringify({
      landing_domain: 'example.com',
      portal_domain: 'app.example.com',
      admin_domain: 'admin.example.com',
      protocol: 'https',
      strict_subdomain_routing: true,
      auto_rewrite_links: true,
      hide_admin_link_on_landing: false,
      previous_domains: ['restavo.ru'],
    })
  );

  const defaultSvgPartners = [
    {
      id: 'iiko',
      name: 'iiko',
      height: 30,
      is_visible: true,
      svg: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 112 36" fill="none"><rect x="2" y="6" width="24" height="24" rx="7" stroke="currentColor" stroke-width="2.4"/><circle cx="14" cy="18" r="4.5" fill="#9D7CFF"/><path d="M36 12v14M46 12v14M56 10v16m0-7 8-7m-5 4 6 10M79 19c0 4.2-3.2 7.5-7.4 7.5S64.2 23.2 64.2 19s3.2-7.5 7.4-7.5S79 14.8 79 19Z" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"/></svg>',
    },
    {
      id: 'rkeeper',
      name: 'r_keeper',
      height: 30,
      is_visible: true,
      svg: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 132 36" fill="none"><path d="M8 26V10h9c3.5 0 6 2.1 6 5.2 0 2.7-1.9 4.6-4.7 5L24 26" stroke="#9D7CFF" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/><path d="M29 27h9M45 10v16m0-8 8-7m-5 4 6 11M68 20h10c0-3.8-2.4-6.4-6-6.4-3.7 0-6.2 2.7-6.2 6.4s2.6 6.4 6.4 6.4c2.5 0 4.4-1 5.6-2.5M88 20h10c0-3.8-2.4-6.4-6-6.4-3.7 0-6.2 2.7-6.2 6.4s2.6 6.4 6.4 6.4c2.5 0 4.4-1 5.6-2.5M106 26V14h6c2.6 0 4.3 1.5 4.3 3.8s-1.7 3.8-4.3 3.8h-6" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>',
    },
    {
      id: 'yookassa',
      name: 'ЮKassa',
      height: 30,
      is_visible: true,
      svg: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 136 36" fill="none"><circle cx="16" cy="18" r="11" stroke="#9D7CFF" stroke-width="2.5"/><path d="M12 18h8m-4-4v8" stroke="#9D7CFF" stroke-width="2.4" stroke-linecap="round"/><path d="M36 10v16m0-8h6m0-8a8 8 0 0 1 0 16M58 10v16m0-8 8-8m-5 5 6 11M75 26l5-14 5 14m-8-4h6M96 15.5c-1.2-1.1-3-1.5-4.8-1-1.7.5-2.6 1.8-2.3 3.2.3 1.5 1.8 2.1 4.1 2.5 2.4.5 3.8 1.4 3.8 3.2 0 2-1.8 3.3-4.4 3.3-2 0-3.7-.7-4.8-1.9M111 15.5c-1.2-1.1-3-1.5-4.8-1-1.7.5-2.6 1.8-2.3 3.2.3 1.5 1.8 2.1 4.1 2.5 2.4.5 3.8 1.4 3.8 3.2 0 2-1.8 3.3-4.4 3.3-2 0-3.7-.7-4.8-1.9" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>',
    },
    {
      id: 'tbank',
      name: 'Т-Банк',
      height: 30,
      is_visible: true,
      svg: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 124 36" fill="none"><path d="M6 8h22v12c0 6-5.5 9.5-11 11C11.5 29.5 6 26 6 20V8Z" stroke="#FACC15" stroke-width="2.4" stroke-linejoin="round"/><path d="M12 14h10m-5 0v10" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/><path d="M40 12h12m-6 0v14M62 26V12h7.5c2.4 0 4 1.3 4 3.3 0 1.6-1 2.7-2.6 3.1 2 .4 3.2 1.7 3.2 3.6 0 2.3-1.8 4-4.5 4H62Zm0-7.5h6.8M82 26l5-14 5 14m-8-4h6M99 12v14m10-14v14m-10-7h10" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>',
    },
    {
      id: 'telegram',
      name: 'Telegram',
      height: 30,
      is_visible: true,
      svg: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 132 36" fill="none"><path d="M29 9 6 17.8l7.2 2.6L24.5 13l-8.4 9.1v5.4l4-3.7 4.7 3.3L29 9Z" stroke="#38BDF8" stroke-width="2.2" stroke-linejoin="round"/><path d="M40 12h12m-6 0v14M58 20h10c0-3.5-2.2-6-5.4-6-3.4 0-5.6 2.5-5.6 6s2.3 6 5.8 6c2.2 0 4-.9 5-2.2M75 10v16M88 20h10c0-3.5-2.2-6-5.4-6-3.4 0-5.6 2.5-5.6 6s2.3 6 5.8 6c2.2 0 4-.9 5-2.2M114 20c0 3.4-2.4 6-5.6 6s-5.6-2.6-5.6-6 2.4-6 5.6-6 5.6 2.6 5.6 6Zm0-6v12.5c0 3-2.2 4.8-5.4 4.8-2.2 0-4-.8-5-2" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>',
    },
    {
      id: 'sbp',
      name: 'СБП',
      height: 30,
      is_visible: true,
      svg: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 104 36" fill="none"><path d="M16 6 28 18 16 30 4 18 16 6Z" stroke="#4ADE80" stroke-width="2.3" stroke-linejoin="round"/><path d="M16 11v14m-5-7h10" stroke="#9D7CFF" stroke-width="2.2" stroke-linecap="round"/><path d="M48 13.5c-1.4-1.5-3.4-2.2-5.7-2.2-4.6 0-7.8 3.1-7.8 7.4s3.2 7.4 7.8 7.4c2.3 0 4.3-.8 5.7-2.2M56 26V11.5h8.2c2.5 0 4.1 1.4 4.1 3.4 0 1.6-1 2.8-2.7 3.2 2.1.4 3.4 1.8 3.4 3.8 0 2.4-1.9 4.1-4.8 4.1H56Zm0-7.7h7.5M77 26V11.5h12V26" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round"/></svg>',
    },
    {
      id: 'yandex_delivery',
      name: 'Яндекс Доставка',
      height: 30,
      is_visible: true,
      svg: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 132 36" fill="none"><circle cx="16" cy="18" r="11" stroke="#F87171" stroke-width="2.4"/><path d="M19 24V12h-4c-2.2 0-3.7 1.3-3.7 3.4 0 1.8 1.1 3 3.2 3.3L11.2 24" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/><path d="M36 26l6-14 6 14m-9.5-4.5h7M55 26V12h6.5c4.2 0 7 2.8 7 7s-2.8 7-7 7H55ZM76 19c0 4 2.8 7 6.8 7s6.8-3 6.8-7-2.8-7-6.8-7-6.8 3-6.8 7ZM109 14c-1.3-1.3-3-2-5-2-3.8 0-6.5 3-6.5 7s2.7 7 6.5 7c2 0 3.7-.7 5-2" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>',
    },
    {
      id: 'onec',
      name: '1С-Предприятие',
      height: 30,
      is_visible: true,
      svg: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 102 36" fill="none"><rect x="4" y="6" width="38" height="24" rx="6" stroke="#FACC15" stroke-width="2.3"/><path d="M15 24V12l-3.5 2.5M34 14.2c-1.2-1.4-2.8-2.2-4.8-2.2-3.5 0-6 2.6-6 6s2.5 6 6 6c2 0 3.6-.8 4.8-2.2" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round"/><path d="M52 24V12h7.5c2.6 0 4.3 1.5 4.3 3.8s-1.7 3.8-4.3 3.8H52M70 24V12h7c2.4 0 4 1.3 4 3.4 0 1.8-1.1 3-2.9 3.4L81.5 24M88 18h9" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>',
    },
  ];
  ensurePublicSetting.run('landing_partners', JSON.stringify(defaultSvgPartners));

  const defaultLandingBlocks = [
    { key: 'hero', title: 'Главный экран (Hero)', is_visible: true },
    { key: 'partners_marquee', title: 'Бегущая строка партнёров (SVG)', is_visible: true },
    { key: 'directions', title: 'Направления и превью устройств', is_visible: true },
    { key: 'dish_builder', title: 'Интерактивный конструктор блюда', is_visible: true },
    { key: 'demos', title: 'Готовые форматы (Telegram Mini / Site)', is_visible: true },
    { key: 'platform', title: 'Всё в одной платформе (01–04)', is_visible: true },
    { key: 'features', title: 'Возможности платформы', is_visible: true },
    { key: 'retention', title: 'Вовлечённость и возврат гостей', is_visible: true },
    { key: 'calculator', title: 'Калькулятор экономии на агрегаторах', is_visible: true },
    { key: 'launch_timeline', title: 'Этапы запуска и поддержка 24/7', is_visible: true },
    { key: 'pricing', title: 'Тарифы и запуск под ключ', is_visible: true },
    { key: 'lead_form', title: 'Форма заявки на демо', is_visible: true },
    { key: 'faq', title: 'Частые вопросы (FAQ)', is_visible: true },
  ];
  ensurePublicSetting.run('landing_blocks', JSON.stringify(defaultLandingBlocks));

  // Seed built-in integrations (Telegram Bot API, YooKassa, Tribute, Lava, Platega, T-Bank, Invoice)
  const intCount = (db.prepare('SELECT COUNT(*) as c FROM integrations').get() as { c: number }).c;
  if (intCount === 0) {
    const insInt = db.prepare(`
      INSERT INTO integrations (code, name, category, provider_type, description, is_enabled, is_builtin, config_json, secrets_json, last_test_status, last_test_message)
      VALUES (?, ?, ?, ?, ?, ?, 1, ?, '{}', 'untested', '')
    `);
    insInt.run(
      'telegram_bot',
      'Telegram Bot API',
      'messaging',
      'telegram',
      'Отправка системных уведомлений, рассылок, алертов админам и проверка бота через getMe.',
      0,
      JSON.stringify({ adminChatId: '', botUsername: '', parseMode: 'HTML' })
    );
    insInt.run(
      'yookassa',
      'ЮKassa',
      'payment',
      'yookassa',
      'Приём банковских карт РФ, СБП и рекуррентных платежей через ЮKassa API v3.',
      1,
      JSON.stringify({ shopId: '', feePercent: 2.8, minAmount: 500, maxAmount: 500000 })
    );
    insInt.run(
      'tribute',
      'Tribute',
      'payment',
      'tribute',
      'Приём подписок и донатов через платформу Tribute для Telegram-проектов.',
      0,
      JSON.stringify({ merchantId: '', feePercent: 5, minAmount: 100, maxAmount: 300000 })
    );
    insInt.run(
      'lava',
      'Lava',
      'payment',
      'lava',
      'Платёжный агрегатор Lava (карты, СБП, международные платежи и подписки).',
      0,
      JSON.stringify({ shopId: '', feePercent: 3.5, minAmount: 100, maxAmount: 300000 })
    );
    insInt.run(
      'platega',
      'Platega',
      'payment',
      'platega',
      'Платёжный шлюз Platega для приёма онлайн-оплаты с мгновенной проверкой статуса.',
      0,
      JSON.stringify({ merchantId: '', feePercent: 3.0, minAmount: 100, maxAmount: 500000 })
    );
    insInt.run(
      'tbank',
      'Т-Банк Эквайринг',
      'payment',
      'tbank',
      'Интернет-эквайринг Т-Банк (карты РФ, Tinkoff Pay, СБП).',
      1,
      JSON.stringify({ terminalKey: '', feePercent: 2.4, minAmount: 500, maxAmount: 500000 })
    );
    insInt.run(
      'invoice',
      'Безналичный счёт (ООО / ИП)',
      'payment',
      'invoice',
      'Выставление расчётных счетов с закрывающими документами для юридических лиц.',
      1,
      JSON.stringify({ feePercent: 0, minAmount: 1000, maxAmount: 2000000, requisites: 'ООО «РЕСТАВО Технологии»' })
    );
  }
  db.prepare("UPDATE integrations SET category = 'messaging' WHERE category = 'messenger'").run();

  // Seed finance categories & migrate existing client_expenses into finance_entries
  const finCatCount = (db.prepare('SELECT COUNT(*) as c FROM finance_categories').get() as { c: number }).c;
  if (finCatCount === 0) {
    const insCat = db.prepare('INSERT INTO finance_categories (type, name, color, is_system) VALUES (?, ?, ?, 1)');
    insCat.run('expense', 'VPS-серверы', '#7047EB');
    insCat.run('expense', 'Домены и DNS', '#3B82F6');
    insCat.run('expense', 'Внешние сервисы', '#F59E0B');
    insCat.run('expense', 'Поддержка и команда', '#EC4899');
    insCat.run('expense', 'Реклама и маркетинг', '#EF4444');
    insCat.run('income', 'Подписки и запуск', '#10B981');
    insCat.run('income', 'Индивидуальные доработки', '#22C55E');
    insCat.run('income', 'Партнёрские выплаты', '#06B6D4');
    insCat.run('income', 'Консалтинг и настройка', '#8B5CF6');
  }

  const finEntryCount = (db.prepare('SELECT COUNT(*) as c FROM finance_entries').get() as { c: number }).c;
  if (finEntryCount === 0) {
    const catMap = new Map<string, { id: number; name: string }>();
    const cats = db.prepare('SELECT id, name FROM finance_categories').all() as Array<{ id: number; name: string }>;
    for (const c of cats) catMap.set(c.name, c);
    const mapOldCat = (code: string) =>
      code === 'vps'
        ? 'VPS-серверы'
        : code === 'domain'
        ? 'Домены и DNS'
        : code === 'service'
        ? 'Внешние сервисы'
        : 'Поддержка и команда';
    const oldExpenses = db.prepare('SELECT * FROM client_expenses').all() as any[];
    const insFin = db.prepare(`
      INSERT INTO finance_entries (type, category_id, category_name, site_id, title, amount, is_recurring, entry_date, notes)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    for (const ex of oldExpenses) {
      const catName = mapOldCat(ex.category);
      const cat = catMap.get(catName);
      insFin.run('expense', cat?.id ?? null, catName, ex.site_id ?? null, ex.title, ex.monthly_cost || 0, 1, ex.renewal_date || new Date().toISOString().slice(0, 10), ex.notes || '');
    }
    const devCat = catMap.get('Индивидуальные доработки');
    insFin.run('income', devCat?.id ?? null, 'Индивидуальные доработки', null, 'Настройка интеграции iiko + перенос меню (Неаполь Пицца)', 18500, 0, new Date().toISOString().slice(0, 10), 'Оплачено отдельно по договору');
  }

  const errCount = (db.prepare('SELECT COUNT(*) as c FROM error_logs').get() as { c: number }).c;
  if (errCount === 0) {
    const insErr = db.prepare(`
      INSERT INTO error_logs (level, source, method, path, status_code, message, stack_trace, context_json, user_email, ip_address)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    insErr.run(
      'warn',
      'instance',
      'POST',
      '/api/admin/instances/3/probe',
      504,
      'Превышено время ожидания ответа HTTPS от клиентского сервера tokioroll.ru (timeout 4000ms)',
      'TimeoutError: Request to https://tokioroll.ru/health timed out after 4000ms\n    at probeInstance (server/routes.ts:1412:18)\n    at processTicksAndRejections (node:internal/process/task_queues:95:5)',
      JSON.stringify({ instanceUid: 'RR-TOKI-03', domain: 'tokioroll.ru', timeoutMs: 4000, sslValidDays: 14 }),
      'system',
      '127.0.0.1'
    );
    insErr.run(
      'error',
      'payment',
      'POST',
      '/api/checkout/orders',
      400,
      'Промокод «EXPIRED50» не найден или истёк срок его действия',
      'ValidationError: Promocode lookup returned 0 active rows\n    at calculateOrderPrice (server/routes.ts:448:11)\n    at createCheckoutOrder (server/routes.ts:512:22)',
      JSON.stringify({ promoCode: 'EXPIRED50', planCode: 'business', periodMonths: 3 }),
      'owner@neapol-pizza.ru',
      '185.44.12.90'
    );
  }
}

export function getEd25519Keys(): { publicKeyPem: string; privateKeyPem: string } {
  const pub = db.prepare('SELECT value FROM platform_secrets WHERE key = ?').get('ed25519_public') as { value: string } | undefined;
  const priv = db.prepare('SELECT value FROM platform_secrets WHERE key = ?').get('ed25519_private') as { value: string } | undefined;
  if (pub && priv) {
    return { publicKeyPem: pub.value, privateKeyPem: priv.value };
  }
  const pair = generateEd25519KeyPair();
  db.prepare('INSERT OR REPLACE INTO platform_secrets (key, value) VALUES (?, ?)').run('ed25519_public', pair.publicKeyPem);
  db.prepare('INSERT OR REPLACE INTO platform_secrets (key, value) VALUES (?, ?)').run('ed25519_private', pair.privateKeyPem);
  return pair;
}

function seedInitialData() {
  const keys = getEd25519Keys();

  // 1. Platform Settings
  const settingsCount = (db.prepare('SELECT COUNT(*) as c FROM platform_settings').get() as { c: number }).c;
  if (settingsCount === 0) {
    const defaults: Array<[string, unknown, number]> = [
      ['company', {
        name: 'RESTAVO',
        legalName: 'ООО «РЕСТАВО ТЕХНОЛОГИИ»',
        inn: '7704512890',
        email: 'hello@restavo.ru',
        phone: '+7 (495) 128-40-90',
        telegramSupport: '@restavo_support',
        timezone: 'Europe/Moscow',
        currency: 'RUB',
      }, 1],
      ['billing', {
        defaultStartMode: 'on_publish',
        defaultGraceDays: 5,
        defaultEnforcementMode: 'orders_disabled',
        prorationRule: 'remaining_days',
        reminderDays: [14, 7, 3, 1, -1, -3],
        providers: [
          { code: 'yookassa', name: 'ЮKassa (Карты РФ, СБП, SberPay)', enabled: true, minAmount: 500, maxAmount: 500000, feePercent: 2.8, order: 1 },
          { code: 'tbank', name: 'Т-Банк Эквайринг (Карты, T-Pay, СБП)', enabled: true, minAmount: 500, maxAmount: 500000, feePercent: 2.49, order: 2 },
          { code: 'invoice', name: 'Безналичный счёт для юрлиц и ИП', enabled: true, minAmount: 3000, maxAmount: 1000000, feePercent: 0, order: 3 },
        ],
      }, 1],
      ['telegram_bot', {
        botUsername: '@restavo_cabinet_bot',
        welcomeMessage: 'Добро пожаловать в сервисный бот RESTAVO. Привяжите аккаунт из личного кабинета, чтобы отслеживать этапы запуска, продлевать подписки и получать уведомления.',
        menuButtons: ['Мои сайты', 'Статус запуска', 'Подписки и оплата', 'Поддержка'],
        adminGroupName: 'RESTAVO Ops & Billing Alerts',
        adminGroupEnabled: true,
      }, 0],
      ['registration', {
        allowPublicRegistration: true,
        requirePhone: true,
        requireCompanyName: false,
        requireTelegram: false,
        maintenanceMode: false,
        maintenanceBanner: '',
      }, 1],
      ['onboarding_schema', [
        { key: 'venue_name', label: 'Название заведения', type: 'text', required: true, hint: 'Как будет отображаться в шапке сайта и чеках' },
        { key: 'venue_type', label: 'Формат заведения', type: 'select', required: true, options: ['Суши-бар / Японская кухня', 'Пиццерия', 'Ресторан доставки', 'Кафе / Кофейня', 'Бургерная', 'Dark Kitchen'], hint: '' },
        { key: 'contact_phone', label: 'Телефон приёма заказов', type: 'text', required: true, hint: 'Отображается на сайте для гостей' },
        { key: 'addresses', label: 'Адреса точек и самовывоза', type: 'textarea', required: true, hint: 'Укажите город, улицу и дом каждой точки' },
        { key: 'work_hours', label: 'График работы', type: 'text', required: true, hint: 'Например: Ежедневно с 10:00 до 23:00' },
        { key: 'delivery_terms', label: 'Условия и зоны доставки', type: 'textarea', required: true, hint: 'Минимальная сумма, стоимость доставки, порог бесплатной доставки' },
        { key: 'pickup_terms', label: 'Условия самовывоза и скидка', type: 'text', required: false, hint: 'Например: скидка 10% при самовывозе' },
        { key: 'payment_methods', label: 'Способы оплаты для гостей', type: 'text', required: true, hint: 'Онлайн-оплата, картой курьеру, наличные' },
        { key: 'brand_colors', label: 'Фирменные цвета (HEX)', type: 'text', required: false, hint: 'Например: #D92D20 и #18181B' },
        { key: 'logo_url', label: 'Ссылка на логотип и брендбук', type: 'text', required: false, hint: 'Яндекс.Диск / Google Drive / прямая ссылка на SVG/PNG' },
        { key: 'menu_url', label: 'Ссылка на меню, фото блюд и категории', type: 'text', required: true, hint: 'Таблица Excel/Google Sheets, PDF или архив фотографий' },
        { key: 'existing_domain', label: 'Существующий домен (если есть)', type: 'text', required: false, hint: 'Например: sushi-house.ru' },
        { key: 'desired_domain', label: 'Желаемый домен (если нужно зарегистрировать)', type: 'text', required: false, hint: 'Укажите 2-3 варианта' },
        { key: 'social_links', label: 'Ссылки на Telegram, VK и соцсети', type: 'textarea', required: false, hint: 'По одной ссылке на строку' },
        { key: 'design_wishes', label: 'Пожелания к оформлению и комментарии', type: 'textarea', required: false, hint: 'Любые детали по акциям, баннерам и структуре' },
      ], 1],
    ];
    const stmt = db.prepare('INSERT INTO platform_settings (key, value_json, is_public) VALUES (?, ?, ?)');
    for (const [k, v, pub] of defaults) {
      stmt.run(k, JSON.stringify(v), pub);
    }
  }

  // 2. Products
  const prodCount = (db.prepare('SELECT COUNT(*) as c FROM products').get() as { c: number }).c;
  if (prodCount === 0) {
    const insertProd = db.prepare(`
      INSERT INTO products (code, name, subtitle, description, status, image_url, features_json, sort_order)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `);
    insertProd.run(
      'restavo_site',
      'RESTAVO Site',
      'Выделенный сайт доставки еды и самовывоза',
      'Полноценный интернет-магазин ресторана на базе проверенного ядра Rice-Roll (Node.js / Next.js). Разворачивается на отдельном сервере с собственной базой данных, вашим доменом, фирменным стилем и автономной административной панелью заведения.',
      'active',
      '/src/assets/images/restavo_site_preview_1796092818212.jpg',
      JSON.stringify([
        'Отдельный сервер, независимая база данных и собственный домен',
        'Каталог блюд с категориями, весом, описанием, модификаторами и стоп-листом',
        'Корзина, оформление доставки и самовывоза с расчётом зоны и времени',
        'Промокоды, акции и адаптивная мобильная витрина',
        'Собственная административная панель ресторана для управления заказами и меню',
        'Техническое обслуживание, резервное копирование и плановые обновления',
      ]),
      1
    );
    insertProd.run(
      'restavo_mini',
      'RESTAVO Mini',
      'Telegram Mini App на общей базе вашего сайта',
      'Дополнительный канал продаж прямо внутри Telegram. Гости открывают меню, собирают корзину и оформляют заказ без перехода в браузер. Использует единую базу данных, цены, меню, заказы и админ-панель вашего RESTAVO Site.',
      'active',
      '/src/assets/images/restavo_mini_telegram_1796092820165.jpg',
      JSON.stringify([
        'Единый каталог, цены и остатки с основным сайтом — без двойного ведения меню',
        'Заказы попадают в ту же административную панель ресторана',
        'Мгновенный запуск из Telegram-бота и канала заведения без установки приложений',
        'Подключается и продлевается как отдельный модуль к действующему RESTAVO Site',
      ]),
      2
    );
  }

  // 3. Plans
  const planCount = (db.prepare('SELECT COUNT(*) as c FROM plans').get() as { c: number }).c;
  if (planCount === 0) {
    const insertPlan = db.prepare(`
      INSERT INTO plans (product_code, code, name, target_audience, description, monthly_price, setup_fee, currency, trial_days, period_discounts_json, features_json, limits_json, is_visible, is_purchasable, sort_order)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    insertPlan.run(
      'restavo_site',
      'start',
      'Старт',
      'Для одного кафе, пиццерии или суши-бара',
      'Выделенный сайт доставки и самовывоза с индивидуальным оформлением, SSL и регулярным техобслуживанием.',
      5900,
      4900,
      'RUB',
      0,
      JSON.stringify({ '1': 0, '3': 5, '6': 10, '12': 20 }),
      JSON.stringify([
        'Отдельный сервер и изолированная база данных',
        'Индивидуальная настройка цветов и логотипа',
        '0% комиссии с заказов ресторана',
        'Ежедневное резервное копирование и мониторинг SSL',
        'Поддержка в личном кабинете и Telegram',
      ]),
      JSON.stringify({ locations: '1 точка выдачи', menuItems: 'Без ограничений', sslAndBackups: 'Включено' }),
      1,
      1,
      1
    );
    insertPlan.run(
      'restavo_site',
      'business',
      'Бизнес',
      'Для активных служб доставки и заведений с высоким чеком',
      'Расширенная инфраструктура, приоритетный запуск, подключение онлайн-оплаты и готовность к RESTAVO Mini.',
      9900,
      0,
      'RUB',
      0,
      JSON.stringify({ '1': 0, '3': 7, '6': 12, '12': 22 }),
      JSON.stringify([
        'Всё из тарифа «Старт» + бесплатный первичный запуск',
        'Повышенные ресурсы выделенного VPS-сервера',
        'Настройка онлайн-эквайринга и зон доставки',
        'Приоритетная техническая поддержка и обновления',
        'Готовая интеграция модуля RESTAVO Mini (Telegram)',
      ]),
      JSON.stringify({ locations: 'До 3 точек', menuItems: 'Без ограничений', sslAndBackups: 'Приоритет' }),
      1,
      1,
      2
    );
    insertPlan.run(
      'restavo_site',
      'network',
      'Сеть',
      'Для ресторанных групп и мультибрендовых кухонь',
      'Выделенная производительность, персональный менеджер запуска и индивидуальные условия сопровождения.',
      16900,
      0,
      'RUB',
      0,
      JSON.stringify({ '1': 0, '3': 10, '6': 15, '12': 25 }),
      JSON.stringify([
        'Всё из тарифа «Бизнес» + выделенный менеджер',
        'Несколько филиалов и расширенные зоны доставки',
        'RESTAVO Mini (Telegram Mini App) включён со скидкой',
        'Индивидуальное согласование обновлений и SLA',
        'Закрывающие документы для юрлиц по ЭДО',
      ]),
      JSON.stringify({ locations: 'До 10 точек', menuItems: 'Без ограничений', sslAndBackups: 'Выделенный SLA' }),
      1,
      1,
      3
    );
  }

  // 4. Addons
  const addonCount = (db.prepare('SELECT COUNT(*) as c FROM addons').get() as { c: number }).c;
  if (addonCount === 0) {
    const insertAddon = db.prepare(`
      INSERT INTO addons (code, name, description, billing_type, price, requires_product_code, activation_mode, status, sort_order)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    insertAddon.run(
      'restavo_mini',
      'RESTAVO Mini (Telegram Mini App)',
      'Полноценное меню и приём заказов внутри Telegram на общей базе вашего сайта RESTAVO Site.',
      'recurring',
      2900,
      'restavo_site',
      'manual',
      'active',
      1
    );
    insertAddon.run(
      'menu_import',
      'Наполнение и перенос меню под ключ',
      'Разовая загрузка позиций, категорий, описаний, цен и оптимизация фотографий блюд перед запуском.',
      'one_time',
      4500,
      'restavo_site',
      'manual',
      'active',
      2
    );
    insertAddon.run(
      'domain_setup',
      'Регистрация и настройка домена + DNS',
      'Подбор домена в зоне .ru / .рф, выпуск SSL-сертификата и настройка почтовых записей.',
      'one_time',
      1900,
      'restavo_site',
      'manual',
      'active',
      3
    );
  }

  // 5. Promocodes
  const promoCount = (db.prepare('SELECT COUNT(*) as c FROM promocodes').get() as { c: number }).c;
  if (promoCount === 0) {
    db.prepare(`
      INSERT INTO promocodes (code, discount_type, discount_value, max_uses, used_count, is_active, expires_at)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `).run('RESTAVO15', 'percent', 15, 200, 3, 1, '2027-12-31');
    db.prepare(`
      INSERT INTO promocodes (code, discount_type, discount_value, max_uses, used_count, is_active, expires_at)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `).run('LAUNCH2000', 'fixed', 2000, 50, 1, 1, '2027-06-30');
  }

  // 6. Launch Stages (all 13 from spec §12)
  const stageCount = (db.prepare('SELECT COUNT(*) as c FROM launch_stages').get() as { c: number }).c;
  if (stageCount === 0) {
    const stages: Array<[string, string, string, string, string, number, number]> = [
      ['awaiting_payment', 'Ожидает оплаты', 'Заказ оформлен, ожидается подтверждение платежа.', '#817A90', 'wallet', 5, 1],
      ['paid', 'Оплачено', 'Оплата подтверждена. Доступна анкета подключения.', '#7047EB', 'check', 15, 2],
      ['awaiting_onboarding', 'Ожидает заполнения анкеты', 'Заполните анкету заведения для старта настройки.', '#D97706', 'document', 20, 3],
      ['awaiting_materials', 'Ожидает материалов', 'Требуются логотип, фотографии блюд или меню.', '#D97706', 'inbox', 30, 4],
      ['in_development', 'В разработке', 'Разворачиваем выделенный сервер и ядро сайта.', '#7047EB', 'code', 50, 5],
      ['configuring', 'На этапе настройки', 'Настраиваем домен, фирменный стиль, зоны доставки и оплату.', '#7047EB', 'settings', 65, 6],
      ['testing', 'На тестировании', 'Проверяем оформление заказов, SSL и мобильную адаптацию.', '#0284C7', 'shield', 78, 7],
      ['review', 'На согласовании', 'Демо-версия готова. Проверьте сайт и подтвердите публикацию.', '#9B7BFF', 'eye', 88, 8],
      ['revisions', 'Требуются исправления', 'Вносим правки по вашим комментариям.', '#D97706', 'pen', 82, 9],
      ['ready_to_publish', 'Готов к публикации', 'Согласовано. Выполняем переключение домена.', '#16A34A', 'rocket', 95, 10],
      ['published', 'Опубликован', 'Сайт работает в штатном режиме и принимает заказы.', '#16A34A', 'globe', 100, 11],
      ['suspended', 'Приостановлен', 'Работа сайта временно приостановлена.', '#DC2626', 'pause', 100, 12],
      ['archived', 'Архивирован', 'Проект перенесён в архив с сохранением резервной копии.', '#64748B', 'archive', 100, 13],
    ];
    const ins = db.prepare(`
      INSERT INTO launch_stages (code, name, description, color, icon, progress_percent, sort_order)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `);
    for (const s of stages) ins.run(...s);
  }

  // 7. CMS Sections (Corporate Landing — strictly honest, no fake testimonials or vanity stats)
  const cmsCount = (db.prepare('SELECT COUNT(*) as c FROM cms_sections').get() as { c: number }).c;
  if (cmsCount === 0) {
    const sections = [
      {
        key: 'hero',
        type: 'hero',
        title: 'Первый экран',
        navLabel: '',
        order: 1,
        content: {
          kicker: 'Платформа доставки для ресторанов и кафе',
          headline: 'Собственный сайт доставки еды на выделенном сервере по подписке',
          subheadline: 'Запускайте прямые заказы без комиссий агрегаторов. Каждый ресторан получает независимый сервер, собственную базу данных, индивидуальное оформление и единое сопровождение через RESTAVO.',
          primaryCtaLabel: 'Подобрать тариф',
          primaryCtaHref: '#pricing',
          secondaryCtaLabel: 'Оставить заявку',
          secondaryCtaHref: '#lead-form',
          imageUrl: '/src/assets/images/restavo_hero_showcase_1796092818311.jpg',
          highlights: [
            { label: 'Комиссия с заказов', value: '0%' },
            { label: 'Инфраструктура', value: 'Отдельный сервер и БД' },
            { label: 'Срок запуска', value: 'Под ключ по этапам' },
            { label: 'Старт подписки', value: 'С момента публикации' },
          ],
        },
      },
      {
        key: 'products',
        type: 'products',
        title: 'Продукты RESTAVO',
        navLabel: 'Продукты',
        order: 2,
        content: {
          heading: 'Два канала прямых продаж на единой базе ресторана',
          subheading: 'Основной сайт доставки и дополнительный Telegram Mini App синхронизируются с одной базой меню, цен и заказов — без двойной ручной работы.',
        },
      },
      {
        key: 'architecture',
        type: 'architecture',
        title: 'Как устроен запуск и инфраструктура',
        navLabel: 'Как работает',
        order: 3,
        content: {
          heading: 'Независимый сервер для каждого заведения, централизованный контроль для вас',
          subheading: 'Мы не размещаем десятки ресторанов в одной перегруженной таблице. Вы получаете автономный проект и прозрачный контроль каждого этапа запуска в личном кабинете.',
          steps: [
            { num: '01', title: 'Выбор тарифа и оплата', desc: 'Подберите тариф, период и модули. Сразу после оплаты в кабинете открывается карточка вашего сайта.' },
            { num: '02', title: 'Анкета и материалы заведения', desc: 'Заполните данные о меню, зонах доставки и фирменных цветах с возможностью сохранить черновик.' },
            { num: '03', title: 'Развёртывание и согласование', desc: 'Мы разворачиваем отдельный сервер, настраиваем домен, SSL и передаём демо-ссылку на проверку.' },
            { num: '04', title: 'Публикация и сопровождение', desc: 'Отсчёт подписки начинается с публикации сайта. Вы получаете мониторинг, бэкапы и поддержку.' },
          ],
        },
      },
      {
        key: 'pricing',
        type: 'pricing',
        title: 'Тарифы и модули',
        navLabel: 'Тарифы',
        order: 4,
        content: {
          heading: 'Прозрачная подписка без скрытых процентов с оборота',
          subheading: 'Оплачивайте фиксированную подписку за период и подключайте дополнительные услуги только тогда, когда они действительно нужны.',
        },
      },
      {
        key: 'faq',
        type: 'faq',
        title: 'Частые вопросы',
        navLabel: 'Вопросы',
        order: 5,
        content: {
          heading: 'Ответы на ключевые вопросы владельцев заведений',
          items: [
            { q: 'Когда начинается отсчёт оплаченного периода подписки?', a: 'По умолчанию оплаченный период начинает действовать с момента публикации готового сайта, а не с даты первичной оплаты, чтобы вы не теряли оплаченные дни на этапе подготовки.' },
            { q: 'Кому принадлежит домен и база данных ресторана?', a: 'Каждый сайт разворачивается на отдельном сервере с собственной изолированной базой данных и привязывается к вашему домену. При просрочке подписки данные клиентов никогда не удаляются автоматически.' },
            { q: 'Как работает RESTAVO Mini в Telegram?', a: 'RESTAVO Mini подключается к вашему действующему RESTAVO Site и использует его общую базу блюд, цен, модификаторов и админ-панель. Вам не нужно вести два разных каталога.' },
            { q: 'Что произойдёт при досрочном продлении подписки?', a: 'Все оставшиеся оплаченные дни сохраняются и суммируются с новым оплаченным периодом.' },
            { q: 'Как осуществляется оплата для ИП и ООО?', a: 'Доступна онлайн-оплата через ЮKassa и Т-Банк (банковские карты, СБП), а также выставление безналичного счёта с закрывающими документами.' },
          ],
        },
      },
      {
        key: 'lead-form',
        type: 'lead_form',
        title: 'Заявка на подключение',
        navLabel: 'Связаться',
        order: 6,
        content: {
          heading: 'Обсудим запуск доставки для вашего заведения',
          subheading: 'Оставьте контакты — подготовим расчёт запуска, покажем живой функционал витрины и ответим на технические вопросы.',
          submitLabel: 'Отправить заявку',
        },
      },
    ];
    const ins = db.prepare(`
      INSERT INTO cms_sections (page_slug, section_key, section_type, title, nav_label, is_visible, sort_order, draft_json, published_json)
      VALUES ('home', ?, ?, ?, ?, 1, ?, ?, ?)
    `);
    for (const s of sections) {
      const json = JSON.stringify(s.content);
      ins.run(s.key, s.type, s.title, s.navLabel, s.order, json, json);
    }
    db.prepare('INSERT INTO cms_revisions (note, snapshot_json) VALUES (?, ?)').run(
      'Первичная публикация лендинга RESTAVO',
      JSON.stringify(sections)
    );
  }

  // 8. Theme Configs (Multi-level cascade: global + zones)
  const themeCount = (db.prepare('SELECT COUNT(*) as c FROM theme_configs').get() as { c: number }).c;
  const defaultCrispLight = {
    primary: '#7047EB',
    accent: '#8B65F5',
    pageBg: '#F6F7FB',
    sectionBg: '#EEF0F7',
    cardBg: '#FFFFFF',
    headingText: '#14121F',
    bodyText: '#2D2A3E',
    mutedText: '#625E75',
    borderColor: '#E2E4EE',
    buttonBg: '#7047EB',
    buttonText: '#FFFFFF',
    headerBg: '#FFFFFF',
    footerBg: '#14121F',
    radiusMd: '14px',
    fontHeading: 'Onest',
    fontBody: 'Onest',
    animationsEnabled: true,
    animationDurationMs: 200,
    autoContrastGuard: false,
  };

  if (themeCount > 0) {
    const existingGlobal = db.prepare("SELECT light_tokens_json FROM theme_configs WHERE scope = 'global'").get() as
      | { light_tokens_json: string }
      | undefined;
    if (existingGlobal?.light_tokens_json) {
      try {
        const parsed = JSON.parse(existingGlobal.light_tokens_json);
        if (parsed.pageBg === '#F9F7FF' && parsed.borderColor === '#E6E0F5') {
          db.prepare("UPDATE theme_configs SET light_tokens_json = ?, updated_at = datetime('now') WHERE scope = 'global'").run(
            JSON.stringify({ ...parsed, ...defaultCrispLight })
          );
        }
      } catch {
        // ignore malformed JSON
      }
    }
  }

  if (themeCount === 0) {
    const globalLight = { ...defaultCrispLight };
    const globalDark = {
      primary: '#7047EB',
      accent: '#9B7BFF',
      pageBg: '#090710',
      sectionBg: '#100C1B',
      cardBg: '#161124',
      headingText: '#FFFFFF',
      bodyText: '#E7E2F7',
      mutedText: '#9B93B4',
      borderColor: '#2A2242',
      buttonBg: '#7047EB',
      buttonText: '#FFFFFF',
      headerBg: '#090710',
      footerBg: '#06050B',
      radiusMd: '14px',
      fontHeading: 'Onest',
      fontBody: 'Onest',
      animationsEnabled: true,
      animationDurationMs: 200,
      autoContrastGuard: false,
    };
    const insTheme = db.prepare('INSERT INTO theme_configs (scope, light_tokens_json, dark_tokens_json) VALUES (?, ?, ?)');
    insTheme.run('global', JSON.stringify(globalLight), JSON.stringify(globalDark));
    insTheme.run('landing', '{}', '{}');
    insTheme.run('portal', '{}', '{}');
    insTheme.run('admin', '{}', '{}');
    insTheme.run('section:hero', '{}', '{}');
    insTheme.run('section:pricing', '{}', '{}');

    db.prepare('INSERT INTO theme_history (label, snapshot_json) VALUES (?, ?)').run(
      'Фирменная палитра RESTAVO (по умолчанию)',
      JSON.stringify({ global: { light: globalLight, dark: globalDark } })
    );
  }

  // 9. Notification Templates (Spec §19 & §20)
  const tplCount = (db.prepare('SELECT COUNT(*) as c FROM notification_templates').get() as { c: number }).c;
  if (tplCount === 0) {
    const templates = [
      {
        event_code: 'payment_succeeded',
        name: 'Успешная оплата заказа',
        description: 'Отправляется клиенту и в группу админов после серверного подтверждения платежа.',
        recipient_type: 'both',
        channels: ['telegram', 'email', 'in_app'],
        subject: 'Оплата заказа #{order_id} подтверждена',
        body: 'Здравствуйте, {customer_name}!\n\nПлатёж на сумму {payment_amount} по тарифу «{plan_name}» для сайта «{site_name}» успешно подтверждён.\nПодписка активна до {subscription_end}.',
        emojiId: '5368324170671202286',
        buttons: [{ label: 'Открыть личный кабинет', type: 'url', value: '{admin_url}' }],
        scheduleDays: [],
        variables: [
          { key: '{customer_name}', desc: 'Имя клиента', example: 'Алексей Смирнов' },
          { key: '{order_id}', desc: 'Номер заказа', example: 'RST-2026-104' },
          { key: '{payment_amount}', desc: 'Сумма платежа', example: '9 900 ₽' },
          { key: '{plan_name}', desc: 'Название тарифа', example: 'Бизнес' },
          { key: '{site_name}', desc: 'Название сайта', example: 'Суши Мастер' },
          { key: '{subscription_end}', desc: 'Дата окончания подписки', example: '15.01.2027' },
          { key: '{admin_url}', desc: 'Ссылка на кабинет', example: 'https://restavo.ru/portal' },
        ],
      },
      {
        event_code: 'stage_changed',
        name: 'Изменение этапа запуска сайта',
        description: 'Уведомление владельцу заведения о переходе на новый этап разработки или согласования.',
        recipient_type: 'client',
        channels: ['telegram', 'web_push', 'in_app', 'email'],
        subject: 'Обновлён статус сайта {site_name}: {site_status}',
        body: 'По сайту «{site_name}» установлен этап: {site_status}.\nПроверьте детали и комментарии команды в личном кабинете.',
        emojiId: '5447644880824181073',
        buttons: [{ label: 'Перейти к сайту', type: 'url', value: '{site_url}' }],
        scheduleDays: [],
        variables: [
          { key: '{customer_name}', desc: 'Имя клиента', example: 'Алексей Смирнов' },
          { key: '{site_name}', desc: 'Название сайта', example: 'Суши Мастер' },
          { key: '{site_status}', desc: 'Текущий этап запуска', example: 'На согласовании' },
          { key: '{site_url}', desc: 'Домен или демо-ссылка', example: 'https://demo.sushi-master.ru' },
        ],
      },
      {
        event_code: 'subscription_expiring',
        name: 'Напоминание о продлении подписки',
        description: 'Плановые напоминания клиенту до окончания оплаченного периода (настраиваемые интервалы).',
        recipient_type: 'client',
        channels: ['telegram', 'email', 'web_push', 'in_app'],
        subject: 'Подписка на {site_name} заканчивается через {days_remaining} дн.',
        body: 'Напоминаем, что подписка для сайта «{site_name}» ({plan_name}) заканчивается {subscription_end} (осталось {days_remaining} дн.).\nСумма продления: {renewal_price}.',
        emojiId: '5382194935057372936',
        buttons: [{ label: 'Продлить подписку', type: 'url', value: '{payment_url}' }],
        scheduleDays: [14, 7, 3, 1],
        variables: [
          { key: '{customer_name}', desc: 'Имя клиента', example: 'Мария Волкова' },
          { key: '{site_name}', desc: 'Название сайта', example: 'Пицца Печь' },
          { key: '{plan_name}', desc: 'Название тарифа', example: 'Старт' },
          { key: '{subscription_end}', desc: 'Дата окончания', example: '05.12.2026' },
          { key: '{days_remaining}', desc: 'Осталось дней', example: '3' },
          { key: '{renewal_price}', desc: 'Сумма продления', example: '5 900 ₽' },
          { key: '{payment_url}', desc: 'Ссылка на оплату', example: 'https://restavo.ru/portal/pay' },
        ],
      },
      {
        event_code: 'admin_subscription_overdue',
        name: 'Просрочка подписки (в Telegram-группу админов)',
        description: 'Подробное уведомление команде RESTAVO о неоплаченной подписке с контактами клиента.',
        recipient_type: 'admin_group',
        channels: ['telegram', 'in_app'],
        subject: 'Просрочка подписки: {site_name} ({days_overdue} дн.)',
        body: 'Просрочка подписки RESTAVO\nКлиент: {customer_name} (ID #{order_id})\nЗаведение: {company_name} / {site_name}\nДомен: {site_url}\nКонтакты: {customer_phone} · {customer_email} · {telegram_username}\nТариф: {plan_name} · К оплате: {renewal_price}\nДата окончания: {subscription_end} (просрочка {days_overdue} дн.)\nСтатус сайта: {site_status}',
        emojiId: '5420315771991497307',
        buttons: [
          { label: 'Карточка клиента', type: 'url', value: '{admin_url}' },
          { label: 'Связаться в Telegram', type: 'deep_link', value: 'https://t.me/{telegram_username}' },
        ],
        scheduleDays: [-1, -3, -5],
        variables: [
          { key: '{customer_name}', desc: 'Имя и фамилия клиента', example: 'Дмитрий Орлов' },
          { key: '{order_id}', desc: 'ID клиента', example: '3' },
          { key: '{company_name}', desc: 'Организация', example: 'ИП Орлов Д.А.' },
          { key: '{site_name}', desc: 'Название сайта', example: 'Токио Ролл' },
          { key: '{site_url}', desc: 'Домен сайта', example: 'tokioroll.ru' },
          { key: '{customer_phone}', desc: 'Телефон клиента', example: '+7 (926) 551-20-11' },
          { key: '{customer_email}', desc: 'Email клиента', example: 'orlov@tokioroll.ru' },
          { key: '{telegram_username}', desc: 'Telegram клиента', example: '@orlov_food' },
          { key: '{plan_name}', desc: 'Тариф', example: 'Бизнес' },
          { key: '{subscription_end}', desc: 'Дата окончания', example: '27.11.2026' },
          { key: '{days_overdue}', desc: 'Дней просрочки', example: '3' },
          { key: '{renewal_price}', desc: 'Сумма к оплате', example: '9 900 ₽' },
          { key: '{site_status}', desc: 'Состояние сайта и льготного периода', example: 'Льготный период (осталось 2 дн.)' },
          { key: '{admin_url}', desc: 'Ссылка в админку RESTAVO', example: 'https://restavo.ru/admin/clients/3' },
        ],
      },
      {
        event_code: 'server_incident',
        name: 'Инцидент мониторинга или SSL',
        description: 'Оповещение администраторов о недоступности сайта, потере heartbeat или истечении SSL.',
        recipient_type: 'admin_group',
        channels: ['telegram', 'in_app'],
        subject: 'Тревога мониторинга: {site_name}',
        body: 'Обнаружена проблема на экземпляре «{site_name}» ({site_url}).\nСостояние: {site_status}.\nПроверьте журнал мониторинга в панели RESTAVO.',
        emojiId: '5447644880824181073',
        buttons: [{ label: 'Открыть мониторинг', type: 'url', value: '{admin_url}' }],
        scheduleDays: [],
        variables: [
          { key: '{site_name}', desc: 'Название сайта', example: 'Неаполь Пицца' },
          { key: '{site_url}', desc: 'Домен', example: 'neapol-pizza.ru' },
          { key: '{site_status}', desc: 'Причина инцидента', example: 'Потеря связи heartbeat (>15 мин)' },
          { key: '{admin_url}', desc: 'Ссылка на мониторинг', example: 'https://restavo.ru/admin/monitoring' },
        ],
      },
    ];
    const insTpl = db.prepare(`
      INSERT INTO notification_templates
      (event_code, name, description, recipient_type, channels_json, subject, body, default_body, telegram_emoji_id, buttons_json, schedule_days_json, allowed_variables_json)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    for (const t of templates) {
      insTpl.run(
        t.event_code,
        t.name,
        t.description,
        t.recipient_type,
        JSON.stringify(t.channels),
        t.subject,
        t.body,
        t.body,
        t.emojiId,
        JSON.stringify(t.buttons),
        JSON.stringify(t.scheduleDays),
        JSON.stringify(t.variables)
      );
    }
  }

  // 10. Knowledge Base + Rice-Roll SDK Integration Guide
  const kbCount = (db.prepare('SELECT COUNT(*) as c FROM knowledge_articles').get() as { c: number }).c;
  if (kbCount === 0) {
    const insKb = db.prepare('INSERT INTO knowledge_articles (slug, category, title, content) VALUES (?, ?, ?, ?)');
    insKb.run(
      'launch-checklist',
      'Запуск сайта',
      'Что подготовить в анкете для быстрого запуска ресторана',
      'Подготовьте логотип в векторном формате (SVG/PNG), актуальное меню с ценами и весом блюд, условия минимальной суммы доставки по районам, график работы и данные для приёма онлайн-оплат. Черновик анкеты можно сохранять на любом шаге.'
    );
    insKb.run(
      'rice-roll-sdk',
      'Интеграция Rice-Roll',
      'Подключение независимого сервера Rice-Roll (Next.js) к RESTAVO',
      '1. Создайте одноразовый токен подключения в админ-панели RESTAVO.\n2. На сервере Rice-Roll задайте RESTAVO_CENTRAL_URL и RESTAVO_ENROLL_TOKEN, выполните POST /api/instances/register.\n3. Сохраните выданные instanceUid, instanceSecret и Ed25519 License Lease.\n4. Фоновый воркер Rice-Roll отправляет heartbeat каждые 10 минут на POST /api/instances/heartbeat и проверяет подпись лицензии локально, обеспечивая 72 часа автономной работы при недоступности центрального сервера.'
    );
    insKb.run(
      'restavo-mini-guide',
      'RESTAVO Mini',
      'Как подключить Telegram Mini App к действующему сайту',
      'RESTAVO Mini работает поверх существующей базы данных и API вашего сайта RESTAVO Site. После оплаты дополнения в личном кабинете создайте бота в @BotFather, передайте токен в анкету поддержки — мы подключим веб-приложение без дублирования меню.'
    );
  }

  // 11. Operational Workspace Records (for real SQL-based Admin Analytics, Monitoring & CRM)
  // Note: No fake admin password is seeded; admin is claimed via first-run setup or RESTAVO_ADMIN_PASSWORD env.
  const custCount = (db.prepare("SELECT COUNT(*) as c FROM users WHERE role = 'customer'").get() as { c: number }).c;
  if (custCount === 0) {
    const insUser = db.prepare(`
      INSERT INTO users (email, password_hash, role, first_name, last_name, phone, telegram_username, company_name, client_type, company_requisites)
      VALUES (?, ?, 'customer', ?, ?, ?, ?, ?, ?, ?)
    `);
    const u1 = insUser.run(
      'owner@neapol-pizza.ru',
      hashPassword('DemoClient2026!'),
      'Андрей',
      'Соколов',
      '+7 (916) 442-18-90',
      '@sokolov_neapol',
      'ИП Соколов А.В.',
      'ip',
      'ИНН 772904812345, р/с 40802810400001234567 в АО Т-Банк'
    ).lastInsertRowid as number;

    const u2 = insUser.run(
      'dir@tokioroll.ru',
      hashPassword('DemoClient2026!'),
      'Дмитрий',
      'Орлов',
      '+7 (926) 551-20-11',
      '@orlov_food',
      'ООО «Токио Групп»',
      'ooo',
      'ИНН 7708419920, КПП 770801001'
    ).lastInsertRowid as number;

    // Site 1: Published & Active with Online Instance + RESTAVO Mini
    const s1 = db.prepare(`
      INSERT INTO sites (user_id, name, venue_type, domain, admin_url, demo_url, stage_code, system_status, estimated_launch_date, demo_approval_status, published_at)
      VALUES (?, 'Неаполь Пицца', 'Пиццерия', 'neapol-pizza.ru', 'https://neapol-pizza.ru/admin', 'https://neapol-pizza.ru', 'published', 'active', '2026-10-12', 'approved', datetime('now', '-45 days'))
    `).run(u1).lastInsertRowid as number;

    // Site 2: In Review / Onboarding stage for same owner (demonstrating multi-site per client!)
    const s2 = db.prepare(`
      INSERT INTO sites (user_id, name, venue_type, domain, admin_url, demo_url, stage_code, system_status, estimated_launch_date, demo_approval_status)
      VALUES (?, 'Неаполь Паста Бар', 'Ресторан доставки', 'pasta.neapol-pizza.ru', '', 'https://staging.neapol-pasta.ru', 'review', 'active', '2026-12-08', 'pending')
    `).run(u1).lastInsertRowid as number;

    // Site 3: Grace Period (Overdue by 2 days -> triggers Admin Telegram Group overdue preview & billing alerts)
    const s3 = db.prepare(`
      INSERT INTO sites (user_id, name, venue_type, domain, admin_url, demo_url, stage_code, system_status, estimated_launch_date, demo_approval_status, published_at)
      VALUES (?, 'Токио Ролл', 'Суши-бар / Японская кухня', 'tokioroll.ru', 'https://tokioroll.ru/admin', 'https://tokioroll.ru', 'published', 'grace_period', '2026-09-01', 'approved', datetime('now', '-80 days'))
    `).run(u2).lastInsertRowid as number;

    // Onboarding forms
    db.prepare(`INSERT INTO onboarding_forms (site_id, status, data_json) VALUES (?, 'approved', ?)`).run(
      s1,
      JSON.stringify({
        venue_name: 'Неаполь Пицца',
        venue_type: 'Пиццерия',
        contact_phone: '+7 (495) 811-22-33',
        addresses: 'Москва, ул. Покровка, 28',
        work_hours: 'Ежедневно 11:00–23:30',
        delivery_terms: 'Бесплатная доставка от 1500 ₽, до 1500 ₽ — 250 ₽',
        payment_methods: 'Онлайн картой, СБП, курьеру',
        brand_colors: '#C83E2B, #1D1B1A',
        existing_domain: 'neapol-pizza.ru',
      })
    );
    db.prepare(`INSERT INTO onboarding_forms (site_id, status, data_json) VALUES (?, 'submitted', ?)`).run(
      s2,
      JSON.stringify({
        venue_name: 'Неаполь Паста Бар',
        venue_type: 'Ресторан доставки',
        contact_phone: '+7 (495) 811-22-44',
        addresses: 'Москва, ул. Маросейка, 12',
        work_hours: '11:00–23:00',
        delivery_terms: 'От 1800 ₽ бесплатно',
        payment_methods: 'ЮKassa, СБП',
      })
    );
    db.prepare(`INSERT INTO onboarding_forms (site_id, status, data_json) VALUES (?, 'approved', ?)`).run(
      s3,
      JSON.stringify({ venue_name: 'Токио Ролл', venue_type: 'Суши-бар / Японская кухня', existing_domain: 'tokioroll.ru' })
    );

    // Stage History
    db.prepare(`INSERT INTO site_stage_history (site_id, stage_code, comment) VALUES (?, 'paid', 'Оплата тарифа Бизнес подтверждена')`).run(s1);
    db.prepare(`INSERT INTO site_stage_history (site_id, stage_code, comment) VALUES (?, 'published', 'Выделенный сервер подключён, домен и SSL активны')`).run(s1);
    db.prepare(`INSERT INTO site_stage_history (site_id, stage_code, comment, demo_url) VALUES (?, 'review', 'Собрана демо-версия меню и корзины, ждём согласования', 'https://staging.neapol-pasta.ru')`).run(s2);

    // Subscriptions
    const end1 = new Date(Date.now() + 24 * 86400_000).toISOString();
    const end2 = new Date(Date.now() + 30 * 86400_000).toISOString();
    const end3 = new Date(Date.now() - 2 * 86400_000).toISOString();

    db.prepare(`
      INSERT INTO subscriptions (site_id, user_id, plan_code, status, start_mode, period_months, monthly_price, grace_days, enforcement_mode, addons_json, starts_at, ends_at)
      VALUES (?, ?, 'business', 'active', 'on_publish', 3, 9900, 5, 'orders_disabled', '["restavo_mini"]', datetime('now', '-66 days'), ?)
    `).run(s1, u1, end1);

    db.prepare(`
      INSERT INTO subscriptions (site_id, user_id, plan_code, status, start_mode, period_months, monthly_price, grace_days, enforcement_mode, addons_json, starts_at, ends_at)
      VALUES (?, ?, 'start', 'active', 'on_publish', 1, 5900, 5, 'owner_banner', '[]', datetime('now'), ?)
    `).run(s2, u1, end2);

    db.prepare(`
      INSERT INTO subscriptions (site_id, user_id, plan_code, status, start_mode, period_months, monthly_price, grace_days, enforcement_mode, addons_json, starts_at, ends_at)
      VALUES (?, ?, 'business', 'grace_period', 'on_publish', 1, 9900, 5, 'orders_disabled', '["restavo_mini"]', datetime('now', '-32 days'), ?)
    `).run(s3, u2, end3);

    // Orders & Real Payments (drives Financial Analytics SQL aggregations)
    const o1 = db.prepare(`
      INSERT INTO orders (order_number, user_id, site_id, order_type, plan_code, period_months, addons_json, subtotal, discount_amount, total_amount, status, created_at)
      VALUES ('RST-2026-101', ?, ?, 'initial', 'business', 3, '["restavo_mini"]', 38400, 2688, 35712, 'paid', datetime('now', '-45 days'))
    `).run(u1, s1).lastInsertRowid as number;
    db.prepare(`
      INSERT INTO payments (order_id, user_id, provider, external_id, idempotency_key, amount, provider_fee, status, confirmed_at, created_at)
      VALUES (?, ?, 'yookassa', 'yk_2e940a11', 'idem_101', 35712, 1000, 'succeeded', datetime('now', '-45 days'), datetime('now', '-45 days'))
    `).run(o1, u1);

    const o2 = db.prepare(`
      INSERT INTO orders (order_number, user_id, site_id, order_type, plan_code, period_months, addons_json, subtotal, discount_amount, total_amount, status, created_at)
      VALUES ('RST-2026-102', ?, ?, 'initial', 'start', 1, '[]', 10800, 0, 10800, 'paid', datetime('now', '-6 days'))
    `).run(u1, s2).lastInsertRowid as number;
    db.prepare(`
      INSERT INTO payments (order_id, user_id, provider, external_id, idempotency_key, amount, provider_fee, status, confirmed_at, created_at)
      VALUES (?, ?, 'tbank', 'tb_8831024', 'idem_102', 10800, 269, 'succeeded', datetime('now', '-6 days'), datetime('now', '-6 days'))
    `).run(o2, u1);

    const o3 = db.prepare(`
      INSERT INTO orders (order_number, user_id, site_id, order_type, plan_code, period_months, addons_json, subtotal, discount_amount, total_amount, status, created_at)
      VALUES ('RST-2026-103', ?, ?, 'renewal', 'business', 1, '["restavo_mini"]', 12800, 0, 12800, 'paid', datetime('now', '-32 days'))
    `).run(u2, s3).lastInsertRowid as number;
    db.prepare(`
      INSERT INTO payments (order_id, user_id, provider, external_id, idempotency_key, amount, provider_fee, status, confirmed_at, created_at)
      VALUES (?, ?, 'invoice', 'inv_2026_034', 'idem_103', 12800, 0, 'succeeded', datetime('now', '-32 days'), datetime('now', '-32 days'))
    `).run(o3, u2);

    // Real VPS & Domain Expenses per client site (for P&L Profitability)
    db.prepare(`INSERT INTO client_expenses (site_id, category, title, monthly_cost, renewal_date, notes) VALUES (?, 'vps', 'Выделенный VPS 2 vCPU / 4 GB (Selectel)', 1450, '2026-12-15', 'Сервер neapol-pizza.ru')`).run(s1);
    db.prepare(`INSERT INTO client_expenses (site_id, category, title, monthly_cost, renewal_date, notes) VALUES (?, 'domain', 'Продление домена .ru (амортизация/мес)', 80, '2027-10-01', 'REG.RU')`).run(s1);
    db.prepare(`INSERT INTO client_expenses (site_id, category, title, monthly_cost, renewal_date, notes) VALUES (?, 'vps', 'Выделенный VPS 2 vCPU / 4 GB (Timeweb)', 1390, '2026-12-10', 'Сервер tokioroll.ru')`).run(s3);

    // Connected Rice-Roll Instances with real Ed25519 Signed Leases
    const lease1 = signLicenseLease({
      iss: 'restavo-central',
      instanceId: 'inst_neapol_01',
      siteId: s1,
      domain: 'neapol-pizza.ru',
      planCode: 'business',
      systemStatus: 'active',
      enforcementMode: 'orders_disabled',
      addons: ['restavo_mini'],
      subscriptionEndsAt: end1,
      issuedAt: new Date().toISOString(),
      offlineValidUntil: new Date(Date.now() + 72 * 3600_000).toISOString(),
    }, keys.privateKeyPem);

    const lease3 = signLicenseLease({
      iss: 'restavo-central',
      instanceId: 'inst_tokio_03',
      siteId: s3,
      domain: 'tokioroll.ru',
      planCode: 'business',
      systemStatus: 'grace_period',
      enforcementMode: 'orders_disabled',
      addons: ['restavo_mini'],
      subscriptionEndsAt: end3,
      issuedAt: new Date().toISOString(),
      offlineValidUntil: new Date(Date.now() + 72 * 3600_000).toISOString(),
    }, keys.privateKeyPem);

    db.prepare(`
      INSERT INTO site_instances (instance_uid, site_id, secret_hash, domain, admin_url, app_version, available_version, connectivity_status, response_time_ms, ssl_valid_days, domain_expires_at, cpu_percent, ram_percent, disk_free_gb, backup_status, last_backup_at, last_heartbeat_at, last_probe_at, last_lease_token, vps_renewal_date)
      VALUES ('inst_neapol_01', ?, 'seeded_hash_1', 'neapol-pizza.ru', 'https://neapol-pizza.ru/admin', '1.4.2', '1.4.2', 'online', 118, 74, '2027-10-01', 19, 44, 38.4, 'ok', datetime('now', '-4 hours'), datetime('now', '-2 minutes'), datetime('now', '-5 minutes'), ?, '2026-12-15')
    `).run(s1, lease1.token);

    db.prepare(`
      INSERT INTO site_instances (instance_uid, site_id, secret_hash, domain, admin_url, app_version, available_version, connectivity_status, response_time_ms, ssl_valid_days, domain_expires_at, cpu_percent, ram_percent, disk_free_gb, backup_status, last_backup_at, last_heartbeat_at, last_probe_at, last_lease_token, vps_renewal_date)
      VALUES ('inst_tokio_03', ?, 'seeded_hash_3', 'tokioroll.ru', 'https://tokioroll.ru/admin', '1.3.8', '1.4.2', 'online', 164, 12, '2027-02-18', 31, 62, 14.2, 'ok', datetime('now', '-6 hours'), datetime('now', '-4 minutes'), datetime('now', '-5 minutes'), ?, '2026-12-10')
    `).run(s3, lease3.token);

    // Maintenance log
    db.prepare(`INSERT INTO maintenance_logs (site_id, type, title, description, status, scheduled_for) VALUES (?, 'update', 'Обновление Rice-Roll 1.4.2', 'Ускорена загрузка фото каталога и обновлён SDK проверки лицензий.', 'completed', '2026-11-20')`).run(s1);
    db.prepare(`INSERT INTO maintenance_logs (site_id, type, title, description, status, scheduled_for) VALUES (?, 'maintenance', 'Продление SSL и обновление до 1.4.2', 'Плановое обновление ядра Rice-Roll после продления подписки.', 'scheduled', '2026-12-05')`).run(s3);

    // CRM Leads
    db.prepare(`
      INSERT INTO crm_leads (name, phone, email, telegram, venue_name, interested_products, comment, source, utm_json, status, next_contact_at, promised_payment_date, internal_notes)
      VALUES ('Елена Крылова', '+7 (903) 712-45-88', 'elena@bistro-baza.ru', '@krylova_bistro', 'Бистро База', 'RESTAVO Site + RESTAVO Mini', 'Нужен запуск доставки бургеров и пиццы к новому году, 2 точки.', 'landing', '{"utm_source":"yandex","utm_campaign":"delivery_site"}', 'payment_promised', '2026-12-02', '2026-12-03', 'Согласовали тариф Бизнес на 3 месяца, обещала оплатить счёт 3 декабря.')
    `).run();

    // Support Ticket
    const t1 = db.prepare(`
      INSERT INTO support_tickets (user_id, site_id, subject, category, priority, status)
      VALUES (?, ?, 'Добавить зону доставки «Басманный район»', 'technical', 'normal', 'in_progress')
    `).run(u1, s1).lastInsertRowid as number;
    db.prepare(`
      INSERT INTO ticket_messages (ticket_id, sender_id, sender_role, body, is_internal)
      VALUES (?, ?, 'customer', 'Добрый день! Подскажите, можем ли мы добавить новую зону доставки с бесплатным порогом от 2000 ₽?', 0)
    `).run(t1, u1);
  }

  // Always ensure blog tables are seeded idempotently (even on existing databases)
  seedBlogData(db);
}
