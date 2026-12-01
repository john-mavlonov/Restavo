import React, { useCallback, useEffect, useState } from 'react';
import {
  Alert,
  Button,
  Checkbox,
  Code,
  Divider,
  Drawer,
  Modal,
  NumberInput,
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
  BoltCircleBoldDuotoneIcon,
  Book2BoldDuotoneIcon,
  Chart2BoldDuotoneIcon,
  ChartSquareBoldDuotoneIcon,
  ChatDotsBoldDuotoneIcon,
  CopyBoldDuotoneIcon,
  CpuBoltBoldDuotoneIcon,
  DangerTriangleBoldDuotoneIcon,
  EyeBoldDuotoneIcon,
  HeadphonesRoundBoldDuotoneIcon,
  HistoryBoldDuotoneIcon,
  Home2BoldDuotoneIcon,
  InboxInBoldDuotoneIcon,
  KeyBoldDuotoneIcon,
  LayersBoldDuotoneIcon,
  Logout2BoldDuotoneIcon,
  MoonBoldDuotoneIcon,
  Palette2BoldDuotoneIcon,
  PenNewSquareBoldDuotoneIcon,
  RefreshBoldDuotoneIcon,
  Rocket2BoldDuotoneIcon,
  Server2BoldDuotoneIcon,
  SettingsMinimalisticBoldDuotoneIcon,
  ShieldCheckBoldDuotoneIcon,
  Shop2BoldDuotoneIcon,
  Sun2BoldDuotoneIcon,
  TrashBinTrashBoldDuotoneIcon,
  UserIdBoldDuotoneIcon,
  UserPenBoldDuotoneIcon,
  UserPlusBoldDuotoneIcon,
  WalletMoneyBoldDuotoneIcon,
} from '@solar-icons/react';
import { apiRequest, daysUntil, formatRub, formatRuDate } from '../api';
import { PublicBootstrap, ThemeStore, UserProfile } from '../types';
import {
  translateBackupStatus,
  translateConnectivityStatus,
  translateEnforcementMode,
  translateOnboardingStatus,
  translatePaymentStatus,
  translateProductStatus,
  translateProviderName,
  translateRole,
  translateSiteSystemStatus,
  translateSubscriptionStatus,
  translateTicketStatus,
} from '../utils/ruLabels';
import { BrandMark, GridMenuIcon, MenuBurgerIcon } from './BrandMark';
import { ThemeEditorPanel } from './ThemeEditorPanel';
import { BlogAdminTab } from './admin/BlogAdminTab';
import { IntegrationsTab } from './admin/IntegrationsTab';
import { FinanceTab } from './admin/FinanceTab';
import { NotificationsTab } from './admin/NotificationsTab';
import { PlatformSettingsTab } from './admin/PlatformSettingsTab';
import { SiteAuditTab } from './admin/SiteAuditTab';

interface AdminConsoleProps {
  bootstrap: PublicBootstrap;
  brandName: string;
  user: UserProfile;
  colorMode: 'light' | 'dark';
  onToggleColorMode: () => void;
  onBackLanding: (previewDraft?: boolean) => void;
  onSwitchZone?: (zone: 'landing' | 'blog' | 'portal' | 'admin') => void;
  onOpenPublicBlog?: (slug?: string) => void;
  onRefreshBootstrap: () => Promise<void>;
  onLiveThemePreview: (store: ThemeStore) => void;
  onLogout: () => void;
}

type AdminTab =
  | 'overview'
  | 'finance'
  | 'users'
  | 'sites'
  | 'servers'
  | 'billing'
  | 'crm_support'
  | 'cms'
  | 'blog'
  | 'theme'
  | 'notifications'
  | 'integrations'
  | 'audit'
  | 'settings';

export function AdminConsole({
  bootstrap,
  brandName,
  user,
  colorMode,
  onToggleColorMode,
  onBackLanding,
  onSwitchZone,
  onOpenPublicBlog,
  onRefreshBootstrap,
  onLiveThemePreview,
  onLogout,
}: AdminConsoleProps) {
  const [tab, setTab] = useState<AdminTab>('overview');
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [loading, setLoading] = useState(true);
  const [data, setData] = useState<any>(null);
  const [searchQuery, setSearchQuery] = useState('');

  // Products full CRUD modal state
  const [productModalOpen, setProductModalOpen] = useState(false);
  const [editingProductCode, setEditingProductCode] = useState<string | null>(null);
  const [savingProduct, setSavingProduct] = useState(false);
  const [productForm, setProductForm] = useState({
    code: '',
    name: '',
    subtitle: '',
    description: '',
    status: 'active' as 'active' | 'in_development' | 'hidden' | 'sale_disabled',
    featuresText: '',
  });

  // Transactions filter state
  const [paymentStatusFilter, setPaymentStatusFilter] = useState<'all' | 'succeeded' | 'pending' | 'refunded'>('all');
  const [paymentSearch, setPaymentSearch] = useState('');

  // Create custom subscription plan modal state
  const [createPlanOpen, setCreatePlanOpen] = useState(false);
  const [creatingPlan, setCreatingPlan] = useState(false);
  const [newPlanForm, setNewPlanForm] = useState({
    code: '',
    name: '',
    target_audience: 'Ресторан или доставка',
    description: '',
    monthly_price: 9900,
    setup_fee: 49900,
    featuresText: 'Мобильное приложение iOS и Android\nВеб-сайт и Telegram Mini App\nИнтеграция с iiko / r_keeper\nPush-уведомления и акции',
    note: '',
    is_featured: false,
    is_visible: true,
  });

  // Site / Stage / Subscription modal state
  const [editingSite, setEditingSite] = useState<any>(null);
  const [stageForm, setStageForm] = useState({ stage_code: '', domain: '', demo_url: '', comment: '', onboarding_revision_note: '' });
  const [subForm, setSubForm] = useState({ status: 'active', enforcement_mode: 'orders_disabled', addDays: 0, personal_price: '' as string | number, hasMini: false });

  // Enrollment token & Rice-Roll simulator
  const [enrollResult, setEnrollResult] = useState<{ siteId: number; token: string; expiresAt: string } | null>(null);
  const [simToken, setSimToken] = useState('');
  const [simDomain, setSimDomain] = useState('pasta.neapol-pizza.ru');
  const [simVersion, setSimVersion] = useState('1.4.2');
  const [simRegistered, setSimRegistered] = useState<any>(null);
  const [verifyOutput, setVerifyOutput] = useState<any>(null);

  // Promocode form
  const [promoCode, setPromoCode] = useState('');
  const [promoType, setPromoType] = useState<'percent' | 'fixed'>('percent');
  const [promoVal, setPromoVal] = useState(10);

  // Support tickets in admin
  const [adminTickets, setAdminTickets] = useState<any[]>([]);
  const [selectedTicketId, setSelectedTicketId] = useState<number | null>(null);
  const [ticketThread, setTicketThread] = useState<any[]>([]);
  const [adminReply, setAdminReply] = useState('');
  const [isInternalNote, setIsInternalNote] = useState(false);

  // CMS section editor
  const [selectedCmsKey, setSelectedCmsKey] = useState<string>('hero');
  const [cmsDraft, setCmsDraft] = useState<Record<string, any>>({});
  const [cmsNavLabel, setCmsNavLabel] = useState('');
  const [cmsPublishNote, setCmsPublishNote] = useState('');

  // Refund confirmation modal
  const [refundTarget, setRefundTarget] = useState<any>(null);

  // Users, Roles & Personal Subscriptions state
  const [userSearch, setUserSearch] = useState('');
  const [userRoleFilter, setUserRoleFilter] = useState<'all' | 'customer' | 'manager' | 'admin'>('all');
  const [createUserOpen, setCreateUserOpen] = useState(false);
  const [creatingUser, setCreatingUser] = useState(false);
  const [newUserForm, setNewUserForm] = useState({
    email: '',
    password: '',
    role: 'customer' as 'customer' | 'manager' | 'admin' | 'super_admin',
    first_name: '',
    last_name: '',
    phone: '',
    telegram_username: '',
    company_name: '',
    client_type: 'ip' as 'ip' | 'ooo' | 'individual',
  });
  const [issuedCredentials, setIssuedCredentials] = useState<{
    user: any;
    email: string;
    password: string;
  } | null>(null);

  const [editingUser, setEditingUser] = useState<any>(null);
  const [savingUser, setSavingUser] = useState(false);
  const [editUserForm, setEditUserForm] = useState({
    role: 'customer' as 'customer' | 'manager' | 'admin' | 'super_admin',
    first_name: '',
    last_name: '',
    phone: '',
    telegram_username: '',
    company_name: '',
    newPassword: '',
  });

  const [assignSubUser, setAssignSubUser] = useState<any>(null);
  const [assigningSub, setAssigningSub] = useState(false);
  const [assignSubForm, setAssignSubForm] = useState({
    siteName: '',
    venueType: 'Ресторан доставки',
    domain: '',
    planCode: 'custom',
    customTitle: 'Персональная подписка',
    customTerms: '',
    monthlyPrice: 6900,
    setupFee: 0,
    periodMonths: 1,
    includeMini: false,
    provider: 'yookassa' as string,
    initialStatus: 'pending' as 'pending' | 'active',
  });

  const loadOverview = useCallback(async () => {
    setLoading(true);
    try {
      const [ov, tk] = await Promise.all([
        apiRequest('/api/admin/overview'),
        apiRequest<{ tickets: any[] }>('/api/tickets'),
      ]);
      setData(ov);
      setAdminTickets(tk.tickets);
    } catch (err: any) {
      notifications.show({ title: 'Ошибка загрузки админ-панели', message: err.message, color: 'red' });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadOverview();
  }, [loadOverview]);

  async function handleSaveThemePolicy(policy: {
    allow_dark_theme: boolean;
    allow_light_theme: boolean;
    default_theme_mode: 'dark' | 'light';
  }) {
    await Promise.all([
      apiRequest('/api/admin/settings/allow_dark_theme', { method: 'PUT', body: { value: policy.allow_dark_theme } }),
      apiRequest('/api/admin/settings/allow_light_theme', { method: 'PUT', body: { value: policy.allow_light_theme } }),
      apiRequest('/api/admin/settings/default_theme_mode', { method: 'PUT', body: { value: policy.default_theme_mode } }),
    ]);
    await Promise.all([onRefreshBootstrap(), loadOverview()]);
  }

  function openProductModal(prod?: any) {
    if (prod) {
      setEditingProductCode(prod.code);
      setProductForm({
        code: prod.code,
        name: prod.name || '',
        subtitle: prod.subtitle || '',
        description: prod.description || '',
        status: prod.status || 'active',
        featuresText: Array.isArray(prod.features) ? prod.features.join('\n') : '',
      });
    } else {
      setEditingProductCode(null);
      setProductForm({
        code: '',
        name: '',
        subtitle: '',
        description: '',
        status: 'active',
        featuresText: 'Запуск под ключ за 3 дня\nЕдиное меню и корзина\nТехподдержка 24/7',
      });
    }
    setProductModalOpen(true);
  }

  async function handleSaveProduct(e: React.FormEvent) {
    e.preventDefault();
    if (!productForm.name.trim()) {
      notifications.show({ title: 'Укажите название продукта', message: 'Поле названия обязательно.', color: 'yellow' });
      return;
    }
    const features = productForm.featuresText
      .split('\n')
      .map((l) => l.trim())
      .filter(Boolean);
    setSavingProduct(true);
    try {
      if (editingProductCode) {
        await apiRequest(`/api/admin/products/${encodeURIComponent(editingProductCode)}`, {
          method: 'PATCH',
          body: {
            name: productForm.name.trim(),
            subtitle: productForm.subtitle.trim(),
            description: productForm.description.trim(),
            status: productForm.status,
            features,
          },
        });
        notifications.show({ title: 'Продукт обновлён', message: `«${productForm.name.trim()}» синхронизирован с лендингом.`, color: 'green' });
      } else {
        const code =
          (productForm.code.trim() || productForm.name.trim())
            .toLowerCase()
            .replace(/[^a-z0-9_-]+/g, '_')
            .replace(/^_+|_+$/g, '') || `prod_${Date.now().toString(36)}`;
        await apiRequest('/api/admin/products', {
          method: 'POST',
          body: {
            code,
            name: productForm.name.trim(),
            subtitle: productForm.subtitle.trim(),
            description: productForm.description.trim(),
            status: productForm.status,
            features,
          },
        });
        notifications.show({ title: 'Продукт создан', message: `«${productForm.name.trim()}» добавлен в каталог.`, color: 'green' });
      }
      setProductModalOpen(false);
      await Promise.all([onRefreshBootstrap(), loadOverview()]);
    } catch (err: any) {
      notifications.show({ title: 'Ошибка сохранения продукта', message: err.message, color: 'red' });
    } finally {
      setSavingProduct(false);
    }
  }

  async function handleDeleteProduct(prod: any) {
    try {
      await apiRequest(`/api/admin/products/${encodeURIComponent(prod.code)}`, { method: 'DELETE' });
      notifications.show({ title: 'Продукт удалён', message: prod.name, color: 'gray' });
      await Promise.all([onRefreshBootstrap(), loadOverview()]);
    } catch (err: any) {
      notifications.show({ title: 'Не удалось удалить продукт', message: err.message, color: 'red' });
    }
  }

  async function handleCreatePlan(e: React.FormEvent) {
    e.preventDefault();
    const features = newPlanForm.featuresText
      .split('\n')
      .map((line) => line.trim())
      .filter(Boolean);
    if (!newPlanForm.name.trim()) {
      notifications.show({ title: 'Укажите название тарифа', message: 'Введите название новой подписки.', color: 'yellow' });
      return;
    }
    const generatedCode = (newPlanForm.code.trim() || newPlanForm.name.trim())
      .toLowerCase()
      .replace(/[^a-z0-9_-]+/g, '_')
      .replace(/^_+|_+$/g, '') || `plan_${Date.now().toString(36)}`;

    setCreatingPlan(true);
    try {
      await apiRequest('/api/admin/plans', {
        method: 'POST',
        body: {
          code: generatedCode,
          name: newPlanForm.name.trim(),
          target_audience: newPlanForm.target_audience.trim() || 'Для бизнеса',
          description: newPlanForm.description.trim() || 'Индивидуальный тариф подписки',
          monthly_price: Number(newPlanForm.monthly_price) || 0,
          setup_fee: Number(newPlanForm.setup_fee) || 0,
          features: features.length > 0 ? features : ['Поддержка и обновления', 'Выделенный сервер'],
          note: newPlanForm.note.trim(),
          is_featured: newPlanForm.is_featured,
          is_visible: newPlanForm.is_visible,
        },
      });
      setCreatePlanOpen(false);
      setNewPlanForm({
        code: '',
        name: '',
        target_audience: 'Ресторан или доставка',
        description: '',
        monthly_price: 9900,
        setup_fee: 49900,
        featuresText: 'Мобильное приложение iOS и Android\nВеб-сайт и Telegram Mini App\nИнтеграция с iiko / r_keeper\nPush-уведомления и акции',
        note: '',
        is_featured: false,
        is_visible: true,
      });
      await Promise.all([onRefreshBootstrap(), loadOverview()]);
      notifications.show({
        title: 'Собственный тариф создан',
        message: 'Новая подписка добавлена в блок тарифов лендинга с сохранением фирменного стиля.',
        color: 'green',
      });
    } catch (err: any) {
      notifications.show({ title: 'Ошибка создания тарифа', message: err.message, color: 'red' });
    } finally {
      setCreatingPlan(false);
    }
  }

  async function copyToClipboard(text: string, label = 'Скопировано в буфер обмена') {
    try {
      await navigator.clipboard.writeText(text);
      notifications.show({ title: label, message: 'Текст готов для вставки.', color: 'green', autoClose: 2400 });
    } catch {
      notifications.show({ title: 'Не удалось скопировать', message: 'Выделите текст вручную.', color: 'yellow' });
    }
  }

  async function handleCreateUser(e: React.FormEvent) {
    e.preventDefault();
    setCreatingUser(true);
    try {
      const res = await apiRequest<{ user: any; issuedPassword: string }>('/api/admin/users', {
        method: 'POST',
        body: newUserForm,
      });
      setIssuedCredentials({
        user: res.user,
        email: res.user.email,
        password: res.issuedPassword,
      });
      setNewUserForm({
        email: '',
        password: '',
        role: 'customer',
        first_name: '',
        last_name: '',
        phone: '',
        telegram_username: '',
        company_name: '',
        client_type: 'ip',
      });
      notifications.show({
        title: 'Пользователь создан',
        message: `Аккаунт ${res.user.email} (${translateRole(res.user.role)}) готов — передайте клиенту данные для входа или сразу прикрепите подписку.`,
        color: 'green',
      });
      await loadOverview();
    } catch (err: any) {
      notifications.show({ title: 'Ошибка создания пользователя', message: err.message, color: 'red' });
    } finally {
      setCreatingUser(false);
    }
  }

  function openEditUserModal(u: any) {
    setEditingUser(u);
    setEditUserForm({
      role: u.role || 'customer',
      first_name: u.first_name || '',
      last_name: u.last_name || '',
      phone: u.phone || '',
      telegram_username: u.telegram_username || '',
      company_name: u.company_name || '',
      newPassword: '',
    });
  }

  async function handleSaveUserEdit(e: React.FormEvent) {
    e.preventDefault();
    if (!editingUser) return;
    setSavingUser(true);
    try {
      await apiRequest(`/api/admin/users/${editingUser.id}`, {
        method: 'PATCH',
        body: editUserForm,
      });
      notifications.show({
        title: 'Данные пользователя обновлены',
        message: editUserForm.newPassword.trim()
          ? `Профиль, роль и новый пароль для ${editingUser.email} сохранены.`
          : `Профиль и роль для ${editingUser.email} сохранены.`,
        color: 'green',
      });
      setEditingUser(null);
      await loadOverview();
    } catch (err: any) {
      notifications.show({ title: 'Ошибка обновления пользователя', message: err.message, color: 'red' });
    } finally {
      setSavingUser(false);
    }
  }

  function openAssignSubModal(u: any) {
    setAssignSubUser(u);
    setAssignSubForm({
      siteName: u.company_name || `Проект ${u.first_name || ''}`.trim() || 'Новый ресторан',
      venueType: 'Ресторан доставки',
      domain: '',
      planCode: 'custom',
      customTitle: 'Персональная подписка',
      customTerms: '',
      monthlyPrice: 6900,
      setupFee: 0,
      periodMonths: 1,
      includeMini: false,
      provider: 'yookassa',
      initialStatus: 'pending',
    });
  }

  async function handleAssignSubscription(e: React.FormEvent) {
    e.preventDefault();
    if (!assignSubUser) return;
    setAssigningSub(true);
    try {
      const res = await apiRequest<any>(`/api/admin/users/${assignSubUser.id}/assign-subscription`, {
        method: 'POST',
        body: {
          ...assignSubForm,
          monthlyPrice: Number(assignSubForm.monthlyPrice) || 0,
          setupFee: Number(assignSubForm.setupFee) || 0,
          periodMonths: Number(assignSubForm.periodMonths) || 1,
        },
      });
      notifications.show({
        title: assignSubForm.initialStatus === 'active' ? 'Подписка назначена и активирована' : 'Персональная подписка выставлена к оплате',
        message: `Заказ ${res.orderNumber} (${formatRub(res.totalAmount)}) прикреплён к ${assignSubUser.email} и сразу отобразится в его личном кабинете.`,
        color: 'green',
      });
      setAssignSubUser(null);
      await loadOverview();
    } catch (err: any) {
      notifications.show({ title: 'Ошибка назначения подписки', message: err.message, color: 'red' });
    } finally {
      setAssigningSub(false);
    }
  }

  // Sync CMS editor when selected section changes
  useEffect(() => {
    const sec = bootstrap.cmsSections.find((s) => s.section_key === selectedCmsKey);
    if (sec) {
      setCmsDraft(sec.draft || {});
      setCmsNavLabel(sec.nav_label || '');
    }
  }, [selectedCmsKey, bootstrap.cmsSections]);

  useEffect(() => {
    if (selectedTicketId) {
      apiRequest<{ messages: any[] }>(`/api/tickets/${selectedTicketId}/messages`)
        .then((res) => setTicketThread(res.messages))
        .catch(() => {});
    }
  }, [selectedTicketId]);

  const stageMap = new Map(bootstrap.stages.map((s) => [s.code, s]));

  function openSiteEditor(site: any) {
    setEditingSite(site);
    setStageForm({
      stage_code: site.stage_code,
      domain: site.domain || '',
      demo_url: site.demo_url || '',
      comment: '',
      onboarding_revision_note: '',
    });
    setSubForm({
      status: site.sub_status || 'active',
      enforcement_mode: site.enforcement_mode || 'orders_disabled',
      addDays: 0,
      personal_price: site.personal_price ?? '',
      hasMini: Boolean(site.addons?.includes('restavo_mini')),
    });
  }

  async function saveSiteChanges() {
    if (!editingSite) return;
    try {
      await apiRequest(`/api/admin/sites/${editingSite.id}`, {
        method: 'PATCH',
        body: {
          stage_code: stageForm.stage_code,
          domain: stageForm.domain,
          demo_url: stageForm.demo_url,
          comment: stageForm.comment || undefined,
          onboarding_revision_note: stageForm.onboarding_revision_note || undefined,
        },
      });
      if (editingSite.subscription_id) {
        const nextAddons = subForm.hasMini
          ? Array.from(new Set([...(editingSite.addons || []), 'restavo_mini']))
          : (editingSite.addons || []).filter((a: string) => a !== 'restavo_mini');
        await apiRequest(`/api/admin/subscriptions/${editingSite.subscription_id}`, {
          method: 'PATCH',
          body: {
            status: subForm.status,
            enforcement_mode: subForm.enforcement_mode,
            addDays: Number(subForm.addDays) || 0,
            personal_price: subForm.personal_price === '' ? null : Number(subForm.personal_price),
            addons: nextAddons,
          },
        });
      }
      setEditingSite(null);
      notifications.show({ title: 'Изменения сохранены', message: 'Сайт, подписка и лицензия обновлены.', color: 'green' });
      await loadOverview();
    } catch (err: any) {
      notifications.show({ title: 'Ошибка сохранения', message: err.message, color: 'red' });
    }
  }

  async function generateEnrollmentToken(siteId: number) {
    try {
      const res = await apiRequest<{ token: string; expiresAt: string }>(`/api/admin/sites/${siteId}/enrollment-token`, {
        method: 'POST',
      });
      setEnrollResult({ siteId, token: res.token, expiresAt: res.expiresAt });
      setSimToken(res.token);
      notifications.show({ title: 'Одноразовый токен создан', message: 'Токен действует 24 часа и аннулируется после первой привязки.', color: 'green' });
    } catch (err: any) {
      notifications.show({ title: 'Ошибка генерации токена', message: err.message, color: 'red' });
    }
  }

  async function runInstanceRegistrationSim() {
    try {
      const res = await apiRequest('/api/instances/register', {
        method: 'POST',
        body: { enrollmentToken: simToken, domain: simDomain, appVersion: simVersion },
      });
      setSimRegistered(res);
      notifications.show({
        title: 'Экземпляр Rice-Roll зарегистрирован',
        message: `Выдан ID ${res.instanceUid} и подписанная лицензия Ed25519.`,
        color: 'green',
      });
      await loadOverview();
    } catch (err: any) {
      notifications.show({ title: 'Ошибка регистрации экземпляра', message: err.message, color: 'red' });
    }
  }

  async function runOfflineLeaseVerify(token: string) {
    try {
      const res = await apiRequest('/api/instances/verify-lease', {
        method: 'POST',
        body: { token },
      });
      setVerifyOutput(res);
    } catch (err: any) {
      notifications.show({ title: 'Ошибка проверки подписи', message: err.message, color: 'red' });
    }
  }

  async function runHttpProbe(instanceId: number) {
    try {
      const res = await apiRequest(`/api/admin/instances/${instanceId}/probe`, { method: 'POST' });
      notifications.show({
        title: `Проверка ${res.checkedUrl}`,
        message: `Статус: ${translateConnectivityStatus(res.status)} · HTTP ${res.httpCode || 'нет ответа'} · ${res.responseTimeMs} мс`,
        color: res.status === 'online' ? 'green' : 'yellow',
      });
      await loadOverview();
    } catch (err: any) {
      notifications.show({ title: 'Проверка отклонена', message: err.message, color: 'red' });
    }
  }

  async function handleSaveCmsSection() {
    try {
      await apiRequest(`/api/admin/cms/sections/${selectedCmsKey}`, {
        method: 'PATCH',
        body: { nav_label: cmsNavLabel, draft: cmsDraft },
      });
      await onRefreshBootstrap();
      notifications.show({ title: 'Черновик секции сохранён', message: 'Нажмите «Опубликовать», чтобы обновить публичный сайт.' });
    } catch (err: any) {
      notifications.show({ title: 'Ошибка CMS', message: err.message, color: 'red' });
    }
  }

  async function handleToggleSectionVisibility(secKey: string, nextVal: boolean) {
    await apiRequest(`/api/admin/cms/sections/${secKey}`, {
      method: 'PATCH',
      body: { is_visible: nextVal },
    });
    await onRefreshBootstrap();
    notifications.show({
      title: nextVal ? 'Секция включена' : 'Секция скрыта',
      message: 'Навигация и структура лендинга синхронизированы.',
    });
  }

  async function handlePublishCms() {
    await apiRequest('/api/admin/cms/publish', {
      method: 'POST',
      body: { note: cmsPublishNote || 'Публикация изменений лендинга' },
    });
    setCmsPublishNote('');
    await Promise.all([onRefreshBootstrap(), loadOverview()]);
    notifications.show({ title: 'Лендинг опубликован', message: 'Новая версия доступна посетителям.', color: 'green' });
  }

  async function handleRollbackCms(revId: number) {
    await apiRequest(`/api/admin/cms/rollback/${revId}`, { method: 'POST' });
    await Promise.all([onRefreshBootstrap(), loadOverview()]);
    notifications.show({ title: 'Версия восстановлена', message: 'Предыдущий снимок лендинга возвращён.', color: 'green' });
  }

  const navGroups: Array<{
    group: string;
    items: Array<{ id: AdminTab; label: string; shortLabel: string; icon: React.ReactNode }>;
  }> = [
    {
      group: 'Операции',
      items: [
        { id: 'overview', label: 'Обзор и P&L', shortLabel: 'Обзор', icon: <Chart2BoldDuotoneIcon size={18} /> },
        { id: 'finance', label: 'Доходы и расходы', shortLabel: 'Финансы', icon: <ChartSquareBoldDuotoneIcon size={18} /> },
        { id: 'users', label: 'Пользователи и доступы', shortLabel: 'Люди', icon: <UserIdBoldDuotoneIcon size={18} /> },
        { id: 'sites', label: 'Сайты и подписки', shortLabel: 'Сайты', icon: <Shop2BoldDuotoneIcon size={18} /> },
        { id: 'servers', label: 'Серверы и лицензии', shortLabel: 'Серверы', icon: <Server2BoldDuotoneIcon size={18} /> },
        { id: 'billing', label: 'Тарифы и платежи', shortLabel: 'Биллинг', icon: <WalletMoneyBoldDuotoneIcon size={18} /> },
        { id: 'crm_support', label: 'CRM и поддержка', shortLabel: 'CRM', icon: <HeadphonesRoundBoldDuotoneIcon size={18} /> },
      ],
    },
    {
      group: 'Витрина и дизайн',
      items: [
        { id: 'cms', label: 'CMS лендинга', shortLabel: 'CMS', icon: <LayersBoldDuotoneIcon size={18} /> },
        { id: 'blog', label: 'Блог', shortLabel: 'Блог', icon: <Book2BoldDuotoneIcon size={18} /> },
        { id: 'theme', label: 'Дизайн и блоки', shortLabel: 'Дизайн', icon: <Palette2BoldDuotoneIcon size={18} /> },
      ],
    },
    {
      group: 'Система',
      items: [
        { id: 'integrations', label: 'Интеграции', shortLabel: 'Интеграции', icon: <BoltCircleBoldDuotoneIcon size={18} /> },
        { id: 'notifications', label: 'Уведомления и рассылки', shortLabel: 'Рассылки', icon: <BellBoldDuotoneIcon size={18} /> },
        { id: 'audit', label: 'Аудит сайта', shortLabel: 'Аудит', icon: <ShieldCheckBoldDuotoneIcon size={18} /> },
        { id: 'settings', label: 'Настройки', shortLabel: 'Настройки', icon: <SettingsMinimalisticBoldDuotoneIcon size={18} /> },
      ],
    },
  ];

  const navItems = navGroups.flatMap((g) => g.items);
  const mobileQuickTabs: AdminTab[] = ['overview', 'finance', 'sites', 'settings'];
  const adminInitials = `${(user.first_name || 'A')[0] || ''}${(user.last_name || '')[0] || ''}`.toUpperCase();

  function selectAdminTab(next: AdminTab) {
    setTab(next);
    setMobileNavOpen(false);
  }

  return (
    <div
      className="min-h-screen flex"
      style={{ backgroundColor: 'var(--restavo-page-bg)', color: 'var(--restavo-body)' }}
    >
      {/* Admin Fixed Grouped Sidebar (264px) */}
      <aside
        className="hidden lg:flex w-[264px] shrink-0 flex-col sticky top-0 h-screen border-r p-4 overflow-y-auto"
        style={{ backgroundColor: 'var(--restavo-card-bg)', borderColor: 'var(--restavo-border)' }}
      >
        <div className="px-2 py-2 mb-4">
          <BrandMark name={brandName} />
          <div className="text-xs mt-1.5" style={{ color: 'var(--restavo-muted)' }}>
            Центральная админ-панель
          </div>
          {bootstrap.settings?.domain_routing?.admin_domain && (
            <div className="text-[11px] font-mono-num mt-0.5 truncate opacity-75" style={{ color: 'var(--restavo-muted)' }}>
              {bootstrap.settings.domain_routing.admin_domain}
            </div>
          )}
        </div>

        <nav className="space-y-4 flex-1" aria-label="Разделы администрирования">
          {navGroups.map((group) => (
            <div key={group.group} className="space-y-1">
              <div
                className="px-3 text-[11px] font-bold uppercase tracking-wider mb-1"
                style={{ color: 'var(--restavo-muted)' }}
              >
                {group.group}
              </div>
              {group.items.map((item) => {
                const active = tab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => selectAdminTab(item.id)}
                    className="w-full flex items-center gap-3 px-3 py-2 text-sm font-semibold rounded-xl transition-all cursor-pointer border-0 text-left whitespace-nowrap"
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
            </div>
          ))}
        </nav>

        <div className="pt-4 mt-4 border-t space-y-3" style={{ borderColor: 'var(--restavo-border)' }}>
          <div
            className="flex items-center gap-2.5 p-2.5 rounded-xl border"
            style={{ borderColor: 'var(--restavo-border)', backgroundColor: 'var(--restavo-page-bg)' }}
          >
            <div
              className="w-9 h-9 rounded-lg flex items-center justify-center text-xs font-extrabold shrink-0"
              style={{ backgroundColor: 'var(--restavo-primary)', color: '#FFFFFF' }}
            >
              {adminInitials}
            </div>
            <div className="min-w-0 flex-1">
              <div className="text-xs font-bold truncate" style={{ color: 'var(--restavo-heading)' }}>
                {user.first_name} {user.last_name}
              </div>
              <div className="text-[11px] truncate" style={{ color: 'var(--restavo-muted)' }}>
                {translateRole(user.role)}
              </div>
            </div>
          </div>

          <div className="flex items-center justify-between">
            <button
              type="button"
              onClick={onToggleColorMode}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium cursor-pointer bg-transparent border-0 hover:opacity-80"
              style={{ color: 'var(--restavo-muted)' }}
              title="Переключить тему"
            >
              {colorMode === 'dark' ? <Sun2BoldDuotoneIcon size={17} /> : <MoonBoldDuotoneIcon size={17} />}
              <span>{colorMode === 'dark' ? 'Светлая' : 'Тёмная'}</span>
            </button>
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

      {/* Mobile & Tablet Slide-Out Admin Drawer */}
      <Drawer
        opened={mobileNavOpen}
        onClose={() => setMobileNavOpen(false)}
        position="left"
        size="84%"
        withCloseButton
        title={<BrandMark name={brandName} />}
      >
        <div className="space-y-5 pb-6">
          <div
            className="flex items-center gap-3 p-3 rounded-xl border"
            style={{ borderColor: 'var(--restavo-border)', backgroundColor: 'var(--restavo-page-bg)' }}
          >
            <div
              className="w-10 h-10 rounded-lg flex items-center justify-center text-sm font-extrabold shrink-0"
              style={{ backgroundColor: 'var(--restavo-primary)', color: '#FFFFFF' }}
            >
              {adminInitials}
            </div>
            <div className="min-w-0">
              <div className="text-sm font-bold truncate" style={{ color: 'var(--restavo-heading)' }}>
                {user.first_name} {user.last_name}
              </div>
              <div className="text-xs truncate" style={{ color: 'var(--restavo-muted)' }}>
                {user.email} · {translateRole(user.role)}
              </div>
            </div>
          </div>

          <nav className="space-y-4">
            {navGroups.map((group) => (
              <div key={`m-${group.group}`} className="space-y-1">
                <div
                  className="px-3 text-[11px] font-bold uppercase tracking-wider"
                  style={{ color: 'var(--restavo-muted)' }}
                >
                  {group.group}
                </div>
                {group.items.map((item) => {
                  const active = tab === item.id;
                  return (
                    <button
                      key={`m-${item.id}`}
                      type="button"
                      onClick={() => selectAdminTab(item.id)}
                      className="w-full flex items-center gap-3 px-3.5 py-2.5 text-sm font-semibold rounded-xl transition-colors cursor-pointer border-0 text-left"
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
              </div>
            ))}
          </nav>

          <div className="space-y-2 pt-4 border-t" style={{ borderColor: 'var(--restavo-border)' }}>
            <Button
              fullWidth
              size="sm"
              variant="default"
              leftSection={<EyeBoldDuotoneIcon size={16} />}
              onClick={() => {
                setMobileNavOpen(false);
                onBackLanding(true);
              }}
            >
              Предпросмотр черновика
            </Button>
            <Button
              fullWidth
              size="sm"
              variant="light"
              leftSection={<Home2BoldDuotoneIcon size={16} />}
              onClick={() => {
                setMobileNavOpen(false);
                onBackLanding(false);
              }}
            >
              Публичный сайт
            </Button>
            <div className="grid grid-cols-2 gap-2 pt-1">
              <Button
                size="xs"
                variant="subtle"
                onClick={onToggleColorMode}
                leftSection={colorMode === 'dark' ? <Sun2BoldDuotoneIcon size={16} /> : <MoonBoldDuotoneIcon size={16} />}
              >
                {colorMode === 'dark' ? 'Светлая' : 'Тёмная'}
              </Button>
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

      {/* Main Admin Workspace */}
      <div className="flex-1 flex flex-col min-w-0">
        <header
          className="sticky top-0 z-20 h-16 px-4 sm:px-6 border-b flex items-center justify-between gap-2.5 backdrop-blur-md"
          style={{ backgroundColor: 'var(--restavo-header-bg)', borderColor: 'var(--restavo-border)' }}
        >
          <div className="flex items-center gap-2.5 sm:gap-3 text-sm min-w-0 flex-1">
            <button
              type="button"
              onClick={() => setMobileNavOpen(true)}
              className="lg:hidden w-10 h-10 rounded-xl border flex items-center justify-center shrink-0 cursor-pointer"
              style={{
                backgroundColor: 'var(--restavo-card-bg)',
                borderColor: 'var(--restavo-border)',
                color: 'var(--restavo-heading)',
              }}
              aria-label="Открыть меню администратора"
            >
              <MenuBurgerIcon size={20} />
            </button>
            <button
              type="button"
              onClick={() => onBackLanding(false)}
              className="hidden md:inline-flex items-center gap-1.5 text-xs cursor-pointer bg-transparent border-0 whitespace-nowrap shrink-0"
              style={{ color: 'var(--restavo-muted)' }}
            >
              <Home2BoldDuotoneIcon size={16} />
              <span>Публичный сайт</span>
            </button>
            <span className="hidden md:inline" style={{ color: 'var(--restavo-muted)' }}>/</span>
            <span className="font-bold truncate text-sm sm:text-[15px]" style={{ color: 'var(--restavo-heading)' }}>
              {navItems.find((n) => n.id === tab)?.label}
            </span>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={async () => {
                await loadOverview();
                notifications.show({ title: 'Данные обновлены', message: 'Показатели синхронизированы с сервером.', autoClose: 2200 });
              }}
              className="sm:hidden w-9 h-9 rounded-xl border flex items-center justify-center cursor-pointer"
              style={{
                backgroundColor: 'var(--restavo-section-bg)',
                borderColor: 'var(--restavo-border)',
                color: 'var(--restavo-primary)',
              }}
              aria-label="Обновить данные"
            >
              <RefreshBoldDuotoneIcon size={16} />
            </button>
            <div className="hidden sm:block">
              <Button
                size="xs"
                variant="light"
                leftSection={<RefreshBoldDuotoneIcon size={14} />}
                onClick={async () => {
                  await loadOverview();
                  notifications.show({ title: 'Данные обновлены', message: 'Показатели синхронизированы с сервером.', autoClose: 2200 });
                }}
              >
                Обновить
              </Button>
            </div>
          </div>
        </header>

        <main className="p-4 sm:p-6 pb-24 lg:pb-8 max-w-[1480px] w-full mx-auto space-y-5 sm:space-y-6">
          {loading || !data ? (
            <Stack gap="md">
              <Skeleton height={100} radius="md" />
              <Skeleton height={260} radius="md" />
            </Stack>
          ) : (
            <>
              {/* TAB 1: OVERVIEW & REAL SQL P&L FINANCIAL ANALYTICS */}
              {tab === 'overview' && (
                <Stack gap="lg">
                  <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
                    {[
                      { label: 'MRR (Ежемесячный доход)', val: formatRub(data.metrics.mrr), sub: `Из них доп. модули: ${formatRub(data.metrics.addonsMrr)}` },
                      { label: 'ARR (Годовой темп)', val: formatRub(data.metrics.arr), sub: `ARPU: ${formatRub(data.metrics.arpu)} / клиент` },
                      { label: 'Общая выручка (нетто)', val: formatRub(data.metrics.totalRevenue), sub: `Комиссии шлюзов: ${formatRub(data.metrics.totalFees)}` },
                      { label: 'Чистая прибыль / мес', val: formatRub(data.metrics.netMonthlyProfit), sub: `Расходы VPS/домены: ${formatRub(data.metrics.monthlyExpenses)}` },
                    ].map((kpi) => (
                      <div key={kpi.label} className="restavo-surface p-4 sm:p-5">
                        <div className="text-[11px] sm:text-xs mb-1" style={{ color: 'var(--restavo-muted)' }}>{kpi.label}</div>
                        <div className="text-lg sm:text-2xl font-extrabold font-mono-num" style={{ color: 'var(--restavo-heading)' }}>{kpi.val}</div>
                        <div className="text-[11px] sm:text-xs mt-1 font-mono-num" style={{ color: 'var(--restavo-muted)' }}>{kpi.sub}</div>
                      </div>
                    ))}
                  </div>

                  <div className="grid grid-cols-2 lg:grid-cols-5 gap-3 sm:gap-4">
                    <div className="restavo-surface p-4">
                      <div className="text-xs" style={{ color: 'var(--restavo-muted)' }}>Активные подписки</div>
                      <div className="text-xl font-bold font-mono-num text-emerald-500">{data.metrics.activeSubscriptions}</div>
                    </div>
                    <div className="restavo-surface p-4">
                      <div className="text-xs" style={{ color: 'var(--restavo-muted)' }}>Льготный / просрочка</div>
                      <div className="text-xl font-bold font-mono-num text-amber-500">{data.metrics.graceSubscriptions}</div>
                    </div>
                    <div className="restavo-surface p-4">
                      <div className="text-xs" style={{ color: 'var(--restavo-muted)' }}>Отток (Churn)</div>
                      <div className="text-xl font-bold font-mono-num">{data.metrics.churnRate}%</div>
                    </div>
                    <div className="restavo-surface p-4">
                      <div className="text-xs" style={{ color: 'var(--restavo-muted)' }}>Неоплаченные счета</div>
                      <div className="text-lg sm:text-xl font-bold font-mono-num">{data.metrics.unpaidCount} · {formatRub(data.metrics.unpaidAmount)}</div>
                    </div>
                    <div className="restavo-surface p-4 col-span-2 lg:col-span-1">
                      <div className="text-xs" style={{ color: 'var(--restavo-muted)' }}>Заявки CRM / Тикеты</div>
                      <div className="text-xl font-bold font-mono-num">{data.metrics.newLeads} / {data.metrics.openTickets}</div>
                    </div>
                  </div>

                  {/* Quick Financial & System Navigation (Expenses moved to Доходы и расходы) */}
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div className="restavo-surface p-5 flex flex-col justify-between gap-4">
                      <div>
                        <div className="text-sm font-bold" style={{ color: 'var(--restavo-heading)' }}>
                          Финансовый учёт: Доходы и расходы
                        </div>
                        <p className="text-xs mt-1 leading-relaxed" style={{ color: 'var(--restavo-muted)' }}>
                          Учёт доходов и операционных расходов (VPS, домены, маркетинг, сопровождение) с настраиваемыми категориями вынесен в отдельный раздел.
                        </p>
                      </div>
                      <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t" style={{ borderColor: 'var(--restavo-border)' }}>
                        <div className="text-xs font-mono-num">
                          <span style={{ color: 'var(--restavo-muted)' }}>Расходы/мес: </span>
                          <strong style={{ color: '#DC2626' }}>{formatRub(data.metrics.monthlyExpenses)}</strong>
                          <span className="mx-2" style={{ color: 'var(--restavo-muted)' }}>·</span>
                          <span style={{ color: 'var(--restavo-muted)' }}>Доп. доходы: </span>
                          <strong style={{ color: '#16A34A' }}>{formatRub(data.metrics.totalManualIncome || 0)}</strong>
                        </div>
                        <Button size="xs" onClick={() => selectAdminTab('finance')}>
                          Открыть «Доходы и расходы»
                        </Button>
                      </div>
                    </div>

                    <div className="restavo-surface p-5 flex flex-col justify-between gap-4">
                      <div>
                        <div className="text-sm font-bold" style={{ color: 'var(--restavo-heading)' }}>
                          Интеграции, уведомления и аудит
                        </div>
                        <p className="text-xs mt-1 leading-relaxed" style={{ color: 'var(--restavo-muted)' }}>
                          Подключайте Telegram-бота, платёжные шлюзы (ЮKassa, Tribute, Lava, Platega, Т-Банк), запускайте сегментированные рассылки и контролируйте единый журнал событий.
                        </p>
                      </div>
                      <div className="flex flex-wrap gap-2 pt-3 border-t" style={{ borderColor: 'var(--restavo-border)' }}>
                        <Button size="xs" variant="light" onClick={() => selectAdminTab('integrations')}>
                          Интеграции ({(data.integrations || []).filter((i: any) => i.is_enabled).length})
                        </Button>
                        <Button size="xs" variant="default" onClick={() => selectAdminTab('notifications')}>
                          Рассылки
                        </Button>
                        <Button size="xs" variant="default" onClick={() => selectAdminTab('audit')}>
                          Аудит сайта
                        </Button>
                        <Button size="xs" variant="default" onClick={() => selectAdminTab('settings')}>
                          Настройки
                        </Button>
                      </div>
                    </div>
                  </div>
                </Stack>
              )}

              {/* TAB: DEDICATED FINANCE (INCOME & EXPENSES) */}
              {tab === 'finance' && (
                <FinanceTab
                  mrr={data.metrics.mrr}
                  totalRevenue={data.metrics.totalRevenue}
                  categories={data.financeCategories || []}
                  entries={data.financeEntries || []}
                  sites={data.sites || []}
                  onRefresh={loadOverview}
                />
              )}

              {/* TAB: USERS, ROLES & PERSONAL SUBSCRIPTIONS */}
              {tab === 'users' && (
                <Stack gap="lg">
                  <div className="restavo-surface p-4 sm:p-5 space-y-4">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div className="min-w-0 flex-1">
                        <h2 className="text-base font-bold flex items-center gap-2" style={{ color: 'var(--restavo-heading)' }}>
                          <UserIdBoldDuotoneIcon size={20} color="var(--restavo-primary)" />
                          <span>Пользователи, роли и персональные подписки ({(data.users || []).length})</span>
                        </h2>
                        <p className="text-xs mt-0.5" style={{ color: 'var(--restavo-muted)' }}>
                          Создавайте аккаунты клиентам и сотрудникам, выдавайте доступ и прикрепляйте персональные подписки с индивидуальной ценой — клиент сразу увидит кнопку «Оплатить» при входе.
                        </p>
                      </div>
                      <Button
                        size="xs"
                        className="shrink-0"
                        leftSection={<UserPlusBoldDuotoneIcon size={16} />}
                        onClick={() => {
                          setIssuedCredentials(null);
                          setCreateUserOpen(true);
                        }}
                      >
                        Создать пользователя
                      </Button>
                    </div>

                    <div className="flex flex-col sm:flex-row gap-3">
                      <SegmentedControl
                        size="xs"
                        value={userRoleFilter}
                        onChange={(v) => setUserRoleFilter(v as any)}
                        data={[
                          { label: 'Все', value: 'all' },
                          { label: 'Клиенты', value: 'customer' },
                          { label: 'Менеджеры', value: 'manager' },
                          { label: 'Админы', value: 'admin' },
                        ]}
                      />
                      <TextInput
                        size="xs"
                        className="flex-1"
                        placeholder="Поиск по имени, email, компании или телефону..."
                        value={userSearch}
                        onChange={(e) => setUserSearch(e.target.value)}
                      />
                    </div>

                    {(() => {
                      const roleLabel = (r: string) =>
                        r === 'super_admin'
                          ? 'Суперадмин'
                          : r === 'admin'
                          ? 'Админ'
                          : r === 'manager'
                          ? 'Менеджер'
                          : 'Клиент';

                      const filteredUsers = (data.users || []).filter((u: any) => {
                        if (userRoleFilter === 'customer' && u.role !== 'customer') return false;
                        if (userRoleFilter === 'manager' && u.role !== 'manager') return false;
                        if (userRoleFilter === 'admin' && !['admin', 'super_admin'].includes(u.role)) return false;
                        if (userSearch.trim()) {
                          const q = userSearch.toLowerCase();
                          const hay = `${u.first_name || ''} ${u.last_name || ''} ${u.email || ''} ${u.company_name || ''} ${u.phone || ''}`.toLowerCase();
                          return hay.includes(q);
                        }
                        return true;
                      });

                      if (filteredUsers.length === 0) {
                        return (
                          <div className="p-6 text-center rounded-xl border text-xs" style={{ borderColor: 'var(--restavo-border)', color: 'var(--restavo-muted)' }}>
                            Пользователи по заданному фильтру не найдены.
                          </div>
                        );
                      }

                      return (
                        <>
                          {/* Mobile Users Cards */}
                          <div className="md:hidden space-y-3">
                            {filteredUsers.map((u: any) => (
                              <div
                                key={`muser-${u.id}`}
                                className="p-4 rounded-2xl border space-y-3"
                                style={{ borderColor: 'var(--restavo-border)', backgroundColor: 'var(--restavo-page-bg)' }}
                              >
                                <div className="flex items-start justify-between gap-2">
                                  <div className="min-w-0">
                                    <div className="font-bold text-sm truncate" style={{ color: 'var(--restavo-heading)' }}>
                                      {u.first_name} {u.last_name}
                                    </div>
                                    <div className="text-xs truncate" style={{ color: 'var(--restavo-muted)' }}>
                                      {u.email}
                                    </div>
                                    {u.company_name && (
                                      <div className="text-[11px] truncate mt-0.5" style={{ color: 'var(--restavo-muted)' }}>
                                        {u.company_name} {u.phone ? `· ${u.phone}` : ''}
                                      </div>
                                    )}
                                  </div>
                                  <span
                                    className="text-[11px] font-bold px-2.5 py-0.5 rounded-md shrink-0"
                                    style={{
                                      color: u.role === 'customer' ? 'var(--restavo-accent)' : '#10B981',
                                      backgroundColor: 'var(--restavo-section-bg)',
                                    }}
                                  >
                                    {roleLabel(u.role)}
                                  </span>
                                </div>

                                <div className="grid grid-cols-3 gap-2 text-[11px] font-mono-num">
                                  <div className="p-2 rounded-lg" style={{ backgroundColor: 'var(--restavo-section-bg)' }}>
                                    <div style={{ color: 'var(--restavo-muted)' }}>Проекты</div>
                                    <div className="font-bold">{u.sites_count || 0}</div>
                                  </div>
                                  <div className="p-2 rounded-lg" style={{ backgroundColor: 'var(--restavo-section-bg)' }}>
                                    <div style={{ color: 'var(--restavo-muted)' }}>К оплате</div>
                                    <div className="font-bold" style={{ color: (u.pending_payments_count || 0) > 0 ? '#F59E0B' : 'inherit' }}>
                                      {u.pending_payments_count || 0}
                                    </div>
                                  </div>
                                  <div className="p-2 rounded-lg" style={{ backgroundColor: 'var(--restavo-section-bg)' }}>
                                    <div style={{ color: 'var(--restavo-muted)' }}>Оплачено</div>
                                    <div className="font-bold truncate">{formatRub(u.total_paid || 0)}</div>
                                  </div>
                                </div>

                                <div className="grid grid-cols-2 gap-2">
                                  <Button
                                    size="xs"
                                    variant="light"
                                    leftSection={<WalletMoneyBoldDuotoneIcon size={14} />}
                                    onClick={() => openAssignSubModal(u)}
                                  >
                                    Подписка
                                  </Button>
                                  <Button
                                    size="xs"
                                    variant="default"
                                    leftSection={<UserPenBoldDuotoneIcon size={14} />}
                                    onClick={() => openEditUserModal(u)}
                                  >
                                    Изменить
                                  </Button>
                                </div>
                              </div>
                            ))}
                          </div>

                          {/* Desktop Users Table */}
                          <div className="hidden md:block overflow-x-auto">
                            <Table striped highlightOnHover>
                              <Table.Thead>
                                <Table.Tr>
                                  <Table.Th>Пользователь</Table.Th>
                                  <Table.Th>Роль</Table.Th>
                                  <Table.Th>Компания и контакты</Table.Th>
                                  <Table.Th>Сайты / Счета</Table.Th>
                                  <Table.Th>Оплачено</Table.Th>
                                  <Table.Th ta="right">Действия</Table.Th>
                                </Table.Tr>
                              </Table.Thead>
                              <Table.Tbody>
                                {filteredUsers.map((u: any) => (
                                  <Table.Tr key={u.id}>
                                    <Table.Td>
                                      <div className="font-semibold text-sm">{u.first_name} {u.last_name}</div>
                                      <div className="text-xs" style={{ color: 'var(--restavo-muted)' }}>{u.email}</div>
                                    </Table.Td>
                                    <Table.Td>
                                      <span
                                        className="text-xs font-bold px-2.5 py-1 rounded-md whitespace-nowrap"
                                        style={{
                                          color: u.role === 'customer' ? 'var(--restavo-accent)' : '#10B981',
                                          backgroundColor: 'var(--restavo-section-bg)',
                                        }}
                                      >
                                        {roleLabel(u.role)}
                                      </span>
                                    </Table.Td>
                                    <Table.Td className="text-xs">
                                      <div>{u.company_name || '—'}</div>
                                      <div style={{ color: 'var(--restavo-muted)' }}>
                                        {[u.phone, u.telegram_username].filter(Boolean).join(' · ') || 'Нет контактов'}
                                      </div>
                                    </Table.Td>
                                    <Table.Td className="font-mono-num text-xs whitespace-nowrap">
                                      <div>Проектов: {u.sites_count || 0}</div>
                                      <div style={{ color: (u.pending_payments_count || 0) > 0 ? '#F59E0B' : 'var(--restavo-muted)' }}>
                                        Ожидают оплаты: {u.pending_payments_count || 0}
                                      </div>
                                    </Table.Td>
                                    <Table.Td className="font-mono-num text-xs font-semibold whitespace-nowrap">
                                      {formatRub(u.total_paid || 0)}
                                    </Table.Td>
                                    <Table.Td>
                                      <div className="flex items-center justify-end gap-2 flex-nowrap">
                                        <Button
                                          size="compact-xs"
                                          variant="light"
                                          leftSection={<WalletMoneyBoldDuotoneIcon size={13} />}
                                          onClick={() => openAssignSubModal(u)}
                                        >
                                          Назначить подписку
                                        </Button>
                                        <Button
                                          size="compact-xs"
                                          variant="default"
                                          leftSection={<UserPenBoldDuotoneIcon size={13} />}
                                          onClick={() => openEditUserModal(u)}
                                        >
                                          Изменить
                                        </Button>
                                      </div>
                                    </Table.Td>
                                  </Table.Tr>
                                ))}
                              </Table.Tbody>
                            </Table>
                          </div>
                        </>
                      );
                    })()}
                  </div>
                </Stack>
              )}

              {/* TAB 2: SITES, LAUNCH STAGES, ONBOARDING & SUBSCRIPTIONS */}
              {tab === 'sites' && (
                <div className="restavo-surface p-4 sm:p-5 space-y-4">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <h2 className="text-base font-bold" style={{ color: 'var(--restavo-heading)' }}>
                      Клиентские сайты, этапы запуска и подписки ({data.sites.length})
                    </h2>
                    <TextInput
                      size="xs"
                      className="w-full sm:w-[270px]"
                      placeholder="Поиск по названию, домену, email..."
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                    />
                  </div>

                  {/* Mobile Card List */}
                  <div className="md:hidden space-y-3">
                    {data.sites
                      .filter((s: any) =>
                        `${s.name} ${s.domain} ${s.owner_email} ${s.company_name}`.toLowerCase().includes(searchQuery.toLowerCase())
                      )
                      .map((s: any) => {
                        const rem = daysUntil(s.ends_at);
                        const st = stageMap.get(s.stage_code);
                        return (
                          <div key={`msite-${s.id}`} className="p-4 rounded-2xl border space-y-3" style={{ borderColor: 'var(--restavo-border)', backgroundColor: 'var(--restavo-page-bg)' }}>
                            <div className="flex items-start justify-between gap-2">
                              <div className="min-w-0">
                                <div className="font-bold text-sm truncate" style={{ color: 'var(--restavo-heading)' }}>{s.name}</div>
                                <div className="text-xs truncate" style={{ color: 'var(--restavo-muted)' }}>
                                  {s.domain || 'Без домена'} · {s.owner_email}
                                </div>
                              </div>
                              <span
                                className="text-[11px] font-bold px-2 py-0.5 rounded-md shrink-0"
                                style={{
                                  color: s.sub_status === 'active' ? '#16A34A' : s.sub_status === 'grace_period' ? '#D97706' : '#DC2626',
                                  backgroundColor: 'var(--restavo-section-bg)',
                                }}
                              >
                                {translateSubscriptionStatus(s.sub_status)}
                              </span>
                            </div>

                            <div className="grid grid-cols-2 gap-2 text-xs">
                              <div>
                                <div className="text-[11px]" style={{ color: 'var(--restavo-muted)' }}>Этап</div>
                                <div className="font-semibold" style={{ color: st?.color || 'var(--restavo-primary)' }}>
                                  {st?.name || s.stage_code} ({st?.progress_percent ?? 0}%)
                                </div>
                              </div>
                              <div>
                                <div className="text-[11px]" style={{ color: 'var(--restavo-muted)' }}>Тариф</div>
                                <div className="font-mono-num font-semibold truncate">
                                  {s.custom_title || s.plan_code} · {formatRub(s.personal_price ?? s.monthly_price)}
                                </div>
                              </div>
                              <div>
                                <div className="text-[11px]" style={{ color: 'var(--restavo-muted)' }}>Срок</div>
                                <div className="font-mono-num">
                                  {rem >= 0 ? `ост. ${rem} дн.` : `проср. ${Math.abs(rem)} дн.`}
                                </div>
                              </div>
                              <div>
                                <div className="text-[11px]" style={{ color: 'var(--restavo-muted)' }}>Анкета / VPS</div>
                                <div className="font-mono-num">
                                  {translateOnboardingStatus(s.onboarding_status)} · {formatRub(s.site_monthly_cost)}
                                </div>
                              </div>
                            </div>

                            <div className="grid grid-cols-2 gap-2 pt-1">
                              <Button size="xs" variant="light" onClick={() => openSiteEditor(s)}>
                                Управлять
                              </Button>
                              <Button size="xs" variant="default" onClick={() => { generateEnrollmentToken(s.id); setTab('servers'); }}>
                                Токен VPS
                              </Button>
                            </div>
                          </div>
                        );
                      })}
                  </div>

                  {/* Desktop Table */}
                  <div className="hidden md:block overflow-x-auto">
                    <Table striped highlightOnHover>
                      <Table.Thead>
                        <Table.Tr>
                          <Table.Th>Сайт и клиент</Table.Th>
                          <Table.Th>Этап запуска</Table.Th>
                          <Table.Th>Подписка и срок</Table.Th>
                          <Table.Th>Тариф / Доход / Затраты</Table.Th>
                          <Table.Th>Анкета</Table.Th>
                          <Table.Th>Действия</Table.Th>
                        </Table.Tr>
                      </Table.Thead>
                      <Table.Tbody>
                        {data.sites
                          .filter((s: any) =>
                            `${s.name} ${s.domain} ${s.owner_email} ${s.company_name}`.toLowerCase().includes(searchQuery.toLowerCase())
                          )
                          .map((s: any) => {
                            const rem = daysUntil(s.ends_at);
                            const st = stageMap.get(s.stage_code);
                            return (
                              <Table.Tr key={s.id}>
                                <Table.Td>
                                  <div className="font-semibold text-sm">{s.name}</div>
                                  <div className="text-xs" style={{ color: 'var(--restavo-muted)' }}>
                                    {s.domain || 'Без домена'} · {s.first_name} {s.last_name} ({s.owner_email})
                                  </div>
                                </Table.Td>
                                <Table.Td>
                                  <div className="text-xs font-semibold" style={{ color: st?.color || 'var(--restavo-primary)' }}>
                                    {st?.name || s.stage_code} ({st?.progress_percent ?? 0}%)
                                  </div>
                                  <div className="text-[11px]" style={{ color: 'var(--restavo-muted)' }}>
                                    Система: {translateSiteSystemStatus(s.system_status)}
                                  </div>
                                </Table.Td>
                                <Table.Td>
                                  <div
                                    className="text-xs font-semibold"
                                    style={{ color: s.sub_status === 'active' ? '#16A34A' : s.sub_status === 'grace_period' ? '#D97706' : '#DC2626' }}
                                  >
                                    {translateSubscriptionStatus(s.sub_status)} · {rem >= 0 ? `ост. ${rem} дн.` : `просрочка ${Math.abs(rem)} дн.`}
                                  </div>
                                  <div className="font-mono-num text-[11px]" style={{ color: 'var(--restavo-muted)' }}>
                                    До {formatRuDate(s.ends_at)} · {translateEnforcementMode(s.enforcement_mode)}
                                  </div>
                                </Table.Td>
                                <Table.Td className="font-mono-num text-xs">
                                  <div>{s.custom_title || s.plan_code} · {formatRub(s.personal_price ?? s.monthly_price)}/м</div>
                                  <div style={{ color: 'var(--restavo-muted)' }}>
                                    VPS: {formatRub(s.site_monthly_cost)} · {s.addons?.includes('restavo_mini') ? '+Mini' : 'Без Mini'}
                                  </div>
                                </Table.Td>
                                <Table.Td className="text-xs">{translateOnboardingStatus(s.onboarding_status)}</Table.Td>
                                <Table.Td>
                                  <div className="flex gap-1.5">
                                    <Button size="compact-xs" variant="light" onClick={() => openSiteEditor(s)}>
                                      Управлять
                                    </Button>
                                    <Button size="compact-xs" variant="default" onClick={() => { generateEnrollmentToken(s.id); setTab('servers'); }}>
                                      Токен VPS
                                    </Button>
                                  </div>
                                </Table.Td>
                              </Table.Tr>
                            );
                          })}
                      </Table.Tbody>
                    </Table>
                  </div>
                </div>
              )}

              {/* TAB 3: INDEPENDENT RICE-ROLL SERVERS, LICENSING (Ed25519) & MONITORING */}
              {tab === 'servers' && (
                <Stack gap="lg">
                  <div className="restavo-surface p-4 sm:p-5 space-y-4">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div>
                        <h2 className="text-base font-bold flex items-center gap-2" style={{ color: 'var(--restavo-heading)' }}>
                          <CpuBoltBoldDuotoneIcon size={20} color="var(--restavo-primary)" />
                          <span>Мониторинг независимых серверов Rice-Roll</span>
                        </h2>
                        <p className="text-xs mt-1" style={{ color: 'var(--restavo-muted)' }}>
                          Pull-архитектура без SSH-доступа: клиентские экземпляры сами отправляют heartbeat и получают подписанный Ed25519 License Lease с 72-часовой автономностью.
                        </p>
                      </div>
                    </div>

                    {/* Mobile Server Cards */}
                    <div className="md:hidden space-y-3">
                      {data.sites.map((s: any) => (
                        <div key={`msrv-${s.id}`} className="p-4 rounded-2xl border space-y-3" style={{ borderColor: 'var(--restavo-border)', backgroundColor: 'var(--restavo-page-bg)' }}>
                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0">
                              <div className="font-bold text-sm truncate" style={{ color: 'var(--restavo-heading)' }}>{s.name}</div>
                              <div className="font-mono-num text-[11px] truncate" style={{ color: 'var(--restavo-muted)' }}>
                                {s.instance_uid ? `${s.instance_uid} · ${s.domain}` : 'Сервер ещё не привязан'}
                              </div>
                            </div>
                            {s.instance_uid ? (
                                <span
                                  className="text-[11px] font-bold px-2 py-0.5 rounded-md shrink-0"
                                  style={{
                                    color: s.connectivity_status === 'online' ? '#16A34A' : '#DC2626',
                                    backgroundColor: 'var(--restavo-section-bg)',
                                  }}
                                >
                                  {translateConnectivityStatus(s.connectivity_status)}
                                </span>
                              ) : (
                                <span className="text-[11px] px-2 py-0.5 rounded-md shrink-0" style={{ color: 'var(--restavo-muted)', backgroundColor: 'var(--restavo-section-bg)' }}>
                                  Ожидает
                                </span>
                              )}
                            </div>

                            {s.instance_uid && (
                              <div className="grid grid-cols-3 gap-2 text-[11px] font-mono-num">
                                <div className="p-2 rounded-lg" style={{ backgroundColor: 'var(--restavo-section-bg)' }}>
                                  <div style={{ color: 'var(--restavo-muted)' }}>Версия</div>
                                  <div className="font-semibold">v{s.app_version}</div>
                                </div>
                                <div className="p-2 rounded-lg" style={{ backgroundColor: 'var(--restavo-section-bg)' }}>
                                  <div style={{ color: 'var(--restavo-muted)' }}>SSL</div>
                                  <div className="font-semibold" style={{ color: s.ssl_valid_days < 20 ? '#D97706' : '#16A34A' }}>{s.ssl_valid_days} дн.</div>
                                </div>
                                <div className="p-2 rounded-lg" style={{ backgroundColor: 'var(--restavo-section-bg)' }}>
                                  <div style={{ color: 'var(--restavo-muted)' }}>Отклик</div>
                                  <div className="font-semibold">{s.response_time_ms} мс</div>
                                </div>
                              </div>
                            )}

                            <div className="flex flex-wrap gap-2">
                              <Button size="xs" variant="light" leftSection={<KeyBoldDuotoneIcon size={13} />} onClick={() => generateEnrollmentToken(s.id)}>
                                Токен
                              </Button>
                              {s.instance_id && (
                                <Button size="xs" variant="default" onClick={() => runHttpProbe(s.instance_id)}>
                                  Проверить HTTP
                                </Button>
                              )}
                              {s.last_lease_token && (
                                <Button size="xs" variant="subtle" onClick={() => runOfflineLeaseVerify(s.last_lease_token)}>
                                  Ed25519
                                </Button>
                              )}
                            </div>
                          </div>
                        ))}
                      </div>

                      {/* Desktop Server Table */}
                      <div className="hidden md:block overflow-x-auto">
                        <Table striped highlightOnHover>
                          <Table.Thead>
                            <Table.Tr>
                              <Table.Th>Сайт / ID экземпляра</Table.Th>
                              <Table.Th>Состояние и отклик</Table.Th>
                              <Table.Th>Версия Rice-Roll</Table.Th>
                              <Table.Th>SSL / Бэкап</Table.Th>
                              <Table.Th>CPU / RAM / Диск</Table.Th>
                              <Table.Th>Действия</Table.Th>
                            </Table.Tr>
                          </Table.Thead>
                          <Table.Tbody>
                            {data.sites.map((s: any) => (
                              <Table.Tr key={s.id}>
                                <Table.Td>
                                  <div className="font-semibold text-sm">{s.name}</div>
                                  <div className="font-mono-num text-[11px]" style={{ color: 'var(--restavo-muted)' }}>
                                    {s.instance_uid ? `${s.instance_uid} · ${s.domain}` : 'Сервер ещё не привязан'}
                                  </div>
                                </Table.Td>
                                <Table.Td>
                                  {s.instance_uid ? (
                                    <div>
                                      <span
                                        className="text-xs font-semibold"
                                        style={{ color: s.connectivity_status === 'online' ? '#16A34A' : '#DC2626' }}
                                      >
                                        {translateConnectivityStatus(s.connectivity_status)}
                                      </span>
                                      <div className="font-mono-num text-[11px]" style={{ color: 'var(--restavo-muted)' }}>
                                        {s.response_time_ms} мс · {translateSubscriptionStatus(s.sub_status)}
                                      </div>
                                    </div>
                                  ) : (
                                    <span className="text-xs" style={{ color: 'var(--restavo-muted)' }}>Ожидает привязки</span>
                                  )}
                                </Table.Td>
                                <Table.Td className="font-mono-num text-xs">
                                  {s.app_version ? (
                                    <span>
                                      v{s.app_version}
                                      {s.app_version !== s.available_version && (
                                        <span className="text-amber-500"> → v{s.available_version}</span>
                                      )}
                                    </span>
                                  ) : '—'}
                                </Table.Td>
                                <Table.Td className="font-mono-num text-xs">
                                  {s.instance_uid ? (
                                    <div>
                                      <span style={{ color: s.ssl_valid_days < 20 ? '#D97706' : '#16A34A' }}>
                                        SSL: {s.ssl_valid_days} дн.
                                      </span>
                                      <div style={{ color: 'var(--restavo-muted)' }}>Бэкап: {translateBackupStatus(s.backup_status)}</div>
                                    </div>
                                  ) : '—'}
                                </Table.Td>
                              <Table.Td className="font-mono-num text-xs">
                                {s.instance_uid ? `${s.cpu_percent}% / ${s.ram_percent}% / ${s.disk_free_gb} ГБ` : '—'}
                              </Table.Td>
                              <Table.Td>
                                <div className="flex flex-wrap gap-1.5">
                                  <Button size="compact-xs" variant="light" leftSection={<KeyBoldDuotoneIcon size={13} />} onClick={() => generateEnrollmentToken(s.id)}>
                                    Токен
                                  </Button>
                                  {s.instance_id && (
                                    <Button size="compact-xs" variant="default" onClick={() => runHttpProbe(s.instance_id)}>
                                      Проверить HTTP
                                    </Button>
                                  )}
                                  {s.last_lease_token && (
                                    <Button size="compact-xs" variant="subtle" onClick={() => runOfflineLeaseVerify(s.last_lease_token)}>
                                      Проверить Ed25519
                                    </Button>
                                  )}
                                </div>
                              </Table.Td>
                            </Table.Tr>
                          ))}
                        </Table.Tbody>
                      </Table>
                    </div>
                  </div>

                  {/* Interactive Enrollment & Ed25519 License Verification Console */}
                  <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                    <div className="restavo-surface p-4 sm:p-5 space-y-4">
                      <h3 className="text-sm font-bold flex items-center gap-2" style={{ color: 'var(--restavo-heading)' }}>
                        <Rocket2BoldDuotoneIcon size={18} color="var(--restavo-primary)" />
                        <span>Регистрация независимого сервера Rice-Roll (Handshake)</span>
                      </h3>

                      {enrollResult && (
                        <Alert color="violet" title={`Одноразовый токен для сайта #${enrollResult.siteId}`}>
                          <div className="font-mono-num text-xs break-all mb-2">{enrollResult.token}</div>
                          <div className="flex items-center justify-between gap-2 flex-wrap">
                            <span className="text-[11px]">Действителен до {formatRuDate(enrollResult.expiresAt)}</span>
                            <Button size="compact-xs" variant="light" leftSection={<CopyBoldDuotoneIcon size={12} />} onClick={() => copyToClipboard(enrollResult.token, 'Токен скопирован')}>
                              Копировать
                            </Button>
                          </div>
                        </Alert>
                      )}

                      <Stack gap="sm">
                        <TextInput
                          size="xs"
                          label="Одноразовый токен подключения (ENROLL_TOKEN)"
                          placeholder="Сгенерируйте токен в списке выше"
                          value={simToken}
                          onChange={(e) => setSimToken(e.target.value)}
                        />
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                          <TextInput size="xs" label="Домен ресторана" value={simDomain} onChange={(e) => setSimDomain(e.target.value)} />
                          <TextInput size="xs" label="Версия Rice-Roll" value={simVersion} onChange={(e) => setSimVersion(e.target.value)} />
                        </div>
                        <Button size="xs" disabled={!simToken.trim()} onClick={runInstanceRegistrationSim}>
                          Выполнить POST /api/instances/register
                        </Button>
                      </Stack>

                      {simRegistered && (
                        <div className="p-3 rounded-xl border text-xs space-y-2" style={{ borderColor: 'var(--restavo-border)' }}>
                          <div className="font-semibold text-emerald-500">Экземпляр привязан: {simRegistered.instanceUid}</div>
                          <div className="font-mono-num break-all text-[11px]" style={{ color: 'var(--restavo-muted)' }}>
                            Lease (Ed25519): {simRegistered.licenseLease.slice(0, 96)}...
                          </div>
                          <Button size="compact-xs" variant="light" onClick={() => runOfflineLeaseVerify(simRegistered.licenseLease)}>
                            Проверить локальную подпись Ed25519
                          </Button>
                        </div>
                      )}
                    </div>

                    <div className="restavo-surface p-4 sm:p-5 space-y-4">
                      <h3 className="text-sm font-bold flex items-center gap-2" style={{ color: 'var(--restavo-heading)' }}>
                        <ShieldCheckBoldDuotoneIcon size={18} color="var(--restavo-primary)" />
                        <span>Локальная проверка Ed25519 License Lease (72 ч)</span>
                      </h3>
                      {verifyOutput ? (
                        <div className="space-y-2 text-xs">
                          <Alert color={verifyOutput.valid ? 'green' : 'red'}>
                            {verifyOutput.valid
                              ? `Криптографическая подпись Ed25519 подлинна. Сайт может работать автономно при недоступности ${brandName}.`
                              : verifyOutput.reason}
                          </Alert>
                          {verifyOutput.payload && (
                            <Code block className="text-[11px] max-h-[200px] overflow-auto">
                              {JSON.stringify(verifyOutput.payload, null, 2)}
                            </Code>
                          )}
                        </div>
                      ) : (
                        <Text size="xs" c="dimmed">
                          Нажмите «Проверить Ed25519» напротив любого подключённого сервера, чтобы декодировать и проверить его криптографическую лицензию публичным ключом.
                        </Text>
                      )}
                      <Divider label="Публичный ключ проверки (для env Rice-Roll)" labelPosition="left" />
                      <div className="relative">
                        <Code block className="text-[10px] max-h-[120px] overflow-auto">
                          {data.publicKeyPem}
                        </Code>
                        <div className="mt-2 flex justify-end">
                          <Button size="compact-xs" variant="light" leftSection={<CopyBoldDuotoneIcon size={12} />} onClick={() => copyToClipboard(data.publicKeyPem, 'Публичный ключ скопирован')}>
                            Копировать ключ
                          </Button>
                        </div>
                      </div>
                    </div>
                  </div>
                </Stack>
              )}

              {/* TAB 4: PRODUCTS, PLANS, PROMOCODES & PAYMENTS */}
              {tab === 'billing' && (
                <Stack gap="lg">
                  <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                    {/* Products Full Management (Edit Name, Subtitle, Description, Status, Add/Delete) */}
                    <div className="restavo-surface p-5 space-y-4">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <h3 className="text-base font-bold" style={{ color: 'var(--restavo-heading)' }}>
                            Управление продуктами (названия и видимость)
                          </h3>
                          <p className="text-xs mt-0.5" style={{ color: 'var(--restavo-muted)' }}>
                            Редактируйте названия, описания и статус показа продуктов на витрине.
                          </p>
                        </div>
                        <Button
                          size="xs"
                          leftSection={<AddCircleBoldDuotoneIcon size={15} />}
                          onClick={() => openProductModal()}
                        >
                          Добавить продукт
                        </Button>
                      </div>
                      <Stack gap="sm">
                        {(data.products || bootstrap.products).map((prod: any) => (
                          <div
                            key={prod.code}
                            className="p-3.5 rounded-xl border flex flex-col gap-3"
                            style={{ borderColor: 'var(--restavo-border)', backgroundColor: 'var(--restavo-page-bg)' }}
                          >
                            <div className="flex items-start justify-between gap-2">
                              <div className="min-w-0">
                                <div className="font-bold text-sm" style={{ color: 'var(--restavo-heading)' }}>
                                  {prod.name}
                                </div>
                                <div className="text-xs mt-0.5" style={{ color: 'var(--restavo-muted)' }}>
                                  {prod.subtitle || 'Без подзаголовка'}
                                </div>
                                {prod.description && (
                                  <div className="text-[11px] mt-1 line-clamp-2" style={{ color: 'var(--restavo-muted)' }}>
                                    {prod.description}
                                  </div>
                                )}
                              </div>
                              <span
                                className="text-[11px] font-semibold px-2 py-0.5 rounded-md shrink-0"
                                style={{
                                  backgroundColor: 'var(--restavo-section-bg)',
                                  color: prod.status === 'active' ? '#16A34A' : prod.status === 'hidden' ? 'var(--restavo-muted)' : '#D97706',
                                }}
                              >
                                {translateProductStatus(prod.status)}
                              </span>
                            </div>

                            <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t" style={{ borderColor: 'var(--restavo-border)' }}>
                              <Select
                                size="xs"
                                className="w-full sm:w-[190px]"
                                value={prod.status}
                                onChange={async (v) => {
                                  if (!v) return;
                                  await apiRequest(`/api/admin/products/${prod.code}`, { method: 'PATCH', body: { status: v } });
                                  await Promise.all([onRefreshBootstrap(), loadOverview()]);
                                  notifications.show({ title: `Статус «${prod.name}» обновлён`, message: 'Публичный лендинг синхронизирован.', color: 'green' });
                                }}
                                data={[
                                  { value: 'active', label: 'Активен (в продаже)' },
                                  { value: 'in_development', label: 'В разработке' },
                                  { value: 'sale_disabled', label: 'Продажа отключена' },
                                  { value: 'hidden', label: 'Скрыт с лендинга' },
                                ]}
                              />
                              <div className="flex items-center gap-1.5">
                                <Button
                                  size="compact-xs"
                                  variant="default"
                                  leftSection={<PenNewSquareBoldDuotoneIcon size={13} />}
                                  onClick={() => openProductModal(prod)}
                                >
                                  Настроить
                                </Button>
                                <Button
                                  size="compact-xs"
                                  variant="subtle"
                                  color="red"
                                  onClick={() => handleDeleteProduct(prod)}
                                  title="Удалить продукт"
                                >
                                  <TrashBinTrashBoldDuotoneIcon size={14} />
                                </Button>
                              </div>
                            </div>
                          </div>
                        ))}
                      </Stack>
                    </div>

                    {/* Promocodes */}
                    <div className="restavo-surface p-4 sm:p-5 space-y-4">
                      <h3 className="text-base font-bold" style={{ color: 'var(--restavo-heading)' }}>
                        Промокоды ({data.promocodes.length})
                      </h3>
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                        <TextInput size="xs" placeholder="Код (PROMO20)" value={promoCode} onChange={(e) => setPromoCode(e.target.value)} />
                        <Select
                          size="xs"
                          value={promoType}
                          onChange={(v) => v && setPromoType(v as any)}
                          data={[
                            { value: 'percent', label: 'Процент (%)' },
                            { value: 'fixed', label: 'Фикс (₽)' },
                          ]}
                        />
                        <NumberInput size="xs" value={promoVal} onChange={(v) => setPromoVal(Number(v) || 0)} />
                      </div>
                      <Button
                        size="xs"
                        disabled={!promoCode.trim()}
                        onClick={async () => {
                          try {
                            await apiRequest('/api/admin/promocodes', {
                              method: 'POST',
                              body: { code: promoCode, discount_type: promoType, discount_value: promoVal },
                            });
                            setPromoCode('');
                            notifications.show({ title: 'Промокод создан', message: 'Доступен в корзине оформления.', color: 'green' });
                            loadOverview();
                          } catch (err: any) {
                            notifications.show({ title: 'Ошибка', message: err.message, color: 'red' });
                          }
                        }}
                      >
                        Создать промокод
                      </Button>
                      <div className="space-y-1.5 text-xs">
                        {data.promocodes.map((pc: any) => (
                          <div key={pc.id} className="flex justify-between py-1.5 border-b last:border-0 font-mono-num" style={{ borderColor: 'var(--restavo-border)' }}>
                            <span className="font-bold">{pc.code}</span>
                            <span>{pc.discount_type === 'percent' ? `-${pc.discount_value}%` : `-${formatRub(pc.discount_value)}`} · Использован {pc.used_count}/{pc.max_uses}</span>
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>

                  {/* Custom & Standard Subscription Plans Manager */}
                  <div className="restavo-surface p-4 sm:p-5 space-y-4">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div className="min-w-0 flex-1">
                        <h3 className="text-base font-bold" style={{ color: 'var(--restavo-heading)' }}>
                          Тарифы и подписки ({(data.plans || bootstrap.plans).length})
                        </h3>
                        <p className="text-xs mt-0.5" style={{ color: 'var(--restavo-muted)' }}>
                          Создавайте собственные подписки, редактируйте цены и наполнение — блок тарифов на лендинге автоматически сохраняет фирменный стиль и пропорции.
                        </p>
                      </div>
                      <Button
                        size="xs"
                        className="shrink-0"
                        leftSection={<AddCircleBoldDuotoneIcon size={15} />}
                        onClick={() => setCreatePlanOpen(true)}
                      >
                        Добавить свою подписку
                      </Button>
                    </div>
                    <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
                      {(data.plans || bootstrap.plans).map((plan: any) => (
                        <PlanQuickEditor
                          key={plan.code}
                          plan={plan}
                          onSaved={async () => {
                            await Promise.all([onRefreshBootstrap(), loadOverview()]);
                          }}
                        />
                      ))}
                    </div>
                  </div>

                  {/* Upgraded Financial Ledger / Transactions, Invoices & Refunds */}
                  <div className="restavo-surface p-4 sm:p-5 space-y-4">
                    <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-3">
                      <div className="min-w-0 flex-1">
                        <h3 className="text-base font-bold" style={{ color: 'var(--restavo-heading)' }}>
                          Транзакции, счета и возвраты ({data.payments.length})
                        </h3>
                        <p className="text-xs mt-0.5" style={{ color: 'var(--restavo-muted)' }}>
                          Полная история платежей по подпискам и счетам с подтверждением оплаты и оформлением возвратов.
                        </p>
                      </div>
                      <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 shrink-0">
                        <SegmentedControl
                          size="xs"
                          className="shrink-0"
                          value={paymentStatusFilter}
                          onChange={(v) => setPaymentStatusFilter(v as any)}
                          data={[
                            { label: 'Все', value: 'all' },
                            { label: 'Оплачены', value: 'succeeded' },
                            { label: 'Ожидают', value: 'pending' },
                            { label: 'Возвраты', value: 'refunded' },
                          ]}
                        />
                        <TextInput
                          size="xs"
                          className="flex-1 sm:w-[230px]"
                          placeholder="Поиск по заказу, клиенту..."
                          value={paymentSearch}
                          onChange={(e) => setPaymentSearch(e.target.value)}
                        />
                      </div>
                    </div>

                    {/* Mini KPI Strip for Transactions */}
                    <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                      <div className="p-3 rounded-xl border" style={{ borderColor: 'var(--restavo-border)', backgroundColor: 'var(--restavo-page-bg)' }}>
                        <div className="text-[11px]" style={{ color: 'var(--restavo-muted)' }}>Зачислено (нетто)</div>
                        <div className="font-mono-num text-base font-extrabold mt-0.5" style={{ color: '#16A34A' }}>
                          {formatRub(data.metrics.totalRevenue)}
                        </div>
                      </div>
                      <div className="p-3 rounded-xl border" style={{ borderColor: 'var(--restavo-border)', backgroundColor: 'var(--restavo-page-bg)' }}>
                        <div className="text-[11px]" style={{ color: 'var(--restavo-muted)' }}>Ожидают оплаты ({data.metrics.unpaidCount})</div>
                        <div className="font-mono-num text-base font-extrabold mt-0.5" style={{ color: '#D97706' }}>
                          {formatRub(data.metrics.unpaidAmount)}
                        </div>
                      </div>
                      <div className="p-3 rounded-xl border" style={{ borderColor: 'var(--restavo-border)', backgroundColor: 'var(--restavo-page-bg)' }}>
                        <div className="text-[11px]" style={{ color: 'var(--restavo-muted)' }}>Оформлено возвратов</div>
                        <div className="font-mono-num text-base font-extrabold mt-0.5" style={{ color: '#DC2626' }}>
                          {formatRub(data.metrics.totalRefunds)}
                        </div>
                      </div>
                      <div className="p-3 rounded-xl border" style={{ borderColor: 'var(--restavo-border)', backgroundColor: 'var(--restavo-page-bg)' }}>
                        <div className="text-[11px]" style={{ color: 'var(--restavo-muted)' }}>Комиссии шлюзов</div>
                        <div className="font-mono-num text-base font-extrabold mt-0.5" style={{ color: 'var(--restavo-heading)' }}>
                          {formatRub(data.metrics.totalFees)}
                        </div>
                      </div>
                    </div>

                    {(() => {
                      const filteredPayments = (data.payments || []).filter((p: any) => {
                        if (paymentStatusFilter === 'succeeded' && p.status !== 'succeeded') return false;
                        if (paymentStatusFilter === 'pending' && p.status !== 'pending') return false;
                        if (paymentStatusFilter === 'refunded' && !['refunded', 'partially_refunded'].includes(p.status)) return false;
                        if (paymentSearch.trim()) {
                          const q = paymentSearch.trim().toLowerCase();
                          const hay = `${p.order_number} ${p.site_name || ''} ${p.owner_email || ''} ${translateProviderName(p.provider)}`.toLowerCase();
                          if (!hay.includes(q)) return false;
                        }
                        return true;
                      });

                      if (filteredPayments.length === 0) {
                        return (
                          <div className="p-8 text-center rounded-xl border text-xs" style={{ borderColor: 'var(--restavo-border)', color: 'var(--restavo-muted)' }}>
                            Транзакции по выбранным фильтрам не найдены.
                          </div>
                        );
                      }

                      const statusStyle = (status: string) => {
                        if (status === 'succeeded') return { color: '#16A34A', bg: 'rgba(22,163,74,0.12)' };
                        if (status === 'refunded' || status === 'partially_refunded' || status === 'failed') {
                          return { color: '#DC2626', bg: 'rgba(220,38,38,0.12)' };
                        }
                        return { color: '#D97706', bg: 'rgba(217,119,6,0.12)' };
                      };

                      return (
                        <>
                          {/* Mobile Payments Cards */}
                          <div className="md:hidden space-y-2.5">
                            {filteredPayments.map((p: any) => {
                              const st = statusStyle(p.status);
                              return (
                                <div key={`mpay-${p.id}`} className="p-3.5 rounded-xl border space-y-2.5" style={{ borderColor: 'var(--restavo-border)', backgroundColor: 'var(--restavo-page-bg)' }}>
                                  <div className="flex items-start justify-between gap-2">
                                    <div className="min-w-0">
                                      <div className="font-mono-num text-xs font-bold" style={{ color: 'var(--restavo-heading)' }}>{p.order_number}</div>
                                      <div className="text-xs truncate" style={{ color: 'var(--restavo-muted)' }}>{p.site_name || '—'} · {p.owner_email}</div>
                                    </div>
                                    <span
                                      className="text-[11px] font-bold px-2 py-0.5 rounded-md shrink-0"
                                      style={{ color: st.color, backgroundColor: st.bg }}
                                    >
                                      {translatePaymentStatus(p.status)}
                                    </span>
                                  </div>
                                  <div className="flex items-center justify-between text-xs font-mono-num">
                                    <span className="font-bold">{formatRub(p.amount)} · {translateProviderName(p.provider)}</span>
                                    <span style={{ color: 'var(--restavo-muted)' }}>Ком: {formatRub(p.provider_fee)}</span>
                                  </div>
                                  <div className="flex gap-2">
                                    {p.status === 'pending' && (
                                      <Button
                                        size="xs"
                                        color="green"
                                        variant="light"
                                        fullWidth
                                        onClick={async () => {
                                          await apiRequest(`/api/admin/payments/${p.id}/action`, { method: 'POST', body: { action: 'confirm' } });
                                          notifications.show({ title: 'Платёж подтверждён вручную', message: p.order_number, color: 'green' });
                                          loadOverview();
                                        }}
                                      >
                                        Подтвердить оплату
                                      </Button>
                                    )}
                                    {p.status === 'succeeded' && (
                                      <Button size="xs" color="red" variant="subtle" fullWidth onClick={() => setRefundTarget(p)}>
                                        Оформить возврат
                                      </Button>
                                    )}
                                  </div>
                                </div>
                              );
                            })}
                          </div>

                          {/* Desktop Payments Table */}
                          <div className="hidden md:block overflow-x-auto">
                            <Table striped highlightOnHover>
                              <Table.Thead>
                                <Table.Tr>
                                  <Table.Th>Заказ и дата</Table.Th>
                                  <Table.Th>Клиент / Проект</Table.Th>
                                  <Table.Th>Способ оплаты</Table.Th>
                                  <Table.Th>Сумма / Комиссия</Table.Th>
                                  <Table.Th>Статус</Table.Th>
                                  <Table.Th>Управление</Table.Th>
                                </Table.Tr>
                              </Table.Thead>
                              <Table.Tbody>
                                {filteredPayments.map((p: any) => {
                                  const st = statusStyle(p.status);
                                  return (
                                    <Table.Tr key={p.id}>
                                      <Table.Td>
                                        <div className="font-mono-num text-xs font-bold">{p.order_number}</div>
                                        <div className="font-mono-num text-[11px]" style={{ color: 'var(--restavo-muted)' }}>
                                          {formatRuDate(p.created_at)}
                                        </div>
                                      </Table.Td>
                                      <Table.Td className="text-xs">
                                        <div className="font-semibold">{p.site_name || '—'}</div>
                                        <div style={{ color: 'var(--restavo-muted)' }}>{p.owner_email}</div>
                                      </Table.Td>
                                      <Table.Td className="text-xs font-medium">{translateProviderName(p.provider)}</Table.Td>
                                      <Table.Td className="font-mono-num text-xs">
                                        <div className="font-bold">{formatRub(p.amount)}</div>
                                        <div style={{ color: 'var(--restavo-muted)' }}>
                                          Комиссия: {formatRub(p.provider_fee)}
                                          {p.refunded_amount > 0 ? ` · Возврат: ${formatRub(p.refunded_amount)}` : ''}
                                        </div>
                                      </Table.Td>
                                      <Table.Td>
                                        <span
                                          className="inline-flex px-2.5 py-0.5 rounded-md text-xs font-semibold whitespace-nowrap"
                                          style={{ color: st.color, backgroundColor: st.bg }}
                                        >
                                          {translatePaymentStatus(p.status)}
                                        </span>
                                      </Table.Td>
                                      <Table.Td>
                                        <div className="flex gap-1.5">
                                          {p.status === 'pending' && (
                                            <Button
                                              size="compact-xs"
                                              color="green"
                                              variant="light"
                                              onClick={async () => {
                                                await apiRequest(`/api/admin/payments/${p.id}/action`, { method: 'POST', body: { action: 'confirm' } });
                                                notifications.show({ title: 'Платёж подтверждён вручную', message: p.order_number, color: 'green' });
                                                loadOverview();
                                              }}
                                            >
                                              Подтвердить
                                            </Button>
                                          )}
                                          {p.status === 'succeeded' && (
                                            <Button size="compact-xs" color="red" variant="subtle" onClick={() => setRefundTarget(p)}>
                                              Возврат
                                            </Button>
                                          )}
                                        </div>
                                      </Table.Td>
                                    </Table.Tr>
                                  );
                                })}
                              </Table.Tbody>
                            </Table>
                          </div>
                        </>
                      );
                    })()}
                  </div>
                </Stack>
              )}

              {/* TAB 5: CRM LEADS & SUPPORT DESK */}
              {tab === 'crm_support' && (
                <Stack gap="lg">
                  <div className="restavo-surface p-4 sm:p-5 space-y-4">
                    <h2 className="text-base font-bold flex items-center gap-2" style={{ color: 'var(--restavo-heading)' }}>
                      <InboxInBoldDuotoneIcon size={19} color="var(--restavo-primary)" />
                      <span>Заявки с лендинга и CRM ({data.leads.length})</span>
                    </h2>

                    {/* Mobile CRM Leads Cards */}
                    <div className="md:hidden space-y-3">
                      {data.leads.map((l: any) => (
                        <div key={`mlead-${l.id}`} className="p-3.5 rounded-2xl border space-y-2.5" style={{ borderColor: 'var(--restavo-border)', backgroundColor: 'var(--restavo-page-bg)' }}>
                          <div>
                            <div className="font-bold text-sm" style={{ color: 'var(--restavo-heading)' }}>
                              {l.name} · {l.venue_name || 'Без названия'}
                            </div>
                            <div className="text-xs break-all" style={{ color: 'var(--restavo-muted)' }}>
                              {l.phone} · {l.telegram} · {l.email}
                            </div>
                          </div>
                          {l.comment && <div className="text-xs">{l.comment}</div>}
                          <Select
                            size="xs"
                            label="Статус воронки"
                            value={l.status}
                            onChange={async (v) => {
                              if (!v) return;
                              await apiRequest(`/api/admin/leads/${l.id}`, { method: 'PATCH', body: { status: v } });
                              notifications.show({ title: 'Статус заявки обновлён', message: `${l.name} → ${v}`, color: 'green' });
                              loadOverview();
                            }}
                            data={[
                              { value: 'new', label: 'Новая заявка' },
                              { value: 'contacted', label: 'Связались' },
                              { value: 'demo', label: 'Показали демо' },
                              { value: 'negotiation', label: 'Переговоры' },
                              { value: 'payment_promised', label: 'Обещал оплатить' },
                              { value: 'converted', label: 'Стал клиентом' },
                              { value: 'lost', label: 'Отказ' },
                            ]}
                          />
                        </div>
                      ))}
                    </div>

                    {/* Desktop CRM Table */}
                    <div className="hidden md:block overflow-x-auto">
                      <Table striped highlightOnHover>
                        <Table.Thead>
                          <Table.Tr>
                            <Table.Th>Контакт и заведение</Table.Th>
                            <Table.Th>Комментарий и UTM</Table.Th>
                            <Table.Th>Статус воронки</Table.Th>
                            <Table.Th>Обещанная оплата / контакт</Table.Th>
                          </Table.Tr>
                        </Table.Thead>
                        <Table.Tbody>
                          {data.leads.map((l: any) => (
                            <Table.Tr key={l.id}>
                              <Table.Td className="text-xs">
                                <div className="font-bold text-sm">{l.name} · {l.venue_name || 'Без названия'}</div>
                                <div style={{ color: 'var(--restavo-muted)' }}>{l.phone} · {l.telegram} · {l.email}</div>
                              </Table.Td>
                              <Table.Td className="text-xs max-w-[300px]">
                                <div>{l.comment || '—'}</div>
                                {l.internal_notes && <div className="mt-1 text-amber-500">Заметка: {l.internal_notes}</div>}
                                {Object.keys(l.utm || {}).length > 0 && (
                                  <div className="font-mono-num text-[10px] mt-1" style={{ color: 'var(--restavo-muted)' }}>
                                    UTM: {JSON.stringify(l.utm)}
                                  </div>
                                )}
                              </Table.Td>
                              <Table.Td>
                                <Select
                                  size="xs"
                                  w={170}
                                  value={l.status}
                                  onChange={async (v) => {
                                    if (!v) return;
                                    await apiRequest(`/api/admin/leads/${l.id}`, { method: 'PATCH', body: { status: v } });
                                    notifications.show({ title: 'Статус заявки обновлён', message: `${l.name} → ${v}`, color: 'green' });
                                    loadOverview();
                                  }}
                                  data={[
                                    { value: 'new', label: 'Новая заявка' },
                                    { value: 'contacted', label: 'Связались' },
                                    { value: 'demo', label: 'Показали демо' },
                                    { value: 'negotiation', label: 'Переговоры' },
                                    { value: 'payment_promised', label: 'Обещал оплатить' },
                                    { value: 'converted', label: 'Стал клиентом' },
                                    { value: 'lost', label: 'Отказ' },
                                  ]}
                                />
                              </Table.Td>
                              <Table.Td className="font-mono-num text-xs">
                                <div>Оплата: {l.promised_payment_date || '—'}</div>
                                <div style={{ color: 'var(--restavo-muted)' }}>Контакт: {l.next_contact_at || '—'}</div>
                              </Table.Td>
                            </Table.Tr>
                          ))}
                        </Table.Tbody>
                      </Table>
                    </div>
                  </div>

                  {/* Support Tickets Desk */}
                  <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                    <div className="lg:col-span-5 restavo-surface p-4 sm:p-5 space-y-3">
                      <h3 className="text-sm font-bold flex items-center gap-2" style={{ color: 'var(--restavo-heading)' }}>
                        <ChatDotsBoldDuotoneIcon size={18} color="var(--restavo-primary)" />
                        <span>Обращения в поддержку ({adminTickets.length})</span>
                      </h3>
                      <Stack gap="xs">
                        {adminTickets.map((t) => (
                          <button
                            key={t.id}
                            type="button"
                            onClick={() => setSelectedTicketId(t.id)}
                            className="w-full text-left p-3 rounded-xl border cursor-pointer"
                            style={{
                              borderColor: selectedTicketId === t.id ? 'var(--restavo-primary)' : 'var(--restavo-border)',
                              backgroundColor: selectedTicketId === t.id ? 'var(--restavo-section-bg)' : 'transparent',
                            }}
                          >
                            <div className="flex justify-between text-xs mb-0.5" style={{ color: 'var(--restavo-muted)' }}>
                              <span className="font-mono-num">#{t.id} · {t.site_name || 'Общий'}</span>
                              <span>{translateTicketStatus(t.status)}</span>
                            </div>
                            <div className="text-sm font-semibold">{t.subject}</div>
                            <div className="text-xs" style={{ color: 'var(--restavo-muted)' }}>{t.first_name} {t.last_name} ({t.user_email})</div>
                          </button>
                        ))}
                      </Stack>
                    </div>

                    <div className="lg:col-span-7 restavo-surface p-4 sm:p-5 flex flex-col min-h-[360px]">
                      {selectedTicketId ? (
                        <>
                          <div className="font-bold text-sm pb-3 mb-3 border-b" style={{ borderColor: 'var(--restavo-border)' }}>
                            Обращение #{selectedTicketId}
                          </div>
                          <div className="flex-1 space-y-2.5 mb-4 overflow-y-auto max-h-[260px]">
                            {ticketThread.map((m) => (
                              <div
                                key={m.id}
                                className="p-3 rounded-xl text-xs border"
                                style={{
                                  borderColor: m.is_internal ? '#D97706' : 'var(--restavo-border)',
                                  backgroundColor: m.is_internal ? 'rgba(217,119,6,0.08)' : 'var(--restavo-section-bg)',
                                }}
                              >
                                <div className="font-semibold mb-1" style={{ color: 'var(--restavo-muted)' }}>
                                  {m.first_name} ({translateRole(m.sender_role)}) {m.is_internal ? '· ВНУТРЕННЯЯ ЗАМЕТКА' : ''} · {formatRuDate(m.created_at)}
                                </div>
                                <div className="text-sm">{m.body}</div>
                              </div>
                            ))}
                          </div>
                          <Stack gap="xs">
                            <Checkbox
                              size="xs"
                              label="Внутренний комментарий (не виден клиенту)"
                              checked={isInternalNote}
                              onChange={(e) => setIsInternalNote(e.target.checked)}
                            />
                            <div className="flex flex-col sm:flex-row gap-2">
                              <TextInput className="flex-1 min-w-0" size="xs" placeholder="Ответ клиенту или заметка..." value={adminReply} onChange={(e) => setAdminReply(e.target.value)} />
                              <Button
                                size="xs"
                                className="shrink-0 w-full sm:w-auto"
                                onClick={async () => {
                                  if (!adminReply.trim()) return;
                                  await apiRequest(`/api/tickets/${selectedTicketId}/messages`, {
                                    method: 'POST',
                                    body: { body: adminReply, isInternal: isInternalNote },
                                  });
                                  setAdminReply('');
                                  const res = await apiRequest<{ messages: any[] }>(`/api/tickets/${selectedTicketId}/messages`);
                                  setTicketThread(res.messages);
                                  notifications.show({
                                    title: isInternalNote ? 'Внутренняя заметка добавлена' : 'Ответ отправлен клиенту',
                                    message: `Тикет #${selectedTicketId} обновлён.`,
                                    color: 'green',
                                  });
                                  loadOverview();
                                }}
                              >
                                Отправить
                              </Button>
                            </div>
                          </Stack>
                        </>
                      ) : (
                        <div className="flex-1 flex items-center justify-center text-xs" style={{ color: 'var(--restavo-muted)' }}>
                          Выберите обращение для просмотра переписки и ответа.
                        </div>
                      )}
                    </div>
                  </div>
                </Stack>
              )}

              {/* TAB 6: CMS & LANDING MANAGEMENT */}
              {tab === 'cms' && (
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                  <div className="lg:col-span-4 space-y-5">
                    <div className="restavo-surface p-5 space-y-3">
                      <h3 className="text-sm font-bold" style={{ color: 'var(--restavo-heading)' }}>
                        Секции лендинга (видимость и порядок)
                      </h3>
                      <Stack gap="xs">
                        {bootstrap.cmsSections.map((sec) => (
                          <div
                            key={sec.section_key}
                            className="p-3 rounded-lg border flex items-center justify-between gap-2"
                            style={{
                              borderColor: selectedCmsKey === sec.section_key ? 'var(--restavo-primary)' : 'var(--restavo-border)',
                              backgroundColor: selectedCmsKey === sec.section_key ? 'var(--restavo-section-bg)' : 'transparent',
                            }}
                          >
                            <button
                              type="button"
                              onClick={() => setSelectedCmsKey(sec.section_key)}
                              className="text-left flex-1 cursor-pointer bg-transparent border-0"
                            >
                              <div className="text-sm font-semibold">{sec.title}</div>
                              <div className="text-[11px]" style={{ color: 'var(--restavo-muted)' }}>
                                #{sec.section_key} · Меню: {sec.nav_label || 'нет'}
                              </div>
                            </button>
                            <Switch
                              size="xs"
                              checked={sec.is_visible}
                              onChange={(e) => handleToggleSectionVisibility(sec.section_key, e.target.checked)}
                            />
                          </div>
                        ))}
                      </Stack>
                    </div>

                    <div className="restavo-surface p-5 space-y-3">
                      <div className="flex items-center gap-2">
                        <HistoryBoldDuotoneIcon size={17} color="var(--restavo-primary)" />
                        <Text fw={700} size="sm">История версий и откат</Text>
                      </div>
                      <Stack gap="xs">
                        {data.cmsRevisions.map((rev: any) => (
                          <div key={rev.id} className="flex items-center justify-between gap-2 text-xs pb-2 border-b last:border-0" style={{ borderColor: 'var(--restavo-border)' }}>
                            <div className="min-w-0">
                              <div className="font-medium truncate">{rev.note}</div>
                              <div className="font-mono-num text-[11px]" style={{ color: 'var(--restavo-muted)' }}>{formatRuDate(rev.created_at)}</div>
                            </div>
                            <Button size="compact-xs" variant="subtle" onClick={() => handleRollbackCms(rev.id)}>
                              Восстановить
                            </Button>
                          </div>
                        ))}
                      </Stack>
                    </div>
                  </div>

                  <div className="lg:col-span-8 restavo-surface p-6 space-y-4">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <h3 className="text-base font-bold" style={{ color: 'var(--restavo-heading)' }}>
                        Редактор секции: {selectedCmsKey}
                      </h3>
                      <div className="flex flex-wrap gap-2">
                        <Button size="xs" variant="default" onClick={() => onBackLanding(true)}>
                          Предпросмотр черновика
                        </Button>
                        <Button size="xs" variant="light" onClick={handleSaveCmsSection}>
                          Сохранить черновик
                        </Button>
                      </div>
                    </div>

                    <TextInput
                      label="Название в верхнем меню (оставьте пустым, чтобы скрыть из навигации)"
                      value={cmsNavLabel}
                      onChange={(e) => setCmsNavLabel(e.target.value)}
                    />

                    {cmsDraft.kicker !== undefined && (
                      <TextInput label="Надзаголовок (Kicker)" value={cmsDraft.kicker || ''} onChange={(e) => setCmsDraft((d) => ({ ...d, kicker: e.target.value }))} />
                    )}
                    {cmsDraft.headline !== undefined && (
                      <TextInput label="Главный заголовок H1" value={cmsDraft.headline || ''} onChange={(e) => setCmsDraft((d) => ({ ...d, headline: e.target.value }))} />
                    )}
                    {cmsDraft.subheadline !== undefined && (
                      <Textarea label="Подзаголовок" autosize minRows={4} maxRows={10} value={cmsDraft.subheadline || ''} onChange={(e) => setCmsDraft((d) => ({ ...d, subheadline: e.target.value }))} />
                    )}
                    {cmsDraft.heading !== undefined && (
                      <TextInput label="Заголовок секции" value={cmsDraft.heading || ''} onChange={(e) => setCmsDraft((d) => ({ ...d, heading: e.target.value }))} />
                    )}
                    {cmsDraft.subheading !== undefined && (
                      <Textarea label="Описание секции" autosize minRows={4} maxRows={10} value={cmsDraft.subheading || ''} onChange={(e) => setCmsDraft((d) => ({ ...d, subheading: e.target.value }))} />
                    )}
                    {cmsDraft.primaryCtaLabel !== undefined && (
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <TextInput label="Текст основной кнопки" value={cmsDraft.primaryCtaLabel || ''} onChange={(e) => setCmsDraft((d) => ({ ...d, primaryCtaLabel: e.target.value }))} />
                        <TextInput label="Текст второй кнопки" value={cmsDraft.secondaryCtaLabel || ''} onChange={(e) => setCmsDraft((d) => ({ ...d, secondaryCtaLabel: e.target.value }))} />
                      </div>
                    )}

                    <Divider label="Публикация изменений на публичный сайт" labelPosition="left" />
                    <div className="flex flex-col sm:flex-row gap-2">
                      <TextInput
                        flex={1}
                        size="xs"
                        placeholder="Комментарий версии (например: Обновили заголовок и цены)"
                        value={cmsPublishNote}
                        onChange={(e) => setCmsPublishNote(e.target.value)}
                      />
                      <Button size="xs" color="green" onClick={handlePublishCms}>
                        Опубликовать изменения
                      </Button>
                    </div>
                  </div>
                </div>
              )}

              {/* TAB 6B: BLOG & KNOWLEDGE BASE MANAGER + RICH EDITOR */}
              {tab === 'blog' && (
                <BlogAdminTab
                  blogDomain={
                    data?.settings?.domain_routing?.blog_domain ||
                    bootstrap.settings?.domain_routing?.blog_domain ||
                    'blog.example.com'
                  }
                  onOpenPublicBlog={(slug) => {
                    if (onOpenPublicBlog) {
                      onOpenPublicBlog(slug);
                    } else {
                      onSwitchZone?.('blog');
                    }
                  }}
                />
              )}

              {/* TAB 7: VISUAL THEME EDITOR, PARTNERS SVG & LANDING BLOCKS */}
              {tab === 'theme' && (
                <ThemeEditorPanel
                  themes={bootstrap.themes}
                  themeHistory={data.themeHistory}
                  allowDarkTheme={bootstrap.settings?.allow_dark_theme !== false}
                  allowLightTheme={bootstrap.settings?.allow_light_theme !== false}
                  defaultThemeMode={bootstrap.settings?.default_theme_mode === 'light' ? 'light' : 'dark'}
                  landingPartners={bootstrap.settings?.landing_partners}
                  landingBlocks={bootstrap.settings?.landing_blocks}
                  onSaveThemePolicy={handleSaveThemePolicy}
                  onLivePreviewChange={onLiveThemePreview}
                  onSaved={async () => {
                    await Promise.all([onRefreshBootstrap(), loadOverview()]);
                  }}
                />
              )}

              {/* TAB 8: INTEGRATIONS (TELEGRAM BOT, PAYMENT GATEWAYS & CUSTOM WEBHOOKS) */}
              {tab === 'integrations' && (
                <IntegrationsTab
                  integrations={data.integrations || []}
                  onRefresh={async () => {
                    await Promise.all([onRefreshBootstrap(), loadOverview()]);
                  }}
                />
              )}

              {/* TAB 9: NOTIFICATIONS & SEGMENTED BROADCASTS */}
              {tab === 'notifications' && (
                <NotificationsTab
                  templates={data.templates || []}
                  broadcasts={data.broadcasts || []}
                  onRefresh={loadOverview}
                />
              )}

              {/* TAB 10: DEDICATED SITE AUDIT & UNIFIED LOGS */}
              {tab === 'audit' && (
                <SiteAuditTab
                  unifiedLogs={data.unifiedLogs || []}
                  onRefresh={async () => {
                    await loadOverview();
                  }}
                />
              )}

              {/* TAB 11: DEDICATED PLATFORM SETTINGS & SUBDOMAINS */}
              {tab === 'settings' && (
                <PlatformSettingsTab
                  settings={{ ...bootstrap.settings, ...data.settings }}
                  hostContext={bootstrap.hostContext}
                  onRefresh={async () => {
                    await Promise.all([onRefreshBootstrap(), loadOverview()]);
                  }}
                  onNavigateIntegrations={() => setTab('integrations')}
                  onNavigateThemes={() => setTab('theme')}
                  onNavigateAudit={() => setTab('audit')}
                  onPreviewZone={onSwitchZone}
                />
              )}
            </>
          )}
        </main>
      </div>

      {/* Mobile Fixed Bottom Quick-Nav Bar */}
      <nav
        aria-label="Нижнее меню администратора"
        className="lg:hidden fixed bottom-0 inset-x-0 z-30 h-16 border-t grid grid-cols-5 backdrop-blur-md"
        style={{
          backgroundColor: 'var(--restavo-header-bg)',
          borderColor: 'var(--restavo-border)',
        }}
      >
        {mobileQuickTabs.map((quickId) => {
          const item = navItems.find((n) => n.id === quickId)!;
          const active = tab === item.id;
          return (
            <button
              key={`amob-${item.id}`}
              type="button"
              onClick={() => selectAdminTab(item.id)}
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
        <button
          type="button"
          onClick={() => setMobileNavOpen(true)}
          className="flex flex-col items-center justify-center gap-1 border-0 bg-transparent cursor-pointer px-1"
          style={{
            color: !mobileQuickTabs.includes(tab) ? 'var(--restavo-primary)' : 'var(--restavo-muted)',
          }}
        >
          <GridMenuIcon size={18} />
          <span className="text-[11px] font-semibold leading-none whitespace-nowrap">Ещё</span>
        </button>
      </nav>

      {/* Site Stage, Onboarding Revision & Subscription Control Modal */}
      <Modal
        opened={Boolean(editingSite)}
        onClose={() => setEditingSite(null)}
        size="lg"
        centered
        title={`Управление сайтом: ${editingSite?.name || ''}`}
      >
        {editingSite && (
          <Stack gap="md">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <Select
                label="Этап разработки и запуска"
                value={stageForm.stage_code}
                onChange={(v) => v && setStageForm((f) => ({ ...f, stage_code: v }))}
                data={bootstrap.stages.map((st) => ({ value: st.code, label: `${st.name} (${st.progress_percent}%)` }))}
              />
              <TextInput
                label="Домен сайта"
                value={stageForm.domain}
                onChange={(e) => setStageForm((f) => ({ ...f, domain: e.target.value }))}
              />
            </div>
            <TextInput
              label="Демо-ссылка для согласования"
              value={stageForm.demo_url}
              onChange={(e) => setStageForm((f) => ({ ...f, demo_url: e.target.value }))}
            />
            <TextInput
              label="Комментарий к смене этапа (виден клиенту)"
              value={stageForm.comment}
              onChange={(e) => setStageForm((f) => ({ ...f, comment: e.target.value }))}
            />
            <TextInput
              label="Вернуть анкету на доработку (если нужны материалы)"
              placeholder="Оставьте пустым, если доработка не требуется"
              value={stageForm.onboarding_revision_note}
              onChange={(e) => setStageForm((f) => ({ ...f, onboarding_revision_note: e.target.value }))}
            />

            <Divider label="Управление подпиской и лицензией" labelPosition="left" />
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <Select
                label="Системный статус подписки"
                value={subForm.status}
                onChange={(v) => v && setSubForm((s) => ({ ...s, status: v }))}
                data={[
                  { value: 'active', label: 'Активна' },
                  { value: 'trial', label: 'Пробный период' },
                  { value: 'grace_period', label: 'Льготный период' },
                  { value: 'frozen', label: 'Заморожена' },
                  { value: 'suspended', label: 'Приостановлена' },
                  { value: 'archived', label: 'Архив' },
                ]}
              />
              <Select
                label="Сценарий при просрочке"
                value={subForm.enforcement_mode}
                onChange={(v) => v && setSubForm((s) => ({ ...s, enforcement_mode: v }))}
                data={[
                  { value: 'notify_only', label: 'Только уведомление' },
                  { value: 'owner_banner', label: 'Баннер владельцу' },
                  { value: 'orders_disabled', label: 'Отключить приём новых заказов' },
                  { value: 'addon_disabled', label: 'Отключить RESTAVO Mini' },
                  { value: 'suspended', label: 'Приостановить витрину' },
                ]}
              />
              <NumberInput
                label="Добавить / вычесть подарочные дни"
                value={subForm.addDays}
                onChange={(v) => setSubForm((s) => ({ ...s, addDays: Number(v) || 0 }))}
              />
              <NumberInput
                label="Персональная цена (₽/мес, пусто = по тарифу)"
                value={subForm.personal_price}
                onChange={(v) => setSubForm((s) => ({ ...s, personal_price: v }))}
              />
            </div>
            <Checkbox
              label="Подключён модуль RESTAVO Mini (Telegram Mini App)"
              checked={subForm.hasMini}
              onChange={(e) => setSubForm((s) => ({ ...s, hasMini: e.target.checked }))}
            />
            <Button onClick={saveSiteChanges}>Сохранить и обновить лицензию</Button>
          </Stack>
        )}
      </Modal>

      {/* Product Create / Edit Modal */}
      <Modal
        opened={productModalOpen}
        onClose={() => setProductModalOpen(false)}
        centered
        size="lg"
        title={editingProductCode ? `Настройка продукта: ${productForm.name}` : 'Новый продукт на витрине'}
      >
        <form onSubmit={handleSaveProduct}>
          <Stack gap="sm">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <TextInput
                label="Название продукта"
                placeholder="Например: RESTAVO Mini App"
                required
                value={productForm.name}
                onChange={(e) => setProductForm((f) => ({ ...f, name: e.target.value }))}
              />
              {!editingProductCode ? (
                <TextInput
                  label="Код (латиница, опционально)"
                  placeholder="restavo_app"
                  value={productForm.code}
                  onChange={(e) => setProductForm((f) => ({ ...f, code: e.target.value }))}
                />
              ) : (
                <Select
                  label="Статус показа"
                  value={productForm.status}
                  onChange={(v) => v && setProductForm((f) => ({ ...f, status: v as any }))}
                  data={[
                    { value: 'active', label: 'Активен (в продаже)' },
                    { value: 'in_development', label: 'В разработке' },
                    { value: 'sale_disabled', label: 'Продажа отключена' },
                    { value: 'hidden', label: 'Скрыт с лендинга' },
                  ]}
                />
              )}
            </div>
            <TextInput
              label="Подзаголовок"
              placeholder="Краткое позиционирование продукта"
              value={productForm.subtitle}
              onChange={(e) => setProductForm((f) => ({ ...f, subtitle: e.target.value }))}
            />
            <Textarea
              label="Описание продукта"
              autosize
              minRows={4}
              maxRows={10}
              value={productForm.description}
              onChange={(e) => setProductForm((f) => ({ ...f, description: e.target.value }))}
            />
            {!editingProductCode && (
              <Select
                label="Статус показа"
                value={productForm.status}
                onChange={(v) => v && setProductForm((f) => ({ ...f, status: v as any }))}
                data={[
                  { value: 'active', label: 'Активен (в продаже)' },
                  { value: 'in_development', label: 'В разработке' },
                  { value: 'sale_disabled', label: 'Продажа отключена' },
                  { value: 'hidden', label: 'Скрыт с лендинга' },
                ]}
              />
            )}
            <Textarea
              label="Ключевые особенности (по одной с новой строки)"
              autosize
              minRows={5}
              maxRows={12}
              value={productForm.featuresText}
              onChange={(e) => setProductForm((f) => ({ ...f, featuresText: e.target.value }))}
            />
            <div className="flex justify-end gap-2 pt-2">
              <Button variant="default" type="button" onClick={() => setProductModalOpen(false)}>Отмена</Button>
              <Button type="submit" loading={savingProduct}>Сохранить продукт</Button>
            </div>
          </Stack>
        </form>
      </Modal>

      {/* Create Custom Subscription Plan Modal */}
      <Modal
        opened={createPlanOpen}
        onClose={() => setCreatePlanOpen(false)}
        size="lg"
        centered
        title="Добавить свою подписку (тариф)"
      >
        <form onSubmit={handleCreatePlan}>
          <Stack gap="sm">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <TextInput
                label="Название тарифа"
                placeholder="Например: Премиум Сеть"
                required
                value={newPlanForm.name}
                onChange={(e) => setNewPlanForm((f) => ({ ...f, name: e.target.value }))}
              />
              <TextInput
                label="Код тарифа (латиницей, опционально)"
                placeholder="premium_chain"
                value={newPlanForm.code}
                onChange={(e) => setNewPlanForm((f) => ({ ...f, code: e.target.value }))}
              />
            </div>
            <TextInput
              label="Для кого подходит"
              placeholder="Для сетевых ресторанов от 3 точек"
              value={newPlanForm.target_audience}
              onChange={(e) => setNewPlanForm((f) => ({ ...f, target_audience: e.target.value }))}
            />
            <TextInput
              label="Краткое описание"
              placeholder="Максимум возможностей для роста повторных заказов"
              value={newPlanForm.description}
              onChange={(e) => setNewPlanForm((f) => ({ ...f, description: e.target.value }))}
            />
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <NumberInput
                label="Цена подписки в месяц (₽)"
                min={0}
                value={newPlanForm.monthly_price}
                onChange={(v) => setNewPlanForm((f) => ({ ...f, monthly_price: Number(v) || 0 }))}
              />
              <NumberInput
                label="Стоимость запуска под ключ (₽)"
                min={0}
                value={newPlanForm.setup_fee}
                onChange={(v) => setNewPlanForm((f) => ({ ...f, setup_fee: Number(v) || 0 }))}
              />
            </div>
            <Textarea
              label="Что входит в тариф (каждый пункт с новой строки)"
              autosize
              minRows={5}
              maxRows={12}
              value={newPlanForm.featuresText}
              onChange={(e) => setNewPlanForm((f) => ({ ...f, featuresText: e.target.value }))}
            />
            <TextInput
              label="Подпись внизу карточки (опционально)"
              placeholder="Например: Без скрытых комиссий за заказы"
              value={newPlanForm.note}
              onChange={(e) => setNewPlanForm((f) => ({ ...f, note: e.target.value }))}
            />
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
              <Switch
                label="Выделить как популярный тариф"
                checked={newPlanForm.is_featured}
                onChange={(e) => setNewPlanForm((f) => ({ ...f, is_featured: e.target.checked }))}
              />
              <Switch
                label="Показывать на лендинге"
                checked={newPlanForm.is_visible}
                onChange={(e) => setNewPlanForm((f) => ({ ...f, is_visible: e.target.checked }))}
              />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <Button variant="default" type="button" onClick={() => setCreatePlanOpen(false)}>
                Отмена
              </Button>
              <Button type="submit" loading={creatingPlan}>
                Создать подписку
              </Button>
            </div>
          </Stack>
        </form>
      </Modal>

      {/* Dangerous Operation Explicit Confirmation Modal (Refund) */}
      <Modal opened={Boolean(refundTarget)} onClose={() => setRefundTarget(null)} centered title="Подтверждение возврата платежа">
        {refundTarget && (
          <Stack gap="md">
            <Alert color="red" icon={<DangerTriangleBoldDuotoneIcon size={18} />}>
              Вы собираетесь оформить возврат платежа <strong>{refundTarget.order_number}</strong> на сумму <strong>{formatRub(refundTarget.amount)}</strong>. Это действие будет зафиксировано в финансовом журнале и аудите.
            </Alert>
            <div className="flex gap-2 justify-end">
              <Button variant="default" onClick={() => setRefundTarget(null)}>Отмена</Button>
              <Button
                color="red"
                onClick={async () => {
                  await apiRequest(`/api/admin/payments/${refundTarget.id}/action`, { method: 'POST', body: { action: 'refund' } });
                  setRefundTarget(null);
                  notifications.show({ title: 'Возврат выполнен', message: 'Финансовая аналитика пересчитана.', color: 'green' });
                  loadOverview();
                }}
              >
                Подтвердить возврат
              </Button>
            </div>
          </Stack>
        )}
      </Modal>

      {/* Create User Modal (All Roles + Issued Credentials) */}
      <Modal
        opened={createUserOpen}
        onClose={() => {
          setCreateUserOpen(false);
          setIssuedCredentials(null);
        }}
        size="lg"
        centered
        title={issuedCredentials ? 'Доступ для пользователя создан' : 'Создать нового пользователя'}
      >
        {issuedCredentials ? (
          <Stack gap="md">
            <Alert color="green" icon={<ShieldCheckBoldDuotoneIcon size={18} />} title="Аккаунт успешно зарегистрирован">
              Передайте эти данные клиенту или сотруднику. При входе в личный кабинет он сразу увидит прикреплённую подписку.
            </Alert>
            <div
              className="p-4 rounded-xl border space-y-2 text-xs font-mono-num"
              style={{ borderColor: 'var(--restavo-border)', backgroundColor: 'var(--restavo-page-bg)' }}
            >
              <div className="flex justify-between gap-2">
                <span style={{ color: 'var(--restavo-muted)' }}>Email:</span>
                <strong style={{ color: 'var(--restavo-heading)' }}>{issuedCredentials.email}</strong>
              </div>
              <div className="flex justify-between gap-2">
                <span style={{ color: 'var(--restavo-muted)' }}>Пароль:</span>
                <strong style={{ color: 'var(--restavo-accent)' }}>{issuedCredentials.password}</strong>
              </div>
              <div className="flex justify-between gap-2">
                <span style={{ color: 'var(--restavo-muted)' }}>Роль:</span>
                <strong>{translateRole(issuedCredentials.user.role)}</strong>
              </div>
            </div>
            <div className="flex flex-col sm:flex-row gap-2">
              <Button
                variant="light"
                fullWidth
                leftSection={<CopyBoldDuotoneIcon size={15} />}
                onClick={() =>
                  copyToClipboard(
                    `Доступ в личный кабинет ${brandName}:\nEmail: ${issuedCredentials.email}\nПароль: ${issuedCredentials.password}`,
                    'Доступ скопирован'
                  )
                }
              >
                Копировать логин и пароль
              </Button>
              <Button
                fullWidth
                leftSection={<WalletMoneyBoldDuotoneIcon size={15} />}
                onClick={() => {
                  const target = issuedCredentials.user;
                  setCreateUserOpen(false);
                  setIssuedCredentials(null);
                  openAssignSubModal(target);
                }}
              >
                Сразу назначить подписку
              </Button>
            </div>
          </Stack>
        ) : (
          <form onSubmit={handleCreateUser}>
            <Stack gap="sm">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <TextInput
                  label="Email (логин)"
                  type="email"
                  required
                  placeholder="client@restaurant.ru"
                  value={newUserForm.email}
                  onChange={(e) => setNewUserForm((f) => ({ ...f, email: e.target.value }))}
                />
                <Select
                  label="Роль в системе"
                  value={newUserForm.role}
                  onChange={(v) => v && setNewUserForm((f) => ({ ...f, role: v as any }))}
                  data={[
                    { value: 'customer', label: 'Клиент (личный кабинет)' },
                    { value: 'manager', label: 'Менеджер (CRM и клиенты)' },
                    { value: 'admin', label: 'Администратор', disabled: user.role !== 'super_admin' },
                    { value: 'super_admin', label: 'Суперадминистратор', disabled: user.role !== 'super_admin' },
                  ]}
                />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <TextInput
                  label="Имя"
                  required
                  placeholder="Иван"
                  value={newUserForm.first_name}
                  onChange={(e) => setNewUserForm((f) => ({ ...f, first_name: e.target.value }))}
                />
                <TextInput
                  label="Фамилия"
                  placeholder="Петров"
                  value={newUserForm.last_name}
                  onChange={(e) => setNewUserForm((f) => ({ ...f, last_name: e.target.value }))}
                />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <TextInput
                  label="Пароль (пусто = сгенерировать автоматически)"
                  placeholder="Минимум 6 символов"
                  value={newUserForm.password}
                  onChange={(e) => setNewUserForm((f) => ({ ...f, password: e.target.value }))}
                />
                <TextInput
                  label="Компания / Заведение"
                  placeholder="Суши-бар Сакура"
                  value={newUserForm.company_name}
                  onChange={(e) => setNewUserForm((f) => ({ ...f, company_name: e.target.value }))}
                />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <TextInput
                  label="Телефон"
                  placeholder="+7 (999) 000-00-00"
                  value={newUserForm.phone}
                  onChange={(e) => setNewUserForm((f) => ({ ...f, phone: e.target.value }))}
                />
                <TextInput
                  label="Telegram"
                  placeholder="@owner"
                  value={newUserForm.telegram_username}
                  onChange={(e) => setNewUserForm((f) => ({ ...f, telegram_username: e.target.value }))}
                />
                <Select
                  label="Тип клиента"
                  value={newUserForm.client_type}
                  onChange={(v) => v && setNewUserForm((f) => ({ ...f, client_type: v as any }))}
                  data={[
                    { value: 'ip', label: 'ИП' },
                    { value: 'ooo', label: 'ООО' },
                    { value: 'individual', label: 'Физлицо' },
                  ]}
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <Button variant="default" type="button" onClick={() => setCreateUserOpen(false)}>
                  Отмена
                </Button>
                <Button type="submit" loading={creatingUser}>
                  Создать аккаунт
                </Button>
              </div>
            </Stack>
          </form>
        )}
      </Modal>

      {/* Edit User Role / Profile / Password Reset Modal */}
      <Modal
        opened={Boolean(editingUser)}
        onClose={() => setEditingUser(null)}
        centered
        size="md"
        title={`Редактировать: ${editingUser?.email || ''}`}
      >
        {editingUser && (
          <form onSubmit={handleSaveUserEdit}>
            <Stack gap="sm">
              <Select
                label="Роль"
                value={editUserForm.role}
                disabled={editingUser.id === user.id}
                onChange={(v) => v && setEditUserForm((f) => ({ ...f, role: v as any }))}
                data={[
                  { value: 'customer', label: 'Клиент' },
                  { value: 'manager', label: 'Менеджер' },
                  { value: 'admin', label: 'Администратор', disabled: user.role !== 'super_admin' },
                  { value: 'super_admin', label: 'Суперадминистратор', disabled: user.role !== 'super_admin' },
                ]}
              />
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <TextInput
                  label="Имя"
                  required
                  value={editUserForm.first_name}
                  onChange={(e) => setEditUserForm((f) => ({ ...f, first_name: e.target.value }))}
                />
                <TextInput
                  label="Фамилия"
                  value={editUserForm.last_name}
                  onChange={(e) => setEditUserForm((f) => ({ ...f, last_name: e.target.value }))}
                />
              </div>
              <TextInput
                label="Компания / Заведение"
                value={editUserForm.company_name}
                onChange={(e) => setEditUserForm((f) => ({ ...f, company_name: e.target.value }))}
              />
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <TextInput
                  label="Телефон"
                  value={editUserForm.phone}
                  onChange={(e) => setEditUserForm((f) => ({ ...f, phone: e.target.value }))}
                />
                <TextInput
                  label="Telegram"
                  value={editUserForm.telegram_username}
                  onChange={(e) => setEditUserForm((f) => ({ ...f, telegram_username: e.target.value }))}
                />
              </div>
              <TextInput
                label="Установить новый пароль (оставьте пустым, чтобы не менять)"
                placeholder="Минимум 6 символов"
                value={editUserForm.newPassword}
                onChange={(e) => setEditUserForm((f) => ({ ...f, newPassword: e.target.value }))}
              />
              <div className="flex justify-end gap-2 pt-2">
                <Button variant="default" type="button" onClick={() => setEditingUser(null)}>
                  Отмена
                </Button>
                <Button type="submit" loading={savingUser}>
                  Сохранить изменения
                </Button>
              </div>
            </Stack>
          </form>
        )}
      </Modal>

      {/* Assign Personal / Custom Subscription Modal */}
      <Modal
        opened={Boolean(assignSubUser)}
        onClose={() => setAssignSubUser(null)}
        size="lg"
        centered
        title={`Назначить подписку: ${assignSubUser?.first_name || ''} (${assignSubUser?.email || ''})`}
      >
        {assignSubUser && (
          <form onSubmit={handleAssignSubscription}>
            <Stack gap="sm">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <TextInput
                  label="Название проекта / заведения"
                  required
                  placeholder="Пиццерия Неаполь"
                  value={assignSubForm.siteName}
                  onChange={(e) => setAssignSubForm((f) => ({ ...f, siteName: e.target.value }))}
                />
                <Select
                  label="Формат заведения"
                  value={assignSubForm.venueType}
                  onChange={(v) => v && setAssignSubForm((f) => ({ ...f, venueType: v }))}
                  data={['Ресторан доставки', 'Пиццерия', 'Суши-бар', 'Бургерная', 'Кофейня', 'Сеть заведений']}
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <Select
                  label="Базовый тариф или индивидуальный"
                  value={assignSubForm.planCode}
                  onChange={(v) => {
                    if (!v) return;
                    const found = (data?.plans || bootstrap.plans).find((p: any) => p.code === v);
                    setAssignSubForm((f) => ({
                      ...f,
                      planCode: v,
                      customTitle: found ? found.name : 'Персональная подписка',
                      monthlyPrice: found ? Number(found.monthly_price) : f.monthlyPrice,
                      setupFee: found ? Number(found.setup_fee) : f.setupFee,
                    }));
                  }}
                  data={[
                    { value: 'custom', label: 'Персональная (индивидуальные условия)' },
                    ...(data?.plans || bootstrap.plans).map((p: any) => ({
                      value: p.code,
                      label: `${p.name} (${formatRub(p.monthly_price)}/мес)`,
                    })),
                  ]}
                />
                <TextInput
                  label="Название подписки для клиента"
                  placeholder="Персональный VIP тариф"
                  value={assignSubForm.customTitle}
                  onChange={(e) => setAssignSubForm((f) => ({ ...f, customTitle: e.target.value }))}
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <NumberInput
                  label="Персональная цена (₽/мес)"
                  min={0}
                  value={assignSubForm.monthlyPrice}
                  onChange={(v) => setAssignSubForm((f) => ({ ...f, monthlyPrice: Number(v) || 0 }))}
                />
                <NumberInput
                  label="Запуск под ключ (₽ разово)"
                  min={0}
                  value={assignSubForm.setupFee}
                  onChange={(v) => setAssignSubForm((f) => ({ ...f, setupFee: Number(v) || 0 }))}
                />
                <NumberInput
                  label="Период оплаты (мес)"
                  min={1}
                  max={36}
                  value={assignSubForm.periodMonths}
                  onChange={(v) => setAssignSubForm((f) => ({ ...f, periodMonths: Math.max(1, Number(v) || 1) }))}
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <TextInput
                  label="Домен (необязательно)"
                  placeholder="pizza-site.ru"
                  value={assignSubForm.domain}
                  onChange={(e) => setAssignSubForm((f) => ({ ...f, domain: e.target.value }))}
                />
                <Select
                  label="Способ оплаты по умолчанию"
                  value={assignSubForm.provider}
                  onChange={(v) => v && setAssignSubForm((f) => ({ ...f, provider: v }))}
                  data={(() => {
                    const enabledPayments = (data?.integrations || []).filter(
                      (i: any) => i.category === 'payment' && i.is_enabled
                    );
                    if (enabledPayments.length > 0) {
                      return enabledPayments.map((p: any) => ({ value: p.code, label: p.name }));
                    }
                    return [
                      { value: 'yookassa', label: 'ЮKassa (Карты РФ, СБП)' },
                      { value: 'tbank', label: 'Т-Банк Эквайринг' },
                      { value: 'invoice', label: 'Безналичный счёт ООО/ИП' },
                    ];
                  })()}
                />
              </div>

              <Textarea
                label="Согласованные персональные условия (видны клиенту в счёте)"
                placeholder="Например: перенос меню из iiko в подарок, 2 точки доставки, Telegram Mini App включён..."
                autosize
                minRows={4}
                maxRows={10}
                value={assignSubForm.customTerms}
                onChange={(e) => setAssignSubForm((f) => ({ ...f, customTerms: e.target.value }))}
              />

              <Checkbox
                label={`Включить модуль ${brandName} Mini (Telegram Mini App)`}
                checked={assignSubForm.includeMini}
                onChange={(e) => setAssignSubForm((f) => ({ ...f, includeMini: e.target.checked }))}
              />

              <SegmentedControl
                fullWidth
                size="xs"
                value={assignSubForm.initialStatus}
                onChange={(v) => setAssignSubForm((f) => ({ ...f, initialStatus: v as any }))}
                data={[
                  { value: 'pending', label: 'Выставить к оплате в ЛК (клиент нажмёт «Оплатить»)' },
                  { value: 'active', label: 'Уже оплачено (активировать сразу)' },
                ]}
              />

              <div
                className="p-3.5 rounded-xl border flex items-center justify-between text-xs font-mono-num"
                style={{ borderColor: 'var(--restavo-border)', backgroundColor: 'var(--restavo-page-bg)' }}
              >
                <span style={{ color: 'var(--restavo-muted)' }}>
                  Итоговый счёт ({assignSubForm.periodMonths} мес × {formatRub(assignSubForm.monthlyPrice)}
                  {assignSubForm.setupFee > 0 ? ` + запуск ${formatRub(assignSubForm.setupFee)}` : ''}):
                </span>
                <strong className="text-base" style={{ color: 'var(--restavo-heading)' }}>
                  {formatRub(assignSubForm.monthlyPrice * assignSubForm.periodMonths + assignSubForm.setupFee)}
                </strong>
              </div>

              <div className="flex justify-end gap-2 pt-1">
                <Button variant="default" type="button" onClick={() => setAssignSubUser(null)}>
                  Отмена
                </Button>
                <Button type="submit" loading={assigningSub}>
                  {assignSubForm.initialStatus === 'active' ? 'Назначить и активировать' : 'Прикрепить подписку к аккаунту'}
                </Button>
              </div>
            </Stack>
          </form>
        )}
      </Modal>
    </div>
  );
}

function PlanQuickEditor({ plan, onSaved }: { plan: any; onSaved: () => Promise<void> }) {
  const [name, setName] = useState<string>(plan.name || '');
  const [audience, setAudience] = useState<string>(plan.target_audience || '');
  const [description, setDescription] = useState<string>(plan.description || '');
  const [price, setPrice] = useState<number>(Number(plan.monthly_price) || 0);
  const [setupFee, setSetupFee] = useState<number>(Number(plan.setup_fee) || 0);
  const [featuresText, setFeaturesText] = useState<string>(
    Array.isArray(plan.features) ? plan.features.join('\n') : ''
  );
  const [isFeatured, setIsFeatured] = useState<boolean>(Boolean((plan.limits as any)?.featured));
  const [isVisible, setIsVisible] = useState<boolean>(Boolean(plan.is_visible !== false && plan.is_visible !== 0));
  const [applyExisting, setApplyExisting] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);

  return (
    <div
      className="p-4 rounded-2xl border space-y-3 flex flex-col justify-between"
      style={{
        borderColor: isFeatured ? 'var(--restavo-primary)' : 'var(--restavo-border)',
        backgroundColor: 'var(--restavo-page-bg)',
      }}
    >
      <div className="space-y-3">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <div className="font-bold text-sm truncate" style={{ color: 'var(--restavo-heading)' }}>
              {name || plan.name}
            </div>
            <div className="font-mono-num text-[11px]" style={{ color: 'var(--restavo-muted)' }}>
              код: {plan.code} {isFeatured ? '· ★ Популярный' : ''}
            </div>
          </div>
          <Switch
            size="xs"
            checked={isVisible}
            onChange={(e) => setIsVisible(e.target.checked)}
            title="Видимость на лендинге"
          />
        </div>

        <div className="grid grid-cols-2 gap-2">
          <NumberInput size="xs" label="Цена / мес (₽)" min={0} value={price} onChange={(v) => setPrice(Number(v) || 0)} />
          <NumberInput size="xs" label="Запуск (₽)" min={0} value={setupFee} onChange={(v) => setSetupFee(Number(v) || 0)} />
        </div>

        {expanded && (
          <Stack gap="xs" className="pt-1">
            <TextInput size="xs" label="Название тарифа" value={name} onChange={(e) => setName(e.target.value)} />
            <TextInput size="xs" label="Аудитория" value={audience} onChange={(e) => setAudience(e.target.value)} />
            <TextInput size="xs" label="Краткое описание" value={description} onChange={(e) => setDescription(e.target.value)} />
            <Textarea
              size="sm"
              label="Пункты тарифа (по строкам)"
              autosize
              minRows={5}
              maxRows={12}
              value={featuresText}
              onChange={(e) => setFeaturesText(e.target.value)}
            />
            <Switch
              size="xs"
              label="Выделить как популярный"
              checked={isFeatured}
              onChange={(e) => setIsFeatured(e.target.checked)}
            />
          </Stack>
        )}

        <Checkbox
          size="xs"
          label="Применить цену к действующим клиентам"
          checked={applyExisting}
          onChange={(e) => setApplyExisting(e.target.checked)}
        />
      </div>

      <div className="space-y-2 pt-2">
        <div className="flex flex-wrap gap-2">
          <Button
            size="xs"
            variant="default"
            className="flex-1 min-w-[140px]"
            onClick={() => setExpanded((v) => !v)}
          >
            {expanded ? 'Скрыть поля' : 'Изменить состав'}
          </Button>
          <Button
            size="xs"
            color="red"
            variant="subtle"
            loading={deleting}
            title="Удалить тариф"
            onClick={async () => {
              setDeleting(true);
              try {
                await apiRequest(`/api/admin/plans/${plan.code}`, { method: 'DELETE' });
                notifications.show({ title: `Тариф «${name}» удалён`, message: 'Блок тарифов на лендинге обновлён.', color: 'green' });
                await onSaved();
              } catch (err: any) {
                notifications.show({ title: 'Не удалось удалить тариф', message: err.message, color: 'red' });
              } finally {
                setDeleting(false);
              }
            }}
          >
            <TrashBinTrashBoldDuotoneIcon size={15} />
          </Button>
        </div>
        <Button
          size="xs"
          fullWidth
          loading={saving}
          onClick={async () => {
            setSaving(true);
            try {
              const features = featuresText
                .split('\n')
                .map((l) => l.trim())
                .filter(Boolean);
              await apiRequest(`/api/admin/plans/${plan.code}`, {
                method: 'PATCH',
                body: {
                  name: name.trim() || plan.name,
                  target_audience: audience.trim(),
                  description: description.trim(),
                  monthly_price: price,
                  setup_fee: setupFee,
                  features,
                  is_featured: isFeatured,
                  is_visible: isVisible,
                  apply_changes_to_existing: applyExisting,
                },
              });
              notifications.show({ title: `Тариф «${name || plan.name}» обновлён`, message: 'Изменения применены на лендинге и в биллинге.', color: 'green' });
              await onSaved();
            } catch (err: any) {
              notifications.show({ title: 'Ошибка обновления тарифа', message: err.message, color: 'red' });
            } finally {
              setSaving(false);
            }
          }}
        >
          Сохранить тариф
        </Button>
      </div>
    </div>
  );
}
