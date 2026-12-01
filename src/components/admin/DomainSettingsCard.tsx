import React, { useEffect, useMemo, useState } from 'react';
import {
  Alert,
  Button,
  SegmentedControl,
  Switch,
  TextInput,
} from '@mantine/core';
import { notifications } from '@mantine/notifications';
import {
  AltArrowDownBoldDuotoneIcon,
  AltArrowUpBoldDuotoneIcon,
  Book2BoldDuotoneIcon,
  CheckCircleBoldDuotoneIcon,
  CopyBoldDuotoneIcon,
  DangerTriangleBoldDuotoneIcon,
  GlobeBoldDuotoneIcon,
  LinkRoundBoldDuotoneIcon,
  RefreshBoldDuotoneIcon,
  Server2BoldDuotoneIcon,
  ShieldUserBoldDuotoneIcon,
  Shop2BoldDuotoneIcon,
} from '@solar-icons/react';
import { apiRequest } from '../../api';
import { DomainRoutingConfig, HostContext } from '../../types';
import {
  buildZoneUrl,
  getDomainConfig,
  normalizeDomainClient,
} from '../../utils/domainRouting';

interface DnsCheckItem {
  domain: string;
  role: 'landing' | 'blog' | 'portal' | 'admin';
  valid: boolean;
  status: 'ready' | 'pending' | 'invalid';
  records: string[];
  cname: string[];
  message: string;
}

interface DomainSettingsCardProps {
  settings: Record<string, any>;
  hostContext?: HostContext;
  onRefresh: () => Promise<void>;
  onPreviewZone?: (zone: 'landing' | 'blog' | 'portal' | 'admin') => void;
}

export function DomainSettingsCard({
  settings,
  hostContext,
  onRefresh,
  onPreviewZone,
}: DomainSettingsCardProps) {
  const initialCfg = useMemo(() => getDomainConfig(settings), [settings]);

  const [landingDomain, setLandingDomain] = useState(initialCfg.landing_domain);
  const [blogDomain, setBlogDomain] = useState(initialCfg.blog_domain);
  const [portalDomain, setPortalDomain] = useState(initialCfg.portal_domain);
  const [adminDomain, setAdminDomain] = useState(initialCfg.admin_domain);
  const [protocol, setProtocol] = useState<'https' | 'http'>(initialCfg.protocol);
  const [strictRouting, setStrictRouting] = useState(initialCfg.strict_subdomain_routing);
  const [autoRewriteLinks, setAutoRewriteLinks] = useState(initialCfg.auto_rewrite_links);
  const [hideAdminOnLanding, setHideAdminOnLanding] = useState(initialCfg.hide_admin_link_on_landing);

  const [saving, setSaving] = useState(false);
  const [checkingDns, setCheckingDns] = useState(false);
  const [dnsResults, setDnsResults] = useState<DnsCheckItem[]>([]);
  const [showProxyGuide, setShowProxyGuide] = useState(false);
  const [proxyFormat, setProxyFormat] = useState<'nginx' | 'caddy'>('nginx');
  const [lastRewriteSummary, setLastRewriteSummary] = useState<string>('');

  useEffect(() => {
    setLandingDomain(initialCfg.landing_domain);
    setBlogDomain(initialCfg.blog_domain);
    setPortalDomain(initialCfg.portal_domain);
    setAdminDomain(initialCfg.admin_domain);
    setProtocol(initialCfg.protocol);
    setStrictRouting(initialCfg.strict_subdomain_routing);
    setAutoRewriteLinks(initialCfg.auto_rewrite_links);
    setHideAdminOnLanding(initialCfg.hide_admin_link_on_landing);
  }, [initialCfg]);

  const previewCfg: DomainRoutingConfig = useMemo(
    () => ({
      landing_domain: normalizeDomainClient(landingDomain) || 'example.com',
      blog_domain: normalizeDomainClient(blogDomain) || 'blog.example.com',
      portal_domain: normalizeDomainClient(portalDomain) || 'app.example.com',
      admin_domain: normalizeDomainClient(adminDomain) || 'admin.example.com',
      protocol,
      strict_subdomain_routing: strictRouting,
      auto_rewrite_links: autoRewriteLinks,
      hide_admin_link_on_landing: hideAdminOnLanding,
    }),
    [landingDomain, blogDomain, portalDomain, adminDomain, protocol, strictRouting, autoRewriteLinks, hideAdminOnLanding]
  );

  const hasUnsavedChanges =
    normalizeDomainClient(landingDomain) !== initialCfg.landing_domain ||
    normalizeDomainClient(blogDomain) !== initialCfg.blog_domain ||
    normalizeDomainClient(portalDomain) !== initialCfg.portal_domain ||
    normalizeDomainClient(adminDomain) !== initialCfg.admin_domain ||
    protocol !== initialCfg.protocol ||
    strictRouting !== initialCfg.strict_subdomain_routing ||
    autoRewriteLinks !== initialCfg.auto_rewrite_links ||
    hideAdminOnLanding !== initialCfg.hide_admin_link_on_landing;

  function autofillSubdomainsFromRoot() {
    const cleanRoot = normalizeDomainClient(landingDomain).replace(/^www\./, '');
    if (!cleanRoot || !cleanRoot.includes('.')) {
      notifications.show({
        title: 'Укажите основной домен',
        message: 'Введите корневой домен (например, restavo.ru), чтобы подставить поддомены.',
        color: 'yellow',
      });
      return;
    }
    setLandingDomain(cleanRoot);
    setBlogDomain(`blog.${cleanRoot}`);
    setPortalDomain(`app.${cleanRoot}`);
    setAdminDomain(`admin.${cleanRoot}`);
    notifications.show({
      title: 'Поддомены подставлены',
      message: `blog.${cleanRoot} (блог), app.${cleanRoot} (кабинет) и admin.${cleanRoot} (админка). Нажмите «Сохранить домены».`,
      color: 'blue',
      autoClose: 3400,
    });
  }

  async function handleSaveDomains() {
    setSaving(true);
    setLastRewriteSummary('');
    try {
      const res = await apiRequest<{
        ok: boolean;
        config: DomainRoutingConfig;
        rewriteStats: { cmsUpdated: number; templatesUpdated: number; articlesUpdated: number; totalReplaced: number };
      }>('/api/admin/domains', {
        method: 'PUT',
        body: {
          landing_domain: landingDomain,
          blog_domain: blogDomain,
          portal_domain: portalDomain,
          admin_domain: adminDomain,
          protocol,
          strict_subdomain_routing: strictRouting,
          auto_rewrite_links: autoRewriteLinks,
          hide_admin_link_on_landing: hideAdminOnLanding,
        },
      });

      const stats = res.rewriteStats;
      const summary =
        stats && stats.totalReplaced > 0
          ? `Актуализировано ссылок: ${stats.totalReplaced} (CMS: ${stats.cmsUpdated}, шаблоны уведомлений: ${stats.templatesUpdated}, статьи и блог: ${stats.articlesUpdated}).`
          : 'Все внешние и внутренние адреса синхронизированы с новыми поддоменами.';
      setLastRewriteSummary(summary);

      notifications.show({
        title: 'Домены и поддомены сохранены',
        message: summary,
        color: 'green',
      });
      await onRefresh();
    } catch (err: any) {
      notifications.show({
        title: 'Ошибка сохранения доменов',
        message: err.message || 'Проверьте корректность доменных имён',
        color: 'red',
      });
    } finally {
      setSaving(false);
    }
  }

  async function handleCheckDns() {
    setCheckingDns(true);
    try {
      const res = await apiRequest<{ ok: boolean; results: DnsCheckItem[] }>('/api/admin/domains/check', {
        method: 'POST',
        body: {
          landing_domain: landingDomain,
          blog_domain: blogDomain,
          portal_domain: portalDomain,
          admin_domain: adminDomain,
        },
      });
      setDnsResults(res.results || []);
      const total = (res.results || []).length || 4;
      const readyCount = (res.results || []).filter((r) => r.status === 'ready').length;
      notifications.show({
        title: 'DNS-проверка завершена',
        message: `Подтверждено записей: ${readyCount} из ${total}.`,
        color: readyCount === total ? 'green' : 'blue',
      });
    } catch (err: any) {
      notifications.show({
        title: 'Не удалось проверить DNS',
        message: err.message,
        color: 'red',
      });
    } finally {
      setCheckingDns(false);
    }
  }

  const proxyConfigText = useMemo(() => {
    const l = previewCfg.landing_domain;
    const b = previewCfg.blog_domain;
    const p = previewCfg.portal_domain;
    const a = previewCfg.admin_domain;
    if (proxyFormat === 'caddy') {
      return `${l}, www.${l}, ${b}, ${p}, ${a} {\n    reverse_proxy 127.0.0.1:3000 {\n        header_up Host {host}\n        header_up X-Forwarded-Host {host}\n        header_up X-Forwarded-Proto {scheme}\n    }\n}`;
    }
    return `server {\n    listen 80;\n    listen 443 ssl http2;\n    server_name ${l} www.${l} ${b} ${p} ${a};\n\n    location / {\n        proxy_pass http://127.0.0.1:3000;\n        proxy_http_version 1.1;\n        proxy_set_header Host $host;\n        proxy_set_header X-Forwarded-Host $host;\n        proxy_set_header X-Forwarded-Proto $scheme;\n        proxy_set_header X-Real-IP $remote_addr;\n        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;\n    }\n}`;
  }, [previewCfg, proxyFormat]);

  function copyProxyConfig() {
    navigator.clipboard?.writeText(proxyConfigText).then(() => {
      notifications.show({
        title: 'Конфигурация скопирована',
        message: `Конфиг ${proxyFormat.toUpperCase()} готов к вставке на сервер.`,
        color: 'green',
      });
    });
  }

  const zones: Array<{
    role: 'landing' | 'blog' | 'portal' | 'admin';
    title: string;
    subtitle: string;
    domain: string;
    setDomain: (v: string) => void;
    placeholder: string;
    icon: React.ReactNode;
    accent: string;
  }> = [
    {
      role: 'landing',
      title: 'Основной домен (Лендинг)',
      subtitle: 'Публичный сайт, тарифы и заявки',
      domain: landingDomain,
      setDomain: setLandingDomain,
      placeholder: 'example.com',
      icon: <GlobeBoldDuotoneIcon size={18} color="var(--restavo-primary)" />,
      accent: 'var(--restavo-primary)',
    },
    {
      role: 'blog',
      title: 'Блог и база знаний',
      subtitle: 'Статьи, гайды и инструкции запуска',
      domain: blogDomain,
      setDomain: setBlogDomain,
      placeholder: 'blog.example.com',
      icon: <Book2BoldDuotoneIcon size={18} color="#10B981" />,
      accent: '#10B981',
    },
    {
      role: 'portal',
      title: 'Кабинет пользователя',
      subtitle: 'Клиентская админка, сайты и оплата',
      domain: portalDomain,
      setDomain: setPortalDomain,
      placeholder: 'app.example.com',
      icon: <Shop2BoldDuotoneIcon size={18} color="#0EA5E9" />,
      accent: '#0EA5E9',
    },
    {
      role: 'admin',
      title: 'Главная админ-панель',
      subtitle: 'Управление платформой, CRM и финансами',
      domain: adminDomain,
      setDomain: setAdminDomain,
      placeholder: 'admin.example.com',
      icon: <ShieldUserBoldDuotoneIcon size={18} color="#8B5CF6" />,
      accent: '#8B5CF6',
    },
  ];

  return (
    <div className="restavo-surface p-4 sm:p-5 space-y-5">
      {/* Header */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <GlobeBoldDuotoneIcon size={20} color="var(--restavo-primary)" />
            <span className="text-base font-bold" style={{ color: 'var(--restavo-heading)' }}>
              Домены и разделение по поддоменам
            </span>
            <span
              className="text-[11px] font-semibold px-2 py-0.5 rounded-md border"
              style={{
                borderColor: hostContext?.isCustomDomainActive
                  ? 'rgba(34,197,94,0.35)'
                  : 'var(--restavo-border)',
                backgroundColor: hostContext?.isCustomDomainActive
                  ? 'rgba(34,197,94,0.12)'
                  : 'var(--restavo-section-bg)',
                color: hostContext?.isCustomDomainActive ? '#22C55E' : 'var(--restavo-muted)',
              }}
            >
              {hostContext?.isCustomDomainActive
                ? `Активен домен: ${hostContext.currentHost}`
                : 'Режим предпросмотра (единый хост)'}
            </span>
          </div>
          <div className="text-xs mt-1" style={{ color: 'var(--restavo-muted)' }}>
            Разнесите публичный лендинг, блог и базу знаний, личный кабинет клиентов и центральную админку по разным поддоменам. При изменении адресов все внешние и внутренние ссылки на сайте, в статьях, уведомлениях и мета-тегах обновляются автоматически.
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <Button
            size="xs"
            variant="default"
            leftSection={<LinkRoundBoldDuotoneIcon size={14} />}
            onClick={autofillSubdomainsFromRoot}
          >
            Подставить blog, app, admin
          </Button>
          <Button
            size="xs"
            variant="default"
            loading={checkingDns}
            leftSection={<RefreshBoldDuotoneIcon size={14} />}
            onClick={handleCheckDns}
          >
            Проверить DNS
          </Button>
          <Button
            size="xs"
            loading={saving}
            onClick={handleSaveDomains}
          >
            {hasUnsavedChanges ? 'Сохранить домены*' : 'Сохранить домены'}
          </Button>
        </div>
      </div>

      {/* 4 Subdomain Input Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 2xl:grid-cols-4 gap-3.5">
        {zones.map((z) => {
          const dnsItem = dnsResults.find((d) => d.role === z.role);
          const resolvedUrl = buildZoneUrl(previewCfg, z.role);
          return (
            <div
              key={z.role}
              className="rounded-xl border p-4 flex flex-col justify-between gap-3"
              style={{
                borderColor: 'var(--restavo-border)',
                backgroundColor: 'var(--restavo-section-bg)',
              }}
            >
              <div className="space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div
                      className="w-9 h-9 rounded-xl flex items-center justify-center shrink-0 border"
                      style={{
                        borderColor: 'var(--restavo-border)',
                        backgroundColor: 'var(--restavo-card-bg)',
                      }}
                    >
                      {z.icon}
                    </div>
                    <div className="min-w-0">
                      <div className="text-sm font-bold leading-tight truncate" style={{ color: 'var(--restavo-heading)' }}>
                        {z.title}
                      </div>
                      <div className="text-[11px] truncate mt-0.5" style={{ color: 'var(--restavo-muted)' }}>
                        {z.subtitle}
                      </div>
                    </div>
                  </div>
                </div>

                <TextInput
                  size="sm"
                  placeholder={z.placeholder}
                  value={z.domain}
                  onChange={(e) => z.setDomain(e.target.value)}
                  styles={{
                    input: {
                      fontFamily: 'ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace',
                      fontSize: '13px',
                    },
                  }}
                />
              </div>

              <div className="space-y-2 pt-2 border-t" style={{ borderColor: 'var(--restavo-border)' }}>
                <div className="flex items-center justify-between gap-2 text-[11px]">
                  <span className="truncate font-mono-num" style={{ color: 'var(--restavo-muted)' }}>
                    {resolvedUrl}
                  </span>
                  {onPreviewZone && (
                    <button
                      type="button"
                      onClick={() => onPreviewZone(z.role)}
                      className="text-[11px] font-semibold bg-transparent border-0 p-0 cursor-pointer shrink-0 hover:underline"
                      style={{ color: z.accent }}
                    >
                      Открыть →
                    </button>
                  )}
                </div>

                {dnsItem && (
                  <div
                    className="text-[11px] px-2.5 py-1.5 rounded-lg border flex items-start gap-1.5"
                    style={{
                      borderColor:
                        dnsItem.status === 'ready'
                          ? 'rgba(34,197,94,0.3)'
                          : dnsItem.status === 'invalid'
                          ? 'rgba(220,38,38,0.35)'
                          : 'rgba(217,119,6,0.35)',
                      backgroundColor:
                        dnsItem.status === 'ready'
                          ? 'rgba(34,197,94,0.08)'
                          : dnsItem.status === 'invalid'
                          ? 'rgba(220,38,38,0.08)'
                          : 'rgba(217,119,6,0.08)',
                      color:
                        dnsItem.status === 'ready'
                          ? '#22C55E'
                          : dnsItem.status === 'invalid'
                          ? '#EF4444'
                          : '#F59E0B',
                    }}
                  >
                    {dnsItem.status === 'ready' ? (
                      <CheckCircleBoldDuotoneIcon size={14} className="shrink-0 mt-0.5" />
                    ) : (
                      <DangerTriangleBoldDuotoneIcon size={14} className="shrink-0 mt-0.5" />
                    )}
                    <span className="leading-snug">{dnsItem.message}</span>
                  </div>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {/* Routing & Link Synchronization Policy */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-3.5">
        <div
          className="lg:col-span-8 rounded-xl border p-4 space-y-3"
          style={{ borderColor: 'var(--restavo-border)', backgroundColor: 'var(--restavo-section-bg)' }}
        >
          <Switch
            label="Строгое разделение зон по поддоменам"
            description="При заходе на подключённый домен каждая секция работает строго на своём поддомене, а API админки и кабинета изолируются по хосту."
            checked={strictRouting}
            onChange={(e) => setStrictRouting(e.target.checked)}
            color="brand"
          />
          <Switch
            label="Автоматически обновлять устаревшие ссылки при смене домена"
            description="Переписывает старые адреса (/portal, /admin и прошлый домен) в блоках CMS, шаблонах уведомлений, базе знаний и canonical-тегах."
            checked={autoRewriteLinks}
            onChange={(e) => setAutoRewriteLinks(e.target.checked)}
            color="brand"
          />
          <Switch
            label="Скрыть кнопку входа в админку на публичном лендинге"
            description={`Рекомендуется после подключения ${previewCfg.admin_domain}, чтобы гости сайта не видели ссылку на панель управления.`}
            checked={hideAdminOnLanding}
            onChange={(e) => setHideAdminOnLanding(e.target.checked)}
            color="brand"
          />
        </div>

        <div
          className="lg:col-span-4 rounded-xl border p-4 flex flex-col justify-between gap-3"
          style={{ borderColor: 'var(--restavo-border)', backgroundColor: 'var(--restavo-section-bg)' }}
        >
          <div className="space-y-2.5">
            <div className="text-xs font-bold" style={{ color: 'var(--restavo-heading)' }}>
              Протокол генерации ссылок
            </div>
            <SegmentedControl
              fullWidth
              size="xs"
              value={protocol}
              onChange={(v) => setProtocol(v as 'https' | 'http')}
              data={[
                { label: 'HTTPS (SSL)', value: 'https' },
                { label: 'HTTP', value: 'http' },
              ]}
            />
            <div className="text-[11px] leading-relaxed" style={{ color: 'var(--restavo-muted)' }}>
              Используется для переходов между лендингом, кабинетом и админкой, писем, Telegram-уведомлений и списка разрешённых CORS-доменов.
            </div>
          </div>

          <div
            className="text-[11px] p-2.5 rounded-lg border"
            style={{
              borderColor: 'var(--restavo-border)',
              backgroundColor: 'var(--restavo-card-bg)',
              color: 'var(--restavo-muted)',
            }}
          >
            В режиме предпросмотра переключение зон остаётся доступным внутри одного окна, чтобы вы не потеряли доступ к админке до настройки DNS.
          </div>
        </div>
      </div>

      {/* Warning about external links + Last rewrite result */}
      {lastRewriteSummary ? (
        <Alert color="green" icon={<CheckCircleBoldDuotoneIcon size={18} />}>
          {lastRewriteSummary}
        </Alert>
      ) : (
        <Alert color="violet" icon={<LinkRoundBoldDuotoneIcon size={18} />}>
          После смены доменов все внутренние ссылки (кнопки «Блог», «Кабинет», «Админка», «На сайт»), CORS-разрешения и canonical-теги мгновенно перестраиваются на новые поддомены. Внешние ссылки, размещённые на сторонних ресурсах (реклама, Telegram-каналы, соцсети), также стоит обновить на <strong className="font-mono-num">{buildZoneUrl(previewCfg, 'landing')}</strong>, <strong className="font-mono-num">{buildZoneUrl(previewCfg, 'blog')}</strong> и <strong className="font-mono-num">{buildZoneUrl(previewCfg, 'portal')}</strong>.
        </Alert>
      )}

      {/* Collapsible Reverse Proxy (Nginx / Caddy) Setup Helper */}
      <div
        className="rounded-xl border overflow-hidden"
        style={{ borderColor: 'var(--restavo-border)', backgroundColor: 'var(--restavo-section-bg)' }}
      >
        <button
          type="button"
          onClick={() => setShowProxyGuide((v) => !v)}
          className="w-full px-4 py-3 flex items-center justify-between gap-3 bg-transparent border-0 cursor-pointer text-left"
        >
          <div className="flex items-center gap-2 min-w-0">
            <Server2BoldDuotoneIcon size={18} color="var(--restavo-primary)" />
            <span className="text-xs sm:text-sm font-bold truncate" style={{ color: 'var(--restavo-heading)' }}>
              Инструкция подключения DNS и прокси-сервера (Nginx / Caddy)
            </span>
          </div>
          {showProxyGuide ? (
            <AltArrowUpBoldDuotoneIcon size={16} color="var(--restavo-muted)" />
          ) : (
            <AltArrowDownBoldDuotoneIcon size={16} color="var(--restavo-muted)" />
          )}
        </button>

        {showProxyGuide && (
          <div
            className="px-4 pb-4 pt-3 border-t space-y-3"
            style={{ borderColor: 'var(--restavo-border)' }}
          >
            <div className="text-xs space-y-1" style={{ color: 'var(--restavo-muted)' }}>
              <div>
                1. В DNS-панели регистратора создайте <strong style={{ color: 'var(--restavo-heading)' }}>A-записи</strong> (на IP вашего сервера) или <strong style={{ color: 'var(--restavo-heading)' }}>CNAME</strong> для четырёх адресов: <span className="font-mono-num" style={{ color: 'var(--restavo-heading)' }}>{previewCfg.landing_domain}</span>, <span className="font-mono-num" style={{ color: 'var(--restavo-heading)' }}>{previewCfg.blog_domain}</span>, <span className="font-mono-num" style={{ color: 'var(--restavo-heading)' }}>{previewCfg.portal_domain}</span> и <span className="font-mono-num" style={{ color: 'var(--restavo-heading)' }}>{previewCfg.admin_domain}</span>.
              </div>
              <div>
                2. Направьте все четыре хоста на один экземпляр Node.js (порт 3000) — сервер сам определит поддомен по заголовку <span className="font-mono-num">Host</span> и откроет нужную зону.
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2">
              <SegmentedControl
                size="xs"
                value={proxyFormat}
                onChange={(v) => setProxyFormat(v as 'nginx' | 'caddy')}
                data={[
                  { label: 'Nginx', value: 'nginx' },
                  { label: 'Caddy (авто-SSL)', value: 'caddy' },
                ]}
              />
              <Button
                size="compact-xs"
                variant="default"
                leftSection={<CopyBoldDuotoneIcon size={13} />}
                onClick={copyProxyConfig}
              >
                Копировать конфиг
              </Button>
            </div>

            <pre
              className="p-3 rounded-lg border overflow-x-auto text-[11px] leading-relaxed m-0 font-mono-num"
              style={{
                borderColor: 'var(--restavo-border)',
                backgroundColor: 'var(--restavo-card-bg)',
                color: 'var(--restavo-body)',
              }}
            >
              {proxyConfigText}
            </pre>
          </div>
        )}
      </div>
    </div>
  );
}
