import React, { useCallback, useEffect, useState } from 'react';
import {
  Alert,
  Button,
  Divider,
  Drawer,
  Modal,
  Progress,
  SegmentedControl,
  Select,
  Skeleton,
  Stack,
  Switch,
  Table,
  Text,
  Textarea,
  TextInput,
} from '@mantine/core';
import { notifications } from '@mantine/notifications';
import {
  AddCircleBoldDuotoneIcon,
  BellBoldDuotoneIcon,
  BillCheckBoldDuotoneIcon,
  Book2BoldDuotoneIcon,
  ChatDotsBoldDuotoneIcon,
  DangerTriangleBoldDuotoneIcon,
  Document2BoldDuotoneIcon,
  GlobalBoldDuotoneIcon,
  HeadphonesRoundBoldDuotoneIcon,
  Home2BoldDuotoneIcon,
  LinkBoldDuotoneIcon,
  Logout2BoldDuotoneIcon,
  MoonBoldDuotoneIcon,
  RefreshBoldDuotoneIcon,
  Rocket2BoldDuotoneIcon,
  SettingsBoldDuotoneIcon,
  ShieldCheckBoldDuotoneIcon,
  Shop2BoldDuotoneIcon,
  Smartphone2BoldDuotoneIcon,
  Sun2BoldDuotoneIcon,
  TrashBinTrashBoldDuotoneIcon,
  WalletMoneyBoldDuotoneIcon,
} from '@solar-icons/react';
import { apiRequest, daysUntil, formatRub, formatRuDate } from '../api';
import { PublicBootstrap, UserProfile } from '../types';
import {
  translateOnboardingStatus,
  translatePaymentStatus,
  translateProviderName,
  translateSubscriptionStatus,
  translateTicketStatus,
} from '../utils/ruLabels';
import { getDomainConfig } from '../utils/domainRouting';
import { BrandMark, MenuBurgerIcon } from './BrandMark';

interface ClientPortalProps {
  bootstrap: PublicBootstrap;
  brandName: string;
  canToggleTheme: boolean;
  user: UserProfile;
  colorMode: 'light' | 'dark';
  onToggleColorMode: () => void;
  onBackLanding: () => void;
  onGoBlog: () => void;
  onUserUpdated: (u: UserProfile) => void;
  onLogout: () => void;
}

type PortalTab = 'sites' | 'onboarding' | 'billing' | 'support' | 'profile';

export function ClientPortal({
  bootstrap,
  brandName,
  canToggleTheme,
  user,
  colorMode,
  onToggleColorMode,
  onBackLanding,
  onGoBlog,
  onUserUpdated,
  onLogout,
}: ClientPortalProps) {
  const [tab, setTab] = useState<PortalTab>('sites');
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [loading, setLoading] = useState(true);
  const [dashboard, setDashboard] = useState<{
    sites: any[];
    payments: any[];
    notifications: any[];
    tickets: any[];
  }>({ sites: [], payments: [], notifications: [], tickets: [] });
  const [selectedSiteId, setSelectedSiteId] = useState<number | null>(null);

  // Onboarding draft state
  const [onboardingDraft, setOnboardingDraft] = useState<Record<string, string>>({});
  const [savingOnboarding, setSavingOnboarding] = useState(false);

  // Demo review modal
  const [demoFeedback, setDemoFeedback] = useState('');
  const [demoSubmitting, setDemoSubmitting] = useState(false);

  // Renew & Addon state
  const paymentProviderOptions =
    Array.isArray(bootstrap.paymentProviders) && bootstrap.paymentProviders.length > 0
      ? bootstrap.paymentProviders.map((p) => ({
          value: p.code,
          label: p.feePercent > 0 ? `${p.name} (комиссия ${p.feePercent}%)` : p.name,
        }))
      : [
          { value: 'yookassa', label: 'ЮKassa (Карты РФ, СБП)' },
          { value: 'tbank', label: 'Т-Банк Эквайринг' },
          { value: 'invoice', label: 'Безналичный счёт ООО/ИП' },
        ];
  const [renewPeriod, setRenewPeriod] = useState<'1' | '3' | '6' | '12'>('1');
  const [renewProvider, setRenewProvider] = useState<string>(() => paymentProviderOptions[0]?.value || 'yookassa');
  const [busyAction, setBusyAction] = useState(false);

  // Pending pre-assigned subscription payment state
  const [payingId, setPayingId] = useState<number | null>(null);
  const [payProviderMap, setPayProviderMap] = useState<Record<number, string>>({});

  // Support ticket state
  const [newTicketOpen, setNewTicketOpen] = useState(false);
  const [ticketSubject, setTicketSubject] = useState('');
  const [ticketCategory, setTicketCategory] = useState('technical');
  const [ticketMessage, setTicketMessage] = useState('');
  const [activeTicketId, setActiveTicketId] = useState<number | null>(null);
  const [ticketMessages, setTicketMessages] = useState<any[]>([]);
  const [replyText, setReplyText] = useState('');

  // Profile & Sessions
  const [profileForm, setProfileForm] = useState({
    first_name: user.first_name || '',
    last_name: user.last_name || '',
    phone: user.phone || '',
    telegram_username: user.telegram_username || '',
    company_name: user.company_name || '',
    client_type: user.client_type || 'ip',
    company_requisites: user.company_requisites || '',
    preferred_contact: user.preferred_contact || 'telegram',
    two_factor_enabled: Boolean(user.two_factor_enabled),
  });
  const [channels, setChannels] = useState<Record<string, boolean>>(() => {
    try {
      return JSON.parse(user.notification_channels || '{"telegram":true,"email":true,"web_push":false,"in_app":true}');
    } catch {
      return { telegram: true, email: true, web_push: false, in_app: true };
    }
  });
  const [sessions, setSessions] = useState<any[]>([]);
  const [pushStatus, setPushStatus] = useState<string>(() =>
    typeof window !== 'undefined' && 'Notification' in window ? Notification.permission : 'unsupported'
  );

  const loadDashboard = useCallback(async () => {
    setLoading(true);
    try {
      const data = await apiRequest('/api/client/dashboard');
      setDashboard(data);
      if (data.sites.length > 0) {
        setSelectedSiteId((prev) => prev ?? data.sites[0].id);
      }
    } catch (err: any) {
      notifications.show({ title: 'Ошибка загрузки кабинета', message: err.message, color: 'red' });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadDashboard();
  }, [loadDashboard]);

  const activeSite = dashboard.sites.find((s) => s.id === selectedSiteId) || dashboard.sites[0] || null;

  useEffect(() => {
    if (activeSite) {
      setOnboardingDraft(activeSite.onboarding_data || {});
    }
  }, [activeSite?.id]);

  useEffect(() => {
    if (tab === 'profile') {
      apiRequest<{ sessions: any[] }>('/api/auth/sessions')
        .then((res) => setSessions(res.sessions))
        .catch(() => {});
    }
  }, [tab]);

  useEffect(() => {
    if (activeTicketId) {
      apiRequest<{ messages: any[] }>(`/api/tickets/${activeTicketId}/messages`)
        .then((res) => setTicketMessages(res.messages))
        .catch(() => {});
    }
  }, [activeTicketId]);

  const stageMap = new Map(bootstrap.stages.map((s) => [s.code, s]));
  const onboardingSchema = (bootstrap.settings.onboarding_schema || []) as Array<{
    key: string;
    label: string;
    type: string;
    required: boolean;
    options?: string[];
    hint?: string;
  }>;

  async function saveOnboarding(status: 'draft' | 'submitted') {
    if (!activeSite) return;
    setSavingOnboarding(true);
    try {
      await apiRequest(`/api/client/sites/${activeSite.id}/onboarding`, {
        method: 'PUT',
        body: { status, data: onboardingDraft },
      });
      notifications.show({
        title: status === 'draft' ? 'Черновик анкеты сохранён' : `Анкета отправлена команде ${brandName}`,
        message: status === 'draft' ? 'Вы можете вернуться к заполнению в любой момент.' : 'Мы приступили к настройке вашего сайта.',
        color: 'green',
      });
      await loadDashboard();
    } catch (err: any) {
      notifications.show({ title: 'Ошибка сохранения', message: err.message, color: 'red' });
    } finally {
      setSavingOnboarding(false);
    }
  }

  async function handleDemoDecision(decision: 'approved' | 'changes_requested') {
    if (!activeSite) return;
    setDemoSubmitting(true);
    try {
      await apiRequest(`/api/client/sites/${activeSite.id}/approve-demo`, {
        method: 'POST',
        body: { decision, feedback: demoFeedback },
      });
      setDemoFeedback('');
      notifications.show({
        title: decision === 'approved' ? 'Публикация согласована' : 'Замечания отправлены',
        message: decision === 'approved' ? 'Команда готовит переключение основного домена.' : 'Комментарии переданы в разработку.',
        color: 'green',
      });
      await loadDashboard();
    } catch (err: any) {
      notifications.show({ title: 'Ошибка', message: err.message, color: 'red' });
    } finally {
      setDemoSubmitting(false);
    }
  }

  async function handleRenewSubscription() {
    if (!activeSite) return;
    setBusyAction(true);
    try {
      const order = await apiRequest(`/api/client/sites/${activeSite.id}/renew`, {
        method: 'POST',
        body: { periodMonths: Number(renewPeriod), provider: renewProvider },
      });
      await apiRequest(`/api/payments/${order.paymentId}/confirm-webhook`, {
        method: 'POST',
        body: { event: 'payment.succeeded' },
      });
      notifications.show({
        title: 'Подписка продлена',
        message: `Заказ ${order.orderNumber} (${formatRub(order.totalAmount)}) оплачен. Все оставшиеся дни сохранены и суммированы.`,
        color: 'green',
      });
      await loadDashboard();
    } catch (err: any) {
      notifications.show({ title: 'Ошибка продления', message: err.message, color: 'red' });
    } finally {
      setBusyAction(false);
    }
  }

  async function handlePayPendingInvoice(payment: any) {
    setPayingId(payment.id);
    try {
      const chosenProvider = payProviderMap[payment.id] || payment.provider || 'yookassa';
      await apiRequest(`/api/client/payments/${payment.id}/pay`, {
        method: 'POST',
        body: { provider: chosenProvider },
      });
      notifications.show({
        title: 'Подписка оплачена и активирована',
        message: `Счёт ${payment.order_number} на сумму ${formatRub(payment.amount)} успешно оплачен. Теперь вы можете заполнить анкету запуска.`,
        color: 'green',
      });
      await loadDashboard();
    } catch (err: any) {
      notifications.show({ title: 'Ошибка оплаты счёта', message: err.message, color: 'red' });
    } finally {
      setPayingId(null);
    }
  }

  async function handleAddAddon(addonCode: string) {
    if (!activeSite) return;
    setBusyAction(true);
    try {
      const order = await apiRequest(`/api/client/sites/${activeSite.id}/addons`, {
        method: 'POST',
        body: { addonCode, provider: renewProvider },
      });
      await apiRequest(`/api/payments/${order.paymentId}/confirm-webhook`, {
        method: 'POST',
        body: { event: 'payment.succeeded' },
      });
      notifications.show({
        title: 'Модуль подключён',
        message: `Услуга «${order.addonName}» оплачена и привязана к сайту «${activeSite.name}».`,
        color: 'green',
      });
      await loadDashboard();
    } catch (err: any) {
      notifications.show({ title: 'Ошибка подключения модуля', message: err.message, color: 'red' });
    } finally {
      setBusyAction(false);
    }
  }

  async function handleCreateTicket(e: React.FormEvent) {
    e.preventDefault();
    try {
      const res = await apiRequest<{ id: number }>('/api/tickets', {
        method: 'POST',
        body: {
          siteId: activeSite?.id || null,
          subject: ticketSubject,
          category: ticketCategory,
          message: ticketMessage,
        },
      });
      setNewTicketOpen(false);
      setTicketSubject('');
      setTicketMessage('');
      setActiveTicketId(res.id);
      notifications.show({ title: 'Обращение создано', message: `Тикет #${res.id} принят поддержкой.`, color: 'green' });
      await loadDashboard();
    } catch (err: any) {
      notifications.show({ title: 'Ошибка', message: err.message, color: 'red' });
    }
  }

  async function handleSendTicketReply() {
    if (!activeTicketId || !replyText.trim()) return;
    try {
      await apiRequest(`/api/tickets/${activeTicketId}/messages`, {
        method: 'POST',
        body: { body: replyText.trim() },
      });
      setReplyText('');
      const res = await apiRequest<{ messages: any[] }>(`/api/tickets/${activeTicketId}/messages`);
      setTicketMessages(res.messages);
    } catch (err: any) {
      notifications.show({ title: 'Ошибка отправки', message: err.message, color: 'red' });
    }
  }

  async function handleSaveProfile(e: React.FormEvent) {
    e.preventDefault();
    try {
      const res = await apiRequest<{ user: UserProfile }>('/api/auth/profile', {
        method: 'PATCH',
        body: { ...profileForm, notification_channels: channels },
      });
      onUserUpdated(res.user);
      notifications.show({ title: 'Профиль обновлён', message: 'Персональные данные и настройки уведомлений сохранены.', color: 'green' });
    } catch (err: any) {
      notifications.show({ title: 'Ошибка сохранения', message: err.message, color: 'red' });
    }
  }

  async function requestBrowserPush() {
    if (typeof window === 'undefined' || !('Notification' in window)) {
      notifications.show({ title: 'Web Push недоступен', message: 'Ваш браузер не поддерживает Push-уведомления.', color: 'yellow' });
      return;
    }
    const perm = await Notification.requestPermission();
    setPushStatus(perm);
    if (perm === 'granted') {
      setChannels((c) => ({ ...c, web_push: true }));
      notifications.show({ title: 'Web Push разрешён', message: 'Браузерные уведомления RESTAVO включены для этого устройства.', color: 'green' });
    }
  }

  async function revokeSession(id: number) {
    await apiRequest(`/api/auth/sessions/${id}`, { method: 'DELETE' });
    setSessions((prev) => prev.filter((s) => s.id !== id));
    notifications.show({ title: 'Сессия завершена', message: 'Выбранное устройство отключено от аккаунта.' });
  }

  const navItems: Array<{ id: PortalTab; label: string; shortLabel: string; icon: React.ReactNode }> = [
    { id: 'sites', label: 'Мои сайты и запуск', shortLabel: 'Сайты', icon: <Shop2BoldDuotoneIcon size={18} /> },
    { id: 'onboarding', label: 'Анкета заведения', shortLabel: 'Анкета', icon: <Document2BoldDuotoneIcon size={18} /> },
    { id: 'billing', label: 'Подписки и платежи', shortLabel: 'Оплата', icon: <WalletMoneyBoldDuotoneIcon size={18} /> },
    { id: 'support', label: 'Поддержка и база', shortLabel: 'Тикеты', icon: <HeadphonesRoundBoldDuotoneIcon size={18} /> },
    { id: 'profile', label: 'Профиль и каналы', shortLabel: 'Профиль', icon: <SettingsBoldDuotoneIcon size={18} /> },
  ];

  const allowLandingPurchase = bootstrap.settings?.allow_landing_purchase !== false;
  const pendingPayments = dashboard.payments.filter((p) => p.status === 'pending');
  const unreadCount = dashboard.notifications.filter((n) => !n.is_read).length;
  const userInitials = `${(user.first_name || 'К')[0] || ''}${(user.last_name || '')[0] || ''}`.toUpperCase();

  function selectTab(next: PortalTab) {
    setTab(next);
    setMobileNavOpen(false);
  }

  function handleRequestNewSite() {
    setMobileNavOpen(false);
    if (allowLandingPurchase) {
      onBackLanding();
      return;
    }
    setTicketCategory('billing');
    setTicketSubject('Запрос на подключение дополнительного сайта');
    setTicketMessage('Здравствуйте! Хочу обсудить условия и подключить ещё один проект.');
    setTab('support');
    setNewTicketOpen(true);
    notifications.show({
      title: 'Подключение через менеджера',
      message: 'Отправьте запрос — менеджер подготовит персональную подписку прямо в вашем кабинете.',
      color: 'violet',
    });
  }

  function renderPendingInvoicesCard() {
    if (pendingPayments.length === 0) return null;
    return (
      <div
        className="rounded-2xl border p-4 sm:p-6 space-y-4"
        style={{
          borderColor: 'color-mix(in srgb, var(--restavo-primary) 55%, var(--restavo-border))',
          background:
            'linear-gradient(145deg, color-mix(in srgb, var(--restavo-primary) 13%, var(--restavo-card-bg)), var(--restavo-card-bg))',
        }}
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <div
              className="w-10 h-10 rounded-xl flex items-center justify-center shrink-0"
              style={{
                backgroundColor: 'color-mix(in srgb, var(--restavo-primary) 20%, transparent)',
                color: 'var(--restavo-accent)',
              }}
            >
              <BillCheckBoldDuotoneIcon size={22} />
            </div>
            <div>
              <h2 className="text-base sm:text-lg font-extrabold leading-tight" style={{ color: 'var(--restavo-heading)' }}>
                {pendingPayments.length === 1
                  ? 'Персональная подписка готова к оплате'
                  : `Подписки ожидают оплаты (${pendingPayments.length})`}
              </h2>
              <p className="text-xs mt-0.5 m-0" style={{ color: 'var(--restavo-muted)' }}>
                Условия согласованы и прикреплены к вашему аккаунту — выберите способ оплаты и нажмите «Оплатить».
              </p>
            </div>
          </div>
        </div>

        <div className="space-y-3">
          {pendingPayments.map((p: any) => {
            const meta = p.metadata || {};
            const title = p.custom_title || meta.customTitle || p.plan_code;
            const terms = p.custom_terms || meta.customTerms || '';
            const monthly = meta.monthlyPrice ?? p.personal_price ?? p.sub_monthly_price;
            const setupFee = Number(meta.setupFee || 0);
            const selectedProv = payProviderMap[p.id] || p.provider || 'yookassa';

            return (
              <div
                key={`pending-${p.id}`}
                className="p-4 sm:p-5 rounded-xl border space-y-3.5"
                style={{
                  borderColor: 'var(--restavo-border)',
                  backgroundColor: 'var(--restavo-page-bg)',
                }}
              >
                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                  <div className="space-y-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-bold text-sm sm:text-base" style={{ color: 'var(--restavo-heading)' }}>
                        {p.site_name || 'Ваш проект'}
                      </span>
                      <span
                        className="text-[11px] font-bold px-2.5 py-0.5 rounded-full"
                        style={{
                          backgroundColor: 'color-mix(in srgb, var(--restavo-primary) 18%, transparent)',
                          color: 'var(--restavo-accent)',
                        }}
                      >
                        {title}
                      </span>
                    </div>
                    <div className="text-xs font-mono-num" style={{ color: 'var(--restavo-muted)' }}>
                      Счёт {p.order_number} · Период: {p.period_months || 1} мес
                      {monthly !== undefined && monthly !== null ? ` · ${formatRub(monthly)}/мес` : ''}
                      {setupFee > 0 ? ` + запуск ${formatRub(setupFee)}` : ''}
                      {meta.includeMini ? ' · + Telegram Mini App' : ''}
                    </div>
                  </div>
                  <div className="sm:text-right shrink-0">
                    <div className="text-[11px]" style={{ color: 'var(--restavo-muted)' }}>Итого к оплате</div>
                    <div className="text-xl sm:text-2xl font-extrabold font-mono-num whitespace-nowrap" style={{ color: 'var(--restavo-heading)' }}>
                      {formatRub(p.amount)}
                    </div>
                  </div>
                </div>

                {terms && (
                  <div
                    className="p-3 rounded-lg border text-xs leading-relaxed whitespace-pre-line"
                    style={{
                      borderColor: 'var(--restavo-border)',
                      backgroundColor: 'var(--restavo-section-bg)',
                      color: 'var(--restavo-body)',
                    }}
                  >
                    <div className="text-[10px] font-bold uppercase tracking-wider mb-1" style={{ color: 'var(--restavo-muted)' }}>
                      Согласованные условия
                    </div>
                    {terms}
                  </div>
                )}

                <div className="flex flex-col sm:flex-row sm:items-end gap-3 pt-1">
                  <div className="flex-1">
                    <Select
                      size="sm"
                      label="Способ оплаты"
                      value={selectedProv}
                      onChange={(v) => v && setPayProviderMap((prev) => ({ ...prev, [p.id]: v }))}
                      data={paymentProviderOptions}
                    />
                  </div>
                  <Button
                    size="sm"
                    loading={payingId === p.id}
                    leftSection={<WalletMoneyBoldDuotoneIcon size={17} />}
                    onClick={() => handlePayPendingInvoice(p)}
                    className="sm:min-w-[210px]"
                  >
                    Оплатить {formatRub(p.amount)}
                  </Button>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    );
  }

  return (
    <div
      className="min-h-screen flex"
      style={{ backgroundColor: 'var(--restavo-page-bg)', color: 'var(--restavo-body)' }}
    >
      {/* Fixed Desktop Sidebar (264px) */}
      <aside
        className="hidden lg:flex w-[264px] shrink-0 flex-col sticky top-0 h-screen border-r p-4 overflow-y-auto"
        style={{
          backgroundColor: 'var(--restavo-card-bg)',
          borderColor: 'var(--restavo-border)',
        }}
      >
        <div className="px-2 py-2 mb-5">
          <BrandMark name={brandName} />
          <div className="text-xs mt-1.5" style={{ color: 'var(--restavo-muted)' }}>
            Личный кабинет клиента
          </div>
          {bootstrap.settings?.domain_routing?.portal_domain && (
            <div className="text-[11px] font-mono-num mt-0.5 truncate opacity-75" style={{ color: 'var(--restavo-muted)' }}>
              {bootstrap.settings.domain_routing.portal_domain}
            </div>
          )}
        </div>

        <nav className="space-y-1 flex-1" aria-label="Навигация кабинета клиента">
          {navItems.map((item) => {
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => selectTab(item.id)}
                className="w-full flex items-center gap-3 px-3 py-2.5 text-sm font-semibold rounded-xl transition-all cursor-pointer border-0 text-left whitespace-nowrap"
                style={{
                  backgroundColor: active ? 'var(--restavo-section-bg)' : 'transparent',
                  color: active ? 'var(--restavo-primary)' : 'var(--restavo-body)',
                }}
              >
                <span className="shrink-0">{item.icon}</span>
                <span className="truncate">{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="pt-4 border-t space-y-3" style={{ borderColor: 'var(--restavo-border)' }}>
          <Button
            variant="light"
            fullWidth
            size="sm"
            leftSection={<AddCircleBoldDuotoneIcon size={16} />}
            onClick={handleRequestNewSite}
          >
            {allowLandingPurchase ? 'Купить новый сайт' : 'Запросить новый сайт'}
          </Button>
          <div
            className="flex items-center gap-2.5 p-2.5 rounded-xl border"
            style={{ borderColor: 'var(--restavo-border)', backgroundColor: 'var(--restavo-page-bg)' }}
          >
            <div
              className="w-9 h-9 rounded-lg flex items-center justify-center text-xs font-extrabold shrink-0"
              style={{ backgroundColor: 'var(--restavo-primary)', color: '#FFFFFF' }}
            >
              {userInitials}
            </div>
            <div className="min-w-0 flex-1">
              <div className="text-xs font-bold truncate" style={{ color: 'var(--restavo-heading)' }}>
                {user.first_name} {user.last_name}
              </div>
              <div className="text-[11px] truncate" style={{ color: 'var(--restavo-muted)' }}>
                {user.company_name || user.email}
              </div>
            </div>
          </div>
          <div className="flex items-center justify-between pt-1">
            {canToggleTheme ? (
              <button
                type="button"
                onClick={onToggleColorMode}
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium hover:opacity-80 cursor-pointer bg-transparent border-0"
                style={{ color: 'var(--restavo-muted)' }}
                title="Переключить тему"
              >
                {colorMode === 'dark' ? <Sun2BoldDuotoneIcon size={17} /> : <MoonBoldDuotoneIcon size={17} />}
                <span>{colorMode === 'dark' ? 'Светлая' : 'Тёмная'}</span>
              </button>
            ) : <span />}
            <button
              type="button"
              onClick={onLogout}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium cursor-pointer bg-transparent border-0 hover:opacity-80"
              style={{ color: 'var(--restavo-muted)' }}
            >
              <Logout2BoldDuotoneIcon size={16} />
              <span>Выйти</span>
            </button>
          </div>
        </div>
      </aside>

      {/* Mobile & Tablet Slide-Out Navigation Drawer */}
      <Drawer
        opened={mobileNavOpen}
        onClose={() => setMobileNavOpen(false)}
        position="left"
        size="82%"
        withCloseButton
        title={<BrandMark name={brandName} />}
      >
        <div className="flex flex-col h-full justify-between gap-5">
          <div className="space-y-4">
            <div
              className="flex items-center gap-3 p-3 rounded-xl border"
              style={{ borderColor: 'var(--restavo-border)', backgroundColor: 'var(--restavo-page-bg)' }}
            >
              <div
                className="w-10 h-10 rounded-lg flex items-center justify-center text-sm font-extrabold shrink-0"
                style={{ backgroundColor: 'var(--restavo-primary)', color: '#FFFFFF' }}
              >
                {userInitials}
              </div>
              <div className="min-w-0">
                <div className="text-sm font-bold truncate" style={{ color: 'var(--restavo-heading)' }}>
                  {user.first_name} {user.last_name}
                </div>
                <div className="text-xs truncate" style={{ color: 'var(--restavo-muted)' }}>
                  {user.email}
                </div>
              </div>
            </div>

            {dashboard.sites.length > 0 && (
              <Select
                label="Текущий проект"
                size="sm"
                value={String(activeSite?.id || '')}
                onChange={(v) => v && setSelectedSiteId(Number(v))}
                data={dashboard.sites.map((s) => ({ value: String(s.id), label: s.name }))}
              />
            )}

            <nav className="space-y-1">
              {navItems.map((item) => {
                const active = tab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => selectTab(item.id)}
                    className="w-full flex items-center gap-3 px-3.5 py-3 text-sm font-semibold rounded-xl transition-colors cursor-pointer border-0 text-left"
                    style={{
                      backgroundColor: active ? 'var(--restavo-section-bg)' : 'transparent',
                      color: active ? 'var(--restavo-primary)' : 'var(--restavo-heading)',
                    }}
                  >
                    {item.icon}
                    <span>{item.label}</span>
                  </button>
                );
              })}
            </nav>
          </div>

          <div className="space-y-2.5 pt-4 border-t" style={{ borderColor: 'var(--restavo-border)' }}>
            <Button
              fullWidth
              size="sm"
              leftSection={<AddCircleBoldDuotoneIcon size={16} />}
              onClick={handleRequestNewSite}
            >
              {allowLandingPurchase ? 'Купить новый сайт' : 'Запросить новый сайт'}
            </Button>
            <Button
              fullWidth
              size="sm"
              variant="default"
              leftSection={<Home2BoldDuotoneIcon size={16} />}
              onClick={() => {
                setMobileNavOpen(false);
                onBackLanding();
              }}
            >
              На главный сайт
            </Button>
            <div className={`grid ${canToggleTheme ? 'grid-cols-2' : 'grid-cols-1'} gap-2 pt-1`}>
              {canToggleTheme && (
                <Button
                  size="xs"
                  variant="subtle"
                  onClick={onToggleColorMode}
                  leftSection={colorMode === 'dark' ? <Sun2BoldDuotoneIcon size={16} /> : <MoonBoldDuotoneIcon size={16} />}
                >
                  {colorMode === 'dark' ? 'Светлая' : 'Тёмная'}
                </Button>
              )}
              <Button
                size="xs"
                variant="subtle"
                color="red"
                onClick={onLogout}
                leftSection={<Logout2BoldDuotoneIcon size={16} />}
              >
                Выйти
              </Button>
            </div>
          </div>
        </div>
      </Drawer>

      {/* Main Content */}
      <div className="flex-1 flex flex-col min-w-0">
        <header
          className="sticky top-0 z-20 h-16 px-4 sm:px-6 border-b flex items-center justify-between gap-2.5 backdrop-blur-md"
          style={{
            backgroundColor: 'var(--restavo-header-bg)',
            borderColor: 'var(--restavo-border)',
          }}
        >
          <div className="flex items-center gap-2.5 sm:gap-3 min-w-0 text-sm">
            <button
              type="button"
              onClick={() => setMobileNavOpen(true)}
              className="lg:hidden w-10 h-10 rounded-xl border flex items-center justify-center shrink-0 cursor-pointer"
              style={{
                backgroundColor: 'var(--restavo-card-bg)',
                borderColor: 'var(--restavo-border)',
                color: 'var(--restavo-heading)',
              }}
              aria-label="Открыть меню кабинета"
            >
              <MenuBurgerIcon size={20} />
            </button>
            <button
              type="button"
              onClick={onBackLanding}
              className="hidden sm:inline-flex items-center gap-1.5 text-xs cursor-pointer bg-transparent border-0 whitespace-nowrap"
              style={{ color: 'var(--restavo-muted)' }}
            >
              <Home2BoldDuotoneIcon size={16} />
              <span>На сайт</span>
            </button>
            <span className="hidden sm:inline" style={{ color: 'var(--restavo-muted)' }}>/</span>
            <span className="font-bold truncate text-sm sm:text-[15px]" style={{ color: 'var(--restavo-heading)' }}>
              {navItems.find((n) => n.id === tab)?.label}
            </span>
          </div>

          <div className="flex items-center gap-2.5 sm:gap-3 shrink-0">
            {dashboard.sites.length > 0 && (
              <Select
                size="xs"
                className="w-[140px] sm:w-[210px]"
                value={String(activeSite?.id || '')}
                onChange={(v) => v && setSelectedSiteId(Number(v))}
                data={dashboard.sites.map((s) => ({ value: String(s.id), label: s.name }))}
              />
            )}
            <div className="hidden md:block text-right">
              <div className="text-xs font-semibold" style={{ color: 'var(--restavo-heading)' }}>
                {user.first_name} {user.last_name}
              </div>
              <div className="text-[11px]" style={{ color: 'var(--restavo-muted)' }}>
                {user.email}
              </div>
            </div>
          </div>
        </header>

        <main className="p-4 sm:p-6 pb-24 lg:pb-8 max-w-[1160px] w-full mx-auto space-y-5 sm:space-y-6">
          {loading ? (
            <Stack gap="md">
              <Skeleton height={110} radius="md" />
              <Skeleton height={220} radius="md" />
            </Stack>
          ) : (
            <>
              {/* TAB 1: SITES & LAUNCH STAGES */}
              {tab === 'sites' && (
                <Stack gap="lg">
                  {renderPendingInvoicesCard()}

                  {dashboard.sites.length === 0 ? (
                    <div className="restavo-surface p-8 sm:p-10 text-center space-y-4">
                      <Rocket2BoldDuotoneIcon size={40} color="var(--restavo-primary)" />
                      <h2 className="text-lg font-bold" style={{ color: 'var(--restavo-heading)' }}>
                        У вас пока нет подключённых сайтов
                      </h2>
                      <p className="text-sm max-w-md mx-auto" style={{ color: 'var(--restavo-muted)' }}>
                        {allowLandingPurchase
                          ? `Выберите тариф ${brandName} Site на главной странице, чтобы запустить собственный сайт доставки еды на выделенном сервере.`
                          : 'Оставьте обращение в поддержку — менеджер обсудит с вами условия и сразу прикрепит персональную подписку к этому кабинету.'}
                      </p>
                      <Button onClick={handleRequestNewSite}>
                        {allowLandingPurchase ? 'Выбрать тариф и подключить сайт' : 'Запросить персональную подписку'}
                      </Button>
                    </div>
                  ) : activeSite ? (
                    <>
                      {/* Top Summary Row */}
                      <div className="grid grid-cols-2 md:grid-cols-4 gap-3 sm:gap-4">
                        <div className="restavo-surface p-4">
                          <div className="text-xs mb-1" style={{ color: 'var(--restavo-muted)' }}>Текущий этап</div>
                          <div className="text-sm sm:text-base font-bold leading-snug" style={{ color: 'var(--restavo-heading)' }}>
                            {stageMap.get(activeSite.stage_code)?.name || activeSite.stage_code}
                          </div>
                          <div className="text-xs mt-1 font-mono-num" style={{ color: 'var(--restavo-primary)' }}>
                            Готовность {stageMap.get(activeSite.stage_code)?.progress_percent ?? 0}%
                          </div>
                        </div>

                        <div className="restavo-surface p-4">
                          <div className="text-xs mb-1" style={{ color: 'var(--restavo-muted)' }}>Состояние подписки</div>
                          <div
                            className="text-base font-bold"
                            style={{
                              color:
                                activeSite.sub_status === 'active'
                                  ? '#16A34A'
                                  : activeSite.sub_status === 'grace_period'
                                  ? '#D97706'
                                  : 'var(--restavo-heading)',
                            }}
                          >
                            {translateSubscriptionStatus(activeSite.sub_status)}
                          </div>
                          <div className="text-xs mt-1 font-mono-num" style={{ color: 'var(--restavo-muted)' }}>
                            До {formatRuDate(activeSite.ends_at)} ({daysUntil(activeSite.ends_at)} дн.)
                          </div>
                        </div>

                        <div className="restavo-surface p-4">
                          <div className="text-xs mb-1" style={{ color: 'var(--restavo-muted)' }}>Домен и доступ</div>
                          <div className="text-base font-bold truncate" style={{ color: 'var(--restavo-heading)' }}>
                            {activeSite.domain || 'Назначается'}
                          </div>
                          <div className="text-xs mt-1" style={{ color: 'var(--restavo-muted)' }}>
                            {activeSite.connectivity_status === 'online' ? 'Сайт в сети · SSL активен' : 'Этап подготовки'}
                          </div>
                        </div>

                        <div className="restavo-surface p-4">
                          <div className="text-xs mb-1" style={{ color: 'var(--restavo-muted)' }}>Подключённые модули</div>
                          <div className="text-base font-bold" style={{ color: 'var(--restavo-heading)' }}>
                            {brandName} Site{activeSite.addons?.includes('restavo_mini') ? ' + Mini' : ''}
                          </div>
                          <div className="text-xs mt-1" style={{ color: 'var(--restavo-muted)' }}>
                            {activeSite.app_version ? `Версия ядра ${activeSite.app_version}` : 'Планируемый запуск: ' + (activeSite.estimated_launch_date || 'уточняется')}
                          </div>
                        </div>
                      </div>

                      {/* Site Card + Quick Actions */}
                      <div className="restavo-surface p-6 space-y-5">
                        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                          <div>
                            <div className="text-xs mb-1" style={{ color: 'var(--restavo-muted)' }}>
                              {activeSite.venue_type} · Тариф «{activeSite.custom_title || activeSite.plan_code}» ({formatRub(activeSite.personal_price ?? activeSite.monthly_price)}/мес)
                            </div>
                            <h2 className="text-xl font-bold" style={{ color: 'var(--restavo-heading)' }}>
                              {activeSite.name}
                            </h2>
                            {activeSite.custom_terms && (
                              <div className="text-xs mt-1.5" style={{ color: 'var(--restavo-muted)' }}>
                                Условия: {activeSite.custom_terms}
                              </div>
                            )}
                          </div>
                          <div className="flex flex-wrap gap-2">
                            {activeSite.domain && (
                              <Button
                                size="xs"
                                variant="light"
                                component="a"
                                href={`https://${activeSite.domain}`}
                                target="_blank"
                                rel="noreferrer"
                                leftSection={<GlobalBoldDuotoneIcon size={15} />}
                              >
                                Открыть сайт
                              </Button>
                            )}
                            {activeSite.admin_url && (
                              <Button
                                size="xs"
                                variant="default"
                                component="a"
                                href={activeSite.admin_url}
                                target="_blank"
                                rel="noreferrer"
                                leftSection={<LinkBoldDuotoneIcon size={15} />}
                              >
                                Админка ресторана
                              </Button>
                            )}
                            <Button size="xs" onClick={() => setTab('billing')}>
                              Продлить подписку
                            </Button>
                          </div>
                        </div>

                        <div>
                          <div className="flex justify-between text-xs mb-1.5">
                            <span style={{ color: 'var(--restavo-muted)' }}>
                              {stageMap.get(activeSite.stage_code)?.description}
                            </span>
                            <span className="font-mono-num font-semibold">
                              {stageMap.get(activeSite.stage_code)?.progress_percent ?? 0}%
                            </span>
                          </div>
                          <Progress
                            value={stageMap.get(activeSite.stage_code)?.progress_percent ?? 10}
                            color="brand"
                            size="md"
                            radius="xl"
                          />
                        </div>

                        {/* Demo Approval Block when stage is 'review' */}
                        {activeSite.stage_code === 'review' && (
                          <div className="p-4 rounded-lg border space-y-3" style={{ borderColor: 'var(--restavo-primary)', backgroundColor: 'var(--restavo-section-bg)' }}>
                            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                              <div>
                                <div className="font-bold text-sm" style={{ color: 'var(--restavo-heading)' }}>
                                  Демо-версия готова к согласованию
                                </div>
                                <div className="text-xs" style={{ color: 'var(--restavo-muted)' }}>
                                  Проверьте витрину, меню и корзину перед публикацией на основном домене.
                                </div>
                              </div>
                              {activeSite.demo_url && (
                                <Button size="xs" variant="white" component="a" href={activeSite.demo_url} target="_blank" rel="noreferrer">
                                  Открыть демо-версию
                                </Button>
                              )}
                            </div>
                            <Textarea
                              size="xs"
                              placeholder="Комментарии или замечания для команды (если нужны правки)..."
                              value={demoFeedback}
                              onChange={(e) => setDemoFeedback(e.target.value)}
                            />
                            <div className="flex flex-wrap gap-2">
                              <Button size="xs" color="green" loading={demoSubmitting} onClick={() => handleDemoDecision('approved')}>
                                Согласовать и публиковать
                              </Button>
                              <Button
                                size="xs"
                                variant="default"
                                loading={demoSubmitting}
                                disabled={!demoFeedback.trim()}
                                onClick={() => handleDemoDecision('changes_requested')}
                              >
                                Отправить замечания
                              </Button>
                            </div>
                          </div>
                        )}

                        {activeSite.onboarding_status === 'revision_requested' && (
                          <Alert color="yellow" title="Команда запросила уточнения по анкете" icon={<DangerTriangleBoldDuotoneIcon size={18} />}>
                            {activeSite.admin_request_note}
                            <div className="mt-2">
                              <Button size="xs" variant="light" onClick={() => setTab('onboarding')}>
                                Открыть анкету заведения
                              </Button>
                            </div>
                          </Alert>
                        )}
                      </div>

                      {/* History + Maintenance + Notifications */}
                      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                        <div className="restavo-surface p-5">
                          <h3 className="text-sm font-bold mb-4" style={{ color: 'var(--restavo-heading)' }}>
                            История этапов запуска
                          </h3>
                          <div className="space-y-3">
                            {(activeSite.history || []).map((h: any) => (
                              <div key={h.id} className="pb-3 border-b last:border-0 last:pb-0" style={{ borderColor: 'var(--restavo-border)' }}>
                                <div className="flex items-center justify-between text-xs mb-0.5">
                                  <span className="font-semibold" style={{ color: 'var(--restavo-heading)' }}>
                                    {stageMap.get(h.stage_code)?.name || h.stage_code}
                                  </span>
                                  <span className="font-mono-num" style={{ color: 'var(--restavo-muted)' }}>
                                    {formatRuDate(h.created_at)}
                                  </span>
                                </div>
                                <div className="text-xs" style={{ color: 'var(--restavo-muted)' }}>
                                  {h.comment}
                                </div>
                              </div>
                            ))}
                          </div>
                        </div>

                        <div className="restavo-surface p-5">
                          <div className="flex items-center justify-between mb-4">
                            <h3 className="text-sm font-bold flex items-center gap-2" style={{ color: 'var(--restavo-heading)' }}>
                              <BellBoldDuotoneIcon size={17} color="var(--restavo-primary)" />
                              <span>Уведомления и обслуживание</span>
                            </h3>
                            {unreadCount > 0 && (
                              <Button
                                size="compact-xs"
                                variant="subtle"
                                onClick={async () => {
                                  await apiRequest('/api/client/notifications/read-all', { method: 'POST' });
                                  loadDashboard();
                                }}
                              >
                                Прочитать все ({unreadCount})
                              </Button>
                            )}
                          </div>
                          <div className="space-y-3">
                            {(activeSite.maintenance || []).map((m: any) => (
                              <div key={`m-${m.id}`} className="p-3 rounded-md text-xs" style={{ backgroundColor: 'var(--restavo-section-bg)' }}>
                                <div className="font-semibold mb-0.5" style={{ color: 'var(--restavo-heading)' }}>
                                  {m.title} · {m.status === 'completed' ? 'Выполнено' : 'Запланировано'}
                                </div>
                                <div style={{ color: 'var(--restavo-muted)' }}>{m.description}</div>
                              </div>
                            ))}
                            {dashboard.notifications.slice(0, 4).map((n: any) => (
                              <div key={`n-${n.id}`} className="pb-2.5 border-b last:border-0 text-xs" style={{ borderColor: 'var(--restavo-border)' }}>
                                <div className="flex justify-between gap-2">
                                  <span className={n.is_read ? 'font-medium' : 'font-bold'} style={{ color: 'var(--restavo-heading)' }}>
                                    {n.title}
                                  </span>
                                  <span className="font-mono-num shrink-0" style={{ color: 'var(--restavo-muted)' }}>
                                    {formatRuDate(n.created_at)}
                                  </span>
                                </div>
                                <div className="mt-0.5" style={{ color: 'var(--restavo-muted)' }}>{n.body}</div>
                              </div>
                            ))}
                          </div>
                        </div>
                      </div>
                    </>
                  ) : null}
                </Stack>
              )}

              {/* TAB 2: ONBOARDING QUESTIONNAIRE */}
              {tab === 'onboarding' && activeSite && (
                <div className="restavo-surface p-4 sm:p-6 space-y-5">
                  <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
                    <div className="min-w-0">
                      <h2 className="text-lg font-bold break-words" style={{ color: 'var(--restavo-heading)' }}>
                        Анкета подключения заведения «{activeSite.name}»
                      </h2>
                      <p className="text-xs mt-1" style={{ color: 'var(--restavo-muted)' }}>
                        Статус: {translateOnboardingStatus(activeSite.onboarding_status)}
                      </p>
                    </div>
                    <div className="flex flex-col sm:flex-row flex-wrap gap-2 w-full md:w-auto shrink-0">
                      <Button variant="default" size="sm" className="w-full sm:w-auto" loading={savingOnboarding} onClick={() => saveOnboarding('draft')}>
                        Сохранить черновик
                      </Button>
                      <Button size="sm" className="w-full sm:w-auto" loading={savingOnboarding} onClick={() => saveOnboarding('submitted')}>
                        Отправить команде
                      </Button>
                    </div>
                  </div>

                  {activeSite.admin_request_note && (
                    <Alert color="yellow" title="Комментарий администратора RESTAVO">
                      {activeSite.admin_request_note}
                    </Alert>
                  )}

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {onboardingSchema.map((field) => {
                      const val = onboardingDraft[field.key] || '';
                      if (field.type === 'textarea') {
                        return (
                          <div key={field.key} className="md:col-span-2">
                            <Textarea
                              label={field.label}
                              description={field.hint}
                              required={field.required}
                              minRows={2}
                              value={val}
                              onChange={(e) => setOnboardingDraft((prev) => ({ ...prev, [field.key]: e.target.value }))}
                            />
                          </div>
                        );
                      }
                      if (field.type === 'select') {
                        return (
                          <Select
                            key={field.key}
                            label={field.label}
                            description={field.hint}
                            required={field.required}
                            data={field.options || []}
                            value={val || null}
                            onChange={(v) => setOnboardingDraft((prev) => ({ ...prev, [field.key]: v || '' }))}
                          />
                        );
                      }
                      return (
                        <TextInput
                          key={field.key}
                          label={field.label}
                          description={field.hint}
                          required={field.required}
                          value={val}
                          onChange={(e) => setOnboardingDraft((prev) => ({ ...prev, [field.key]: e.target.value }))}
                        />
                      );
                    })}
                  </div>
                </div>
              )}

              {/* TAB 3: SUBSCRIPTIONS & PAYMENTS */}
              {tab === 'billing' && (
                <Stack gap="lg">
                  {renderPendingInvoicesCard()}

                  {activeSite && (
                  <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                    <div className="lg:col-span-7 restavo-surface p-6 space-y-4">
                      <h2 className="text-lg font-bold" style={{ color: 'var(--restavo-heading)' }}>
                        Продление подписки — {activeSite.name}
                      </h2>
                      <div className="text-sm space-y-1" style={{ color: 'var(--restavo-muted)' }}>
                        <div>
                          Действующий тариф: <strong style={{ color: 'var(--restavo-heading)' }}>{activeSite.custom_title || activeSite.plan_code}</strong> ({formatRub(activeSite.personal_price ?? activeSite.monthly_price)} / мес)
                        </div>
                        {activeSite.custom_terms && (
                          <div className="text-xs">
                            Персональные условия: {activeSite.custom_terms}
                          </div>
                        )}
                        <div className="font-mono-num">
                          Оплачено до: <strong style={{ color: 'var(--restavo-heading)' }}>{formatRuDate(activeSite.ends_at)}</strong> (осталось {daysUntil(activeSite.ends_at)} дн.)
                        </div>
                        <div className="text-xs">
                          При досрочном продлении все оставшиеся оплаченные дни сохраняются и прибавляются к новому периоду.
                        </div>
                      </div>

                      <SegmentedControl
                        fullWidth
                        value={renewPeriod}
                        onChange={(v) => setRenewPeriod(v as any)}
                        data={[
                          { label: '1 мес', value: '1' },
                          { label: '3 мес', value: '3' },
                          { label: '6 мес', value: '6' },
                          { label: '12 мес', value: '12' },
                        ]}
                      />

                      <Select
                        label="Способ оплаты"
                        value={renewProvider}
                        onChange={(v) => v && setRenewProvider(v)}
                        data={paymentProviderOptions}
                      />

                      <Button
                        loading={busyAction}
                        leftSection={<RefreshBoldDuotoneIcon size={17} />}
                        onClick={handleRenewSubscription}
                      >
                        Продлить подписку на {renewPeriod} мес
                      </Button>
                    </div>

                    <div className="lg:col-span-5 restavo-surface p-6 space-y-4">
                      <h3 className="text-base font-bold flex items-center gap-2" style={{ color: 'var(--restavo-heading)' }}>
                        <Smartphone2BoldDuotoneIcon size={18} color="var(--restavo-primary)" />
                        <span>Дополнительные услуги</span>
                      </h3>
                      <Stack gap="sm">
                        {bootstrap.addons
                          .filter((a) => a.status === 'active')
                          .map((addon) => {
                            const hasAddon = activeSite.addons?.includes(addon.code);
                            return (
                              <div key={addon.code} className="p-3.5 rounded-lg border flex items-center justify-between gap-3" style={{ borderColor: 'var(--restavo-border)' }}>
                                <div>
                                  <div className="text-sm font-semibold" style={{ color: 'var(--restavo-heading)' }}>{addon.name}</div>
                                  <div className="text-xs font-mono-num" style={{ color: 'var(--restavo-muted)' }}>
                                    {formatRub(addon.price)}{addon.billing_type === 'recurring' ? ' / мес' : ' разово'}
                                  </div>
                                </div>
                                {hasAddon ? (
                                  <span className="text-xs font-semibold text-emerald-600 shrink-0">Подключено</span>
                                ) : (
                                  <Button size="xs" variant="light" loading={busyAction} onClick={() => handleAddAddon(addon.code)}>
                                    Подключить
                                  </Button>
                                )}
                              </div>
                            );
                          })}
                      </Stack>
                    </div>
                  </div>
                  )}

                  <div className="restavo-surface p-4 sm:p-6">
                    <h3 className="text-base font-bold mb-4" style={{ color: 'var(--restavo-heading)' }}>
                      История платежей и счетов
                    </h3>

                    {/* Mobile Cards View */}
                    <div className="md:hidden space-y-2.5">
                      {dashboard.payments.map((p) => (
                        <div key={`cpay-${p.id}`} className="p-3.5 rounded-xl border space-y-2" style={{ borderColor: 'var(--restavo-border)', backgroundColor: 'var(--restavo-page-bg)' }}>
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-mono-num text-xs font-bold" style={{ color: 'var(--restavo-heading)' }}>{p.order_number}</span>
                            <span className="text-[11px] font-semibold" style={{ color: p.status === 'succeeded' ? '#16A34A' : '#D97706' }}>
                              {translatePaymentStatus(p.status)}
                            </span>
                          </div>
                          <div className="text-xs" style={{ color: 'var(--restavo-muted)' }}>
                            {p.site_name || '—'} · {p.custom_title || (p.order_type === 'initial' ? 'Запуск сайта' : p.order_type === 'renewal' ? 'Продление' : 'Доп. услуга')}
                          </div>
                          <div className="flex items-center justify-between text-xs font-mono-num pt-1 border-t" style={{ borderColor: 'var(--restavo-border)' }}>
                            <span className="font-bold">{formatRub(p.amount)} ({translateProviderName(p.provider)})</span>
                            <span style={{ color: 'var(--restavo-muted)' }}>{formatRuDate(p.created_at)}</span>
                          </div>
                          {p.status === 'pending' && (
                            <Button
                              size="xs"
                              fullWidth
                              loading={payingId === p.id}
                              onClick={() => handlePayPendingInvoice(p)}
                            >
                              Оплатить {formatRub(p.amount)}
                            </Button>
                          )}
                        </div>
                      ))}
                    </div>

                    {/* Desktop Table View */}
                    <div className="hidden md:block overflow-x-auto">
                      <Table striped highlightOnHover>
                        <Table.Thead>
                          <Table.Tr>
                            <Table.Th>Заказ</Table.Th>
                            <Table.Th>Сайт / Подписка</Table.Th>
                            <Table.Th>Тип</Table.Th>
                            <Table.Th>Провайдер</Table.Th>
                            <Table.Th>Сумма</Table.Th>
                            <Table.Th>Статус</Table.Th>
                            <Table.Th>Дата / Действие</Table.Th>
                          </Table.Tr>
                        </Table.Thead>
                        <Table.Tbody>
                          {dashboard.payments.map((p) => (
                            <Table.Tr key={p.id}>
                              <Table.Td className="font-mono-num text-xs font-semibold">{p.order_number}</Table.Td>
                              <Table.Td className="text-sm">
                                <div>{p.site_name || '—'}</div>
                                {p.custom_title && (
                                  <div className="text-[11px]" style={{ color: 'var(--restavo-muted)' }}>{p.custom_title}</div>
                                )}
                              </Table.Td>
                              <Table.Td className="text-xs">
                                {p.order_type === 'initial' ? 'Запуск сайта' : p.order_type === 'renewal' ? 'Продление' : 'Доп. услуга'}
                              </Table.Td>
                              <Table.Td className="text-xs">{translateProviderName(p.provider)}</Table.Td>
                              <Table.Td className="font-mono-num text-sm font-semibold">{formatRub(p.amount)}</Table.Td>
                              <Table.Td className="text-xs font-semibold" style={{ color: p.status === 'succeeded' ? '#16A34A' : '#D97706' }}>
                                {translatePaymentStatus(p.status)}
                              </Table.Td>
                              <Table.Td className="font-mono-num text-xs">
                                {p.status === 'pending' ? (
                                  <Button
                                    size="compact-xs"
                                    loading={payingId === p.id}
                                    onClick={() => handlePayPendingInvoice(p)}
                                  >
                                    Оплатить
                                  </Button>
                                ) : (
                                  formatRuDate(p.created_at)
                                )}
                              </Table.Td>
                            </Table.Tr>
                          ))}
                        </Table.Tbody>
                      </Table>
                    </div>
                  </div>
                </Stack>
              )}

              {/* TAB 4: SUPPORT & KNOWLEDGE BASE */}
              {tab === 'support' && (
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                  <div className="lg:col-span-5 restavo-surface p-5 space-y-4">
                    <div className="flex items-center justify-between">
                      <h2 className="text-base font-bold" style={{ color: 'var(--restavo-heading)' }}>
                        Мои обращения
                      </h2>
                      <Button size="xs" leftSection={<AddCircleBoldDuotoneIcon size={15} />} onClick={() => setNewTicketOpen(true)}>
                        Новое обращение
                      </Button>
                    </div>
                    <Stack gap="xs">
                      {dashboard.tickets.length === 0 ? (
                        <Text size="xs" c="dimmed">Обращений пока нет.</Text>
                      ) : (
                        dashboard.tickets.map((t) => (
                          <button
                            key={t.id}
                            type="button"
                            onClick={() => setActiveTicketId(t.id)}
                            className="w-full text-left p-3 rounded-lg border transition-colors cursor-pointer"
                            style={{
                              borderColor: activeTicketId === t.id ? 'var(--restavo-primary)' : 'var(--restavo-border)',
                              backgroundColor: activeTicketId === t.id ? 'var(--restavo-section-bg)' : 'transparent',
                            }}
                          >
                            <div className="flex justify-between text-xs mb-1" style={{ color: 'var(--restavo-muted)' }}>
                              <span className="font-mono-num">#{t.id} · {t.site_name || 'Общий'}</span>
                              <span>{translateTicketStatus(t.status)}</span>
                            </div>
                            <div className="text-sm font-semibold" style={{ color: 'var(--restavo-heading)' }}>
                              {t.subject}
                            </div>
                          </button>
                        ))
                      )}
                    </Stack>

                    <Divider label="База знаний и статьи" labelPosition="left" />
                    <div
                      className="p-4 rounded-xl border space-y-3"
                      style={{ borderColor: 'var(--restavo-border)', backgroundColor: 'var(--restavo-section-bg)' }}
                    >
                      <div className="flex items-start gap-2.5">
                        <div
                          className="w-9 h-9 rounded-xl flex items-center justify-center shrink-0 border"
                          style={{ borderColor: 'var(--restavo-border)', backgroundColor: 'var(--restavo-card-bg)' }}
                        >
                          <Book2BoldDuotoneIcon size={18} color="var(--restavo-primary)" />
                        </div>
                        <div className="min-w-0">
                          <div className="text-sm font-bold leading-snug" style={{ color: 'var(--restavo-heading)' }}>
                            База знаний переехала в отдельный Блог
                          </div>
                          <div className="text-xs mt-1 leading-relaxed" style={{ color: 'var(--restavo-muted)' }}>
                            Инструкции по запуску, интеграциям, налогам, доставке и Telegram-боту теперь доступны на отдельном портале{' '}
                            <span className="font-mono-num" style={{ color: 'var(--restavo-heading)' }}>
                              {getDomainConfig(bootstrap.settings).blog_domain}
                            </span>.
                          </div>
                        </div>
                      </div>
                      <Button
                        size="xs"
                        fullWidth
                        variant="light"
                        leftSection={<Book2BoldDuotoneIcon size={15} />}
                        onClick={onGoBlog}
                      >
                        Открыть блог и базу знаний
                      </Button>
                    </div>
                  </div>

                  <div className="lg:col-span-7 restavo-surface p-5 flex flex-col min-h-[420px]">
                    {activeTicketId ? (
                      <>
                        <div className="pb-3 mb-4 border-b flex items-center justify-between" style={{ borderColor: 'var(--restavo-border)' }}>
                          <div className="font-bold text-sm" style={{ color: 'var(--restavo-heading)' }}>
                            Переписка по обращению #{activeTicketId}
                          </div>
                          <ChatDotsBoldDuotoneIcon size={18} color="var(--restavo-primary)" />
                        </div>
                        <div className="flex-1 space-y-3 mb-4 overflow-y-auto max-h-[340px]">
                          {ticketMessages.map((m) => (
                            <div
                              key={m.id}
                              className={`p-3 rounded-lg text-sm max-w-[85%] ${m.sender_role === 'customer' ? 'ml-auto' : ''}`}
                              style={{
                                backgroundColor: m.sender_role === 'customer' ? 'var(--restavo-section-bg)' : 'var(--restavo-page-bg)',
                                border: '1px solid var(--restavo-border)',
                              }}
                            >
                              <div className="text-[11px] font-semibold mb-1" style={{ color: 'var(--restavo-muted)' }}>
                                {m.sender_role === 'customer' ? 'Вы' : 'Поддержка RESTAVO'} · {formatRuDate(m.created_at)}
                              </div>
                              <div>{m.body}</div>
                            </div>
                          ))}
                        </div>
                        <div className="flex flex-col sm:flex-row gap-2">
                          <TextInput
                            className="flex-1 min-w-0"
                            placeholder="Напишите сообщение поддержке..."
                            value={replyText}
                            onChange={(e) => setReplyText(e.target.value)}
                          />
                          <Button className="shrink-0 w-full sm:w-auto" onClick={handleSendTicketReply}>Отправить</Button>
                        </div>
                      </>
                    ) : (
                      <div className="flex-1 flex flex-col items-center justify-center text-center p-6">
                        <HeadphonesRoundBoldDuotoneIcon size={36} color="var(--restavo-primary)" />
                        <p className="text-sm mt-3" style={{ color: 'var(--restavo-muted)' }}>
                          Выберите обращение слева или создайте новое, чтобы связаться с командой RESTAVO.
                        </p>
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* TAB 5: PROFILE, CHANNELS & ACTIVE SESSIONS */}
              {tab === 'profile' && (
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                  <form onSubmit={handleSaveProfile} className="lg:col-span-7 restavo-surface p-6 space-y-4">
                    <h2 className="text-base font-bold" style={{ color: 'var(--restavo-heading)' }}>
                      Профиль владельца и реквизиты
                    </h2>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <TextInput label="Имя" value={profileForm.first_name} onChange={(e) => setProfileForm((p) => ({ ...p, first_name: e.target.value }))} />
                      <TextInput label="Фамилия" value={profileForm.last_name} onChange={(e) => setProfileForm((p) => ({ ...p, last_name: e.target.value }))} />
                      <TextInput label="Телефон" value={profileForm.phone} onChange={(e) => setProfileForm((p) => ({ ...p, phone: e.target.value }))} />
                      <TextInput label="Telegram (@username)" value={profileForm.telegram_username} onChange={(e) => setProfileForm((p) => ({ ...p, telegram_username: e.target.value }))} />
                      <TextInput label="Организация" value={profileForm.company_name} onChange={(e) => setProfileForm((p) => ({ ...p, company_name: e.target.value }))} />
                      <Select
                        label="Тип клиента"
                        value={profileForm.client_type}
                        onChange={(v) => v && setProfileForm((p) => ({ ...p, client_type: v as any }))}
                        data={[
                          { value: 'ip', label: 'Индивидуальный предприниматель (ИП)' },
                          { value: 'ooo', label: 'Юридическое лицо (ООО)' },
                          { value: 'individual', label: 'Физическое лицо' },
                        ]}
                      />
                    </div>
                    <Textarea
                      label="Реквизиты для счетов и закрывающих документов"
                      minRows={2}
                      value={profileForm.company_requisites}
                      onChange={(e) => setProfileForm((p) => ({ ...p, company_requisites: e.target.value }))}
                    />
                    <Divider label="Каналы уведомлений и безопасность" labelPosition="left" />
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <Switch
                        label="Уведомления в Telegram-бот RESTAVO"
                        checked={Boolean(channels.telegram)}
                        onChange={(e) => setChannels((c) => ({ ...c, telegram: e.target.checked }))}
                      />
                      <Switch
                        label="Email-уведомления"
                        checked={Boolean(channels.email)}
                        onChange={(e) => setChannels((c) => ({ ...c, email: e.target.checked }))}
                      />
                      <Switch
                        label="Уведомления в кабинете"
                        checked={Boolean(channels.in_app)}
                        onChange={(e) => setChannels((c) => ({ ...c, in_app: e.target.checked }))}
                      />
                      <Switch
                        label="Двухфакторная защита (2FA)"
                        checked={profileForm.two_factor_enabled}
                        onChange={(e) => setProfileForm((p) => ({ ...p, two_factor_enabled: e.target.checked }))}
                      />
                    </div>
                    <div className="flex items-center justify-between p-3 rounded-lg border text-xs" style={{ borderColor: 'var(--restavo-border)' }}>
                      <div>
                        <div className="font-semibold">Браузерные Web Push-уведомления</div>
                        <div style={{ color: 'var(--restavo-muted)' }}>
                          Статус браузера:{' '}
                          {pushStatus === 'granted'
                            ? 'Разрешено'
                            : pushStatus === 'denied'
                            ? 'Заблокировано в браузере'
                            : pushStatus === 'default'
                            ? 'Не запрошено'
                            : 'Не поддерживается'}
                        </div>
                      </div>
                      <Button size="xs" variant="light" onClick={requestBrowserPush}>
                        {pushStatus === 'granted' ? 'Включено' : 'Разрешить Web Push'}
                      </Button>
                    </div>
                    <Button type="submit">Сохранить настройки профиля</Button>
                  </form>

                  <div className="lg:col-span-5 restavo-surface p-6 space-y-4">
                    <h3 className="text-base font-bold flex items-center gap-2" style={{ color: 'var(--restavo-heading)' }}>
                      <ShieldCheckBoldDuotoneIcon size={18} color="var(--restavo-primary)" />
                      <span>Активные сессии</span>
                    </h3>
                    <Stack gap="xs">
                      {sessions.map((s) => (
                        <div
                          key={s.id}
                          className="p-3.5 rounded-xl border flex items-center justify-between gap-3 text-xs"
                          style={{ borderColor: 'var(--restavo-border)', backgroundColor: 'var(--restavo-page-bg)' }}
                        >
                          <div className="min-w-0 flex-1">
                            <div className="font-semibold truncate" style={{ color: 'var(--restavo-heading)' }}>
                              {s.is_current ? 'Текущее устройство' : 'Устройство'} · {s.ip_address || 'IP скрыт'}
                            </div>
                            <div className="truncate mt-0.5" style={{ color: 'var(--restavo-muted)' }}>
                              {s.device_info}
                            </div>
                          </div>
                          {!s.is_current && (
                            <button
                              type="button"
                              onClick={() => revokeSession(s.id)}
                              className="inline-flex items-center justify-center gap-1.5 min-h-[36px] px-3 py-1.5 rounded-xl border text-xs font-semibold shrink-0 cursor-pointer transition-opacity hover:opacity-85 active:opacity-75"
                              style={{
                                borderColor: 'rgba(239, 68, 68, 0.38)',
                                backgroundColor: 'rgba(239, 68, 68, 0.12)',
                                color: '#F87171',
                              }}
                              aria-label="Завершить сессию"
                              title="Завершить сессию на этом устройстве"
                            >
                              <TrashBinTrashBoldDuotoneIcon size={16} />
                              <span>Удалить</span>
                            </button>
                          )}
                        </div>
                      ))}
                    </Stack>

                    <Divider label="Сервисный Telegram-бот RESTAVO" labelPosition="left" />
                    <div className="p-3.5 rounded-lg text-xs space-y-2" style={{ backgroundColor: 'var(--restavo-section-bg)' }}>
                      <div className="font-semibold" style={{ color: 'var(--restavo-heading)' }}>
                        Привязка Telegram для владельца
                      </div>
                      <p style={{ color: 'var(--restavo-muted)' }}>
                        Укажите свой @username в форме слева и откройте сервисного бота RESTAVO, чтобы просматривать статус запуска, остаток дней подписки и получать мгновенные уведомления.
                      </p>
                      <div className="font-mono-num text-[11px]" style={{ color: 'var(--restavo-primary)' }}>
                        @restavo_cabinet_bot · /link_{user.id}
                      </div>
                    </div>
                  </div>
                </div>
              )}
            </>
          )}
        </main>
      </div>

      {/* Mobile Fixed Bottom Navigation Bar */}
      <nav
        aria-label="Нижнее меню кабинета"
        className="lg:hidden fixed bottom-0 inset-x-0 z-30 h-16 border-t grid grid-cols-5 backdrop-blur-md"
        style={{
          backgroundColor: 'var(--restavo-header-bg)',
          borderColor: 'var(--restavo-border)',
        }}
      >
        {navItems.map((item) => {
          const active = tab === item.id;
          return (
            <button
              key={`mob-${item.id}`}
              type="button"
              onClick={() => selectTab(item.id)}
              className="flex flex-col items-center justify-center gap-1 border-0 bg-transparent cursor-pointer px-1"
              style={{
                color: active ? 'var(--restavo-primary)' : 'var(--restavo-muted)',
              }}
            >
              {item.icon}
              <span className="text-[11px] font-semibold leading-none whitespace-nowrap">{item.shortLabel}</span>
            </button>
          );
        })}
      </nav>

      {/* Create Ticket Modal */}
      <Modal opened={newTicketOpen} onClose={() => setNewTicketOpen(false)} centered title="Новое обращение в поддержку">
        <form onSubmit={handleCreateTicket}>
          <Stack gap="sm">
            <TextInput label="Тема" required value={ticketSubject} onChange={(e) => setTicketSubject(e.target.value)} />
            <Select
              label="Категория"
              value={ticketCategory}
              onChange={(v) => v && setTicketCategory(v)}
              data={[
                { value: 'technical', label: 'Техническая поддержка' },
                { value: 'billing', label: 'Оплата и подписка' },
                { value: 'onboarding', label: 'Запуск и анкета' },
                { value: 'addon', label: 'RESTAVO Mini и модули' },
                { value: 'design', label: 'Оформление сайта' },
              ]}
            />
            <Textarea label="Сообщение" required autosize minRows={5} value={ticketMessage} onChange={(e) => setTicketMessage(e.target.value)} />
            <Button type="submit">Отправить обращение</Button>
          </Stack>
        </form>
      </Modal>
    </div>
  );
}
