import React, { useEffect, useMemo, useState } from 'react';
import {
  Accordion,
  Button,
  Checkbox,
  Divider,
  Drawer,
  Modal,
  Select,
  Stack,
  Text,
  Textarea,
  TextInput,
} from '@mantine/core';
import { notifications } from '@mantine/notifications';
import {
  ArrowRightBoldDuotoneIcon,
  BellBoldDuotoneIcon,
  Chart2BoldDuotoneIcon,
  Document2BoldDuotoneIcon,
  HeadphonesRoundBoldDuotoneIcon,
  Login2BoldDuotoneIcon,
  MonitorBoldDuotoneIcon,
  MoonBoldDuotoneIcon,
  Palette2BoldDuotoneIcon,
  Rocket2BoldDuotoneIcon,
  SendSquareBoldDuotoneIcon,
  Server2BoldDuotoneIcon,
  ShieldCheckBoldDuotoneIcon,
  ShieldUserBoldDuotoneIcon,
  Shop2BoldDuotoneIcon,
  Smartphone2BoldDuotoneIcon,
  Sun2BoldDuotoneIcon,
  WalletMoneyBoldDuotoneIcon,
} from '@solar-icons/react';
import { apiRequest, formatRub } from '../api';
import { PublicBootstrap, UserProfile } from '../types';
import { svgToSafeDataUri, translateProviderName } from '../utils/ruLabels';
import { getDomainConfig } from '../utils/domainRouting';
import { BrandMark, MenuBurgerIcon } from './BrandMark';
import {
  AggregatorSavingsCalculator,
  DirectionsShowcase,
  FormatDemosShowcase,
  InteractiveDishBuilder,
} from './LandingInteractiveBlocks';

interface LandingPageProps {
  bootstrap: PublicBootstrap;
  brandName: string;
  canToggleTheme: boolean;
  user: UserProfile | null;
  colorMode: 'light' | 'dark';
  onToggleColorMode: () => void;
  onOpenAuth: (tab: 'login' | 'register' | 'admin') => void;
  onGoBlog: () => void;
  onGoPortal: () => void;
  onGoAdmin: () => void;
  previewDraft?: boolean;
}

const DEFAULT_LANDING_BLOCKS: Array<{ key: string; title: string; is_visible: boolean }> = [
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

const DIRECTIONS = [
  'Суши',
  'Пицца',
  'Кофейни',
  'Рестораны',
  'Бары',
  'Пекарни',
  'Кондитерские',
  'Бургерные',
  'Кулинарии',
  'Готовая еда',
];

export function LandingPage({
  bootstrap,
  brandName,
  canToggleTheme,
  user,
  colorMode,
  onToggleColorMode,
  onOpenAuth,
  onGoBlog,
  onGoPortal,
  onGoAdmin,
  previewDraft = false,
}: LandingPageProps) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [launchMode, setLaunchMode] = useState<'turnkey' | 'basic'>('turnkey');
  const domainConfig = useMemo(() => getDomainConfig(bootstrap.settings), [bootstrap.settings]);
  const hideAdminOnLanding = Boolean(domainConfig.hide_admin_link_on_landing);

  // Pricing & Checkout state
  const [periodMonths, setPeriodMonths] = useState<'1' | '3' | '6' | '12'>('1');
  const [checkoutOpen, setCheckoutOpen] = useState(false);
  const [selectedPlanCode, setSelectedPlanCode] = useState<string>('business');
  const [selectedAddons, setSelectedAddons] = useState<string[]>([]);
  const [promoCode, setPromoCode] = useState('');
  const paymentProviderOptions = useMemo(() => {
    const list = Array.isArray(bootstrap.paymentProviders) ? bootstrap.paymentProviders : [];
    if (list.length > 0) {
      return list.map((p) => ({
        value: p.code,
        label: p.feePercent > 0 ? `${p.name} (комиссия ${p.feePercent}%)` : p.name,
      }));
    }
    return [
      { value: 'yookassa', label: 'ЮKassa (Карты РФ, СБП)' },
      { value: 'tbank', label: 'Т-Банк Эквайринг' },
      { value: 'invoice', label: 'Безналичный счёт ООО/ИП' },
    ];
  }, [bootstrap.paymentProviders]);
  const [provider, setProvider] = useState<string>(() => paymentProviderOptions[0]?.value || 'yookassa');
  const [siteName, setSiteName] = useState('');
  const [venueType, setVenueType] = useState('Пиццерия');
  const [customerName, setCustomerName] = useState(user ? `${user.first_name} ${user.last_name}`.trim() : '');
  const [customerEmail, setCustomerEmail] = useState(user?.email || '');
  const [customerPhone, setCustomerPhone] = useState(user?.phone || '');
  const [priceCalc, setPriceCalc] = useState<{
    basePrice: number;
    setupFee: number;
    addonsTotal: number;
    periodDiscount: number;
    promoDiscount: number;
    promoError: string | null;
    total: number;
  } | null>(null);
  const [checkoutBusy, setCheckoutBusy] = useState(false);
  const [pendingOrder, setPendingOrder] = useState<{
    orderNumber: string;
    paymentId: number;
    totalAmount: number;
    provider: string;
  } | null>(null);

  // Lead form state
  const [leadName, setLeadName] = useState('');
  const [leadPhone, setLeadPhone] = useState('');
  const [leadTelegram, setLeadTelegram] = useState('');
  const [leadVenue, setLeadVenue] = useState('Ресторан / Доставка');
  const [leadComment, setLeadComment] = useState('');
  const [leadBusy, setLeadBusy] = useState(false);

  // CMS lookup helper
  const sectionMap = useMemo(() => {
    const map = new Map<string, any>();
    for (const sec of bootstrap.cmsSections) {
      map.set(sec.section_key, {
        ...sec,
        data: previewDraft ? sec.draft : sec.published,
      });
    }
    return map;
  }, [bootstrap.cmsSections, previewDraft]);

  const isVisible = (key: string) => sectionMap.get(key)?.is_visible !== false;
  const heroData = sectionMap.get('hero')?.data || {};
  const faqData = sectionMap.get('faq')?.data || { items: [] };

  const activePlans = useMemo(
    () => bootstrap.plans.filter((p) => p.is_visible),
    [bootstrap.plans]
  );
  const activeAddons = useMemo(
    () => bootstrap.addons.filter((a) => a.status === 'active'),
    [bootstrap.addons]
  );
  const miniAddon = activeAddons.find((a) => a.code === 'restavo_mini');

  const allowLandingPurchase = bootstrap.settings?.allow_landing_purchase !== false;

  useEffect(() => {
    if (paymentProviderOptions.length > 0 && !paymentProviderOptions.some((o) => o.value === provider)) {
      setProvider(paymentProviderOptions[0].value);
    }
  }, [paymentProviderOptions, provider]);

  const partnerLogos = useMemo(() => {
    const raw = bootstrap.settings?.landing_partners;
    if (!Array.isArray(raw)) return [];
    return raw.filter(
      (item: any) => item && item.is_visible !== false && typeof item.svg === 'string' && item.svg.includes('<svg')
    );
  }, [bootstrap.settings?.landing_partners]);

  const orderedBlocks = useMemo(() => {
    const raw = bootstrap.settings?.landing_blocks;
    if (!Array.isArray(raw) || raw.length === 0) return DEFAULT_LANDING_BLOCKS;
    const seen = new Set<string>();
    const normalized: Array<{ key: string; title: string; is_visible: boolean }> = [];
    for (const item of raw) {
      if (item && typeof item.key === 'string' && !seen.has(item.key)) {
        seen.add(item.key);
        normalized.push({
          key: item.key,
          title: item.title || item.key,
          is_visible: item.is_visible !== false,
        });
      }
    }
    for (const def of DEFAULT_LANDING_BLOCKS) {
      if (!seen.has(def.key)) normalized.push(def);
    }
    return normalized;
  }, [bootstrap.settings?.landing_blocks]);

  const visibleBlockKeys = useMemo(
    () => new Set(orderedBlocks.filter((b) => b.is_visible).map((b) => b.key)),
    [orderedBlocks]
  );

  useEffect(() => {
    if (!checkoutOpen) return;
    const timer = setTimeout(async () => {
      try {
        const res = await apiRequest<any>('/api/checkout/calculate', {
          method: 'POST',
          body: {
            planCode: selectedPlanCode,
            periodMonths: Number(periodMonths),
            addonCodes: selectedAddons,
            promoCode: promoCode.trim() || undefined,
          },
        });
        setPriceCalc(res);
      } catch {
        // ignore transient calc error
      }
    }, 180);
    return () => clearTimeout(timer);
  }, [checkoutOpen, selectedPlanCode, periodMonths, selectedAddons, promoCode]);

  function openCheckoutForPlan(planCode: string) {
    if (!allowLandingPurchase) {
      const plan = activePlans.find((p) => p.code === planCode);
      const label = plan ? `«${plan.name}» (${formatRub(plan.monthly_price)}/мес)` : planCode;
      setLeadComment(`Интересует тариф ${label} (${periodMonths} мес). Прошу связаться для обсуждения условий и подготовки доступа в кабинет.`);
      scrollToSection('lead-form');
      notifications.show({
        title: 'Подключение через менеджера',
        message: 'Оставьте заявку ниже — мы обсудим условия, откроем личный кабинет и прикрепим персональную подписку к оплате.',
        color: 'violet',
      });
      return;
    }
    if (!user) {
      notifications.show({
        title: 'Войдите или создайте аккаунт',
        message: 'Чтобы оформить подписку онлайн, сначала авторизуйтесь в личном кабинете.',
        color: 'violet',
      });
      onOpenAuth('register');
      return;
    }
    setSelectedPlanCode(planCode);
    setPendingOrder(null);
    setCustomerName(`${user.first_name} ${user.last_name}`.trim());
    setCustomerEmail(user.email);
    setCustomerPhone(user.phone || '');
    setCheckoutOpen(true);
  }

  function scrollToSection(id: string) {
    setMobileMenuOpen(false);
    document.getElementById(id)?.scrollIntoView({ behavior: 'smooth' });
  }

  async function handleCreateOrder(e: React.FormEvent) {
    e.preventDefault();
    if (!allowLandingPurchase) {
      setCheckoutOpen(false);
      scrollToSection('lead-form');
      return;
    }
    setCheckoutBusy(true);
    try {
      const res = await apiRequest<any>('/api/checkout', {
        method: 'POST',
        body: {
          planCode: selectedPlanCode,
          periodMonths: Number(periodMonths),
          addonCodes: selectedAddons,
          promocode: promoCode.trim() || undefined,
          provider,
          siteName: siteName.trim() || 'Мой ресторан',
          venueType,
        },
      });
      setPendingOrder(res);
      notifications.show({
        title: `Заказ ${res.orderNumber} сформирован`,
        message: 'Подтвердите оплату через выбранный шлюз, чтобы активировать сайт и подписку.',
      });
    } catch (err: any) {
      notifications.show({ title: 'Ошибка оформления', message: err.message, color: 'red' });
    } finally {
      setCheckoutBusy(false);
    }
  }

  async function handleSimulatePaymentSuccess() {
    if (!pendingOrder) return;
    setCheckoutBusy(true);
    try {
      await apiRequest(`/api/payments/${pendingOrder.paymentId}/confirm-webhook`, {
        method: 'POST',
        body: { event: 'payment.succeeded' },
      });
      notifications.show({
        title: 'Оплата подтверждена',
        message: `Заказ ${pendingOrder.orderNumber} оплачен. Сайт создан и доступен в Личном кабинете.`,
        color: 'green',
      });
      setCheckoutOpen(false);
      setPendingOrder(null);
      if (user) {
        onGoPortal();
      } else {
        onOpenAuth('login');
      }
    } catch (err: any) {
      notifications.show({ title: 'Ошибка подтверждения платежа', message: err.message, color: 'red' });
    } finally {
      setCheckoutBusy(false);
    }
  }

  async function handleSubmitLead(e: React.FormEvent) {
    e.preventDefault();
    setLeadBusy(true);
    try {
      await apiRequest('/api/public/leads', {
        method: 'POST',
        body: {
          name: leadName,
          phone: leadPhone,
          telegram: leadTelegram,
          venueType: leadVenue,
          comment: leadComment,
          source: 'landing_form',
        },
      });
      setLeadName('');
      setLeadPhone('');
      setLeadTelegram('');
      setLeadComment('');
      notifications.show({
        title: 'Заявка отправлена',
        message: `Менеджер ${brandName} свяжется с вами в ближайшее время и подготовит персональное демо.`,
        color: 'green',
      });
    } catch (err: any) {
      notifications.show({ title: 'Ошибка отправки', message: err.message, color: 'red' });
    } finally {
      setLeadBusy(false);
    }
  }

  const isAdminUser = Boolean(user && ['admin', 'super_admin', 'manager'].includes(user.role));

  const navLinks = [
    { id: 'directions', blockKey: 'directions', label: 'Направления' },
    { id: 'demos', blockKey: 'demos', label: 'Форматы' },
    { id: 'platform', blockKey: 'platform', label: 'Платформа' },
    { id: 'features', blockKey: 'features', label: 'Возможности' },
    { id: 'pricing', blockKey: 'pricing', label: 'Тарифы' },
    { id: 'faq', blockKey: 'faq', label: 'Вопрос-ответ' },
  ].filter((link) => visibleBlockKeys.has(link.blockKey));

  const periodDiscountFactor =
    periodMonths === '12' ? 0.85 : periodMonths === '6' ? 0.9 : periodMonths === '3' ? 0.95 : 1;

  // Dynamic responsive grid class that preserves ReStar card proportions for any custom plan count
  const pricingGridClass =
    activePlans.length === 1
      ? 'grid grid-cols-1 max-w-[440px] mx-auto gap-6'
      : activePlans.length === 2
      ? 'grid grid-cols-1 md:grid-cols-2 max-w-[880px] mx-auto gap-6 items-stretch'
      : 'grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 items-stretch';

  const defaultFaqItems = [
    {
      q: 'Есть ли у вас поддержка?',
      a: 'Да. Мы всегда на связи через мессенджеры и Telegram, отвечаем в течение рабочего дня. Регулярно обновляем сервис и предоставляем инструкции для самостоятельной работы.',
    },
    {
      q: 'Поможете ли вы с настройкой и запуском?',
      a: 'Да. Сопровождаем процесс и даём подробные пошаговые инструкции, чтобы вы быстро начали работать с системой.',
    },
    {
      q: 'Берёте комиссию с заказа?',
      a: 'Нет. В отличие от агрегаторов с комиссией 15–30%, у нас фиксированная подписка. Вы платите только за функционал, а вся прибыль от клиентов остаётся у вас. При активной программе лояльности рост повторных заказов в среднем +45%.',
    },
    {
      q: 'Это будет наше приложение и сайт?',
      a: 'Да. Оформление полностью под ваш бренд: название, логотип, фирменные цвета и собственный домен. Вы получаете полный контроль над клиентами и меню.',
    },
    {
      q: `Чем ${brandName} лучше собственной разработки?`,
      a: `Сделать собственный сайт и приложение дорого и долго (от 6 месяцев и 1,5 млн ₽). С ${brandName} вы сможете запустить решение с вашим дизайном всего за 3–7 дней, без программистов и лишних затрат. В комплекте уже есть онлайн-оплата, аналитика и push-уведомления.`,
    },
    {
      q: 'Зачем мне свой сайт и приложение, если я уже работаю через агрегаторы?',
      a: 'Агрегаторы берут от 15% до 35% с каждого заказа — и вы никогда не узнаете, кто ваши клиенты, потому что их данные принадлежат агрегатору. Собственная витрина даёт прямые заказы без комиссии и полный контроль над базой гостей: вы возвращаете их бонусами, пушами и акциями.',
    },
    {
      q: 'Нужны ли мне свои курьеры?',
      a: 'Нет. Мы подключаем Яндекс Доставку — курьеры приедут по вызову на каждый заказ. Если у вас уже есть свои курьеры, это тоже поддерживается.',
    },
  ];

  const renderedFaq = faqData.items?.length >= 5 ? faqData.items : defaultFaqItems;

  function renderLandingBlock(blockKey: string): React.ReactNode {
    switch (blockKey) {
      case 'hero':
        if (!isVisible('hero')) return null;
        return (
          <section
            key="hero"
            id="top"
            className="relative overflow-hidden pt-10 sm:pt-14 lg:pt-20 pb-12 lg:pb-16"
            style={{
              background:
                'radial-gradient(ellipse 56% 48% at 76% 36%, color-mix(in srgb, var(--restavo-primary) 24%, transparent), transparent 70%), radial-gradient(ellipse 46% 36% at 15% 12%, color-mix(in srgb, var(--restavo-accent) 12%, transparent), transparent 65%), var(--restavo-page-bg)',
            }}
          >
            <div className="max-w-[1260px] mx-auto px-4 sm:px-6 relative z-10">
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-center">
                <div className="lg:col-span-6 space-y-6">
                  <div className="rs-eyebrow">
                    <span className="rs-eyebrow-dot" />
                    <span>{heroData.eyebrow || 'Для ресторанов, кафе и служб доставки'}</span>
                  </div>

                  <h1
                    className="text-[28px] sm:text-[46px] lg:text-[54px] font-extrabold leading-[1.08] tracking-tight headline-balance m-0"
                    style={{ color: 'var(--restavo-heading)' }}
                  >
                    Сайт и приложение для ресторана,
                    <span className="block rs-gradient-text mt-1">
                      которые увеличивают вашу прибыль
                    </span>
                  </h1>

                  <p
                    className="text-sm sm:text-lg leading-relaxed max-w-[590px] m-0"
                    style={{ color: 'var(--restavo-muted)' }}
                  >
                    Онлайн-заказы, бонусная система, push-уведомления, кэшбэк, отзывы и CRM под вашим брендом — всё в одной системе для роста доставки и повторных продаж.
                  </p>

                  <div className="flex flex-wrap items-center gap-x-3 sm:gap-x-4 gap-y-1.5 text-xs sm:text-sm font-medium" style={{ color: 'var(--restavo-body)' }}>
                    <span className="font-bold tracking-wider" style={{ color: 'var(--restavo-accent)' }}>
                      ★★★★★
                    </span>
                    <span>Без комиссии с заказов</span>
                    <span style={{ color: 'var(--restavo-muted)' }}>·</span>
                    <span>Запуск за 3–7 дней</span>
                    <span style={{ color: 'var(--restavo-muted)' }}>·</span>
                    <span>Выделенный сервер и CRM</span>
                  </div>

                  <div className="flex flex-col sm:flex-row gap-3 pt-1">
                    <button
                      type="button"
                      onClick={() => scrollToSection(allowLandingPurchase ? 'pricing' : 'lead-form')}
                      className="rs-btn-glow px-6 sm:px-7 py-3.5 sm:py-4 text-sm sm:text-base inline-flex items-center justify-center gap-2 cursor-pointer text-center leading-snug"
                    >
                      <span>{allowLandingPurchase ? 'Получить демо' : 'Оставить заявку на подключение'}</span>
                      <ArrowRightBoldDuotoneIcon size={19} className="shrink-0" />
                    </button>
                    <button
                      type="button"
                      onClick={() => scrollToSection('demos')}
                      className="rs-btn-ghost px-5 sm:px-6 py-3.5 sm:py-4 text-sm sm:text-base inline-flex items-center justify-center gap-2 cursor-pointer text-center leading-snug"
                    >
                      <span>Смотреть готовые форматы</span>
                    </button>
                  </div>
                </div>

                <div className="lg:col-span-6 space-y-3.5 sm:space-y-4 min-w-0">
                  <div
                    className="relative rounded-[24px] sm:rounded-[28px] overflow-hidden border p-1.5 sm:p-2"
                    style={{
                      borderColor: 'color-mix(in srgb, var(--restavo-primary) 42%, var(--restavo-border))',
                      background:
                        'linear-gradient(155deg, color-mix(in srgb, var(--restavo-primary) 16%, var(--restavo-card-bg)), var(--restavo-card-bg))',
                      boxShadow: '0 32px 90px color-mix(in srgb, var(--restavo-primary) 24%, rgba(0,0,0,0.5))',
                    }}
                  >
                    <img
                      src="/src/assets/images/restavo_hero_showcase_1796092818311.jpg"
                      alt={`Приложение и сайт для ресторана ${brandName}`}
                      className="w-full aspect-[16/10] object-cover rounded-[18px] sm:rounded-[22px] block"
                    />
                  </div>

                  <div className="grid grid-cols-3 gap-2 sm:gap-3">
                    {[
                      { value: '0%', label: 'Комиссия с заказов' },
                      { value: '3–7 дн', label: 'Запуск под ключ' },
                      { value: '24/7', label: 'Поддержка и VPS' },
                    ].map((fact) => (
                      <div
                        key={fact.label}
                        className="rounded-2xl border p-2.5 sm:p-4 text-center min-w-0"
                        style={{
                          borderColor: 'var(--restavo-border)',
                          backgroundColor: 'color-mix(in srgb, var(--restavo-card-bg) 88%, transparent)',
                        }}
                      >
                        <div className="text-base sm:text-2xl font-extrabold font-mono-num rs-gradient-text leading-tight">
                          {fact.value}
                        </div>
                        <div className="text-[10.5px] sm:text-xs mt-1 leading-tight" style={{ color: 'var(--restavo-muted)' }}>
                          {fact.label}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          </section>
        );

      case 'partners_marquee': {
        if (partnerLogos.length === 0) return null;
        const repeated =
          partnerLogos.length < 6
            ? [...partnerLogos, ...partnerLogos, ...partnerLogos, ...partnerLogos]
            : [...partnerLogos, ...partnerLogos];
        return (
          <section
            key="partners_marquee"
            aria-label="Партнёры и интеграции"
            className="border-y py-5 sm:py-6 overflow-hidden"
            style={{
              borderColor: 'var(--restavo-border)',
              backgroundColor: 'color-mix(in srgb, var(--restavo-section-bg) 78%, transparent)',
            }}
          >
            <div className="rs-marquee-track items-center gap-10 sm:gap-14">
              {repeated.map((partner: any, idx: number) => {
                const src = svgToSafeDataUri(partner.svg, colorMode);
                if (!src) return null;
                const heightPx = Math.max(16, Math.min(72, Number(partner.height) || 30));
                return (
                  <div
                    key={`${partner.id || partner.name}-${idx}`}
                    className="shrink-0 flex items-center justify-center px-2"
                    title={partner.name}
                  >
                    <img
                      src={src}
                      alt={partner.name || 'Партнёр'}
                      style={{ height: `${heightPx}px`, width: 'auto' }}
                      className="block object-contain opacity-85 hover:opacity-100 transition-opacity select-none"
                      draggable={false}
                    />
                  </div>
                );
              })}
            </div>
          </section>
        );
      }

      case 'directions':
        return (
          <section
            key="directions"
            id="directions"
            className="py-16 lg:py-24 relative overflow-hidden"
            style={{ backgroundColor: 'var(--restavo-section-bg)' }}
          >
            <DirectionsShowcase
              brandName={brandName}
              allowLandingPurchase={allowLandingPurchase}
              onSelectPlan={() => scrollToSection(allowLandingPurchase ? 'pricing' : 'lead-form')}
              onOpenLead={() => scrollToSection('lead-form')}
            />
          </section>
        );

      case 'dish_builder':
        return <InteractiveDishBuilder key="dish_builder" onSelectPlan={() => scrollToSection('pricing')} />;

      case 'demos':
        return (
          <FormatDemosShowcase
            key="demos"
            brandName={brandName}
            allowLandingPurchase={allowLandingPurchase}
            onSelectPlan={() => scrollToSection(allowLandingPurchase ? 'pricing' : 'lead-form')}
            onOpenLead={() => scrollToSection('lead-form')}
          />
        );

      case 'platform':
        return (
          <section key="platform" id="platform" className="py-16 lg:py-24" style={{ backgroundColor: 'var(--restavo-page-bg)' }}>
            <div className="max-w-[1220px] mx-auto px-4 sm:px-6">
              <div className="text-center max-w-3xl mx-auto mb-10 sm:mb-14">
                <div className="rs-eyebrow mb-4">
                  <span className="rs-eyebrow-dot" />
                  <span>Все в одной платформе</span>
                </div>
                <h2
                  className="text-3xl sm:text-4xl lg:text-[48px] font-extrabold leading-[1.06] tracking-tight headline-balance"
                  style={{ color: 'var(--restavo-heading)' }}
                >
                  Все в одной <span className="rs-gradient-text">платформе</span>
                </h2>
                <p className="text-sm sm:text-base mt-4 max-w-2xl mx-auto" style={{ color: 'var(--restavo-muted)' }}>
                  {brandName} объединяет все инструменты для роста ресторана: от сайта и приложения до лояльности, автоматизации и маркетинга.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
                {[
                  {
                    num: '01',
                    icon: <MonitorBoldDuotoneIcon size={24} color="var(--restavo-accent)" />,
                    title: 'Ваш сайт и приложение',
                    desc: 'Принимайте заказы удобно на любом устройстве — веб-сайт и Telegram Mini App в едином стиле.',
                    cta: 'Смотреть демо',
                    target: 'demos',
                  },
                  {
                    num: '02',
                    icon: <BellBoldDuotoneIcon size={24} color="var(--restavo-accent)" />,
                    title: 'Лояльность и CRM',
                    desc: 'Возвращайте гостей и увеличивайте количество повторных заказов с помощью бонусов и сегментов.',
                    cta: 'Вовлечённость',
                    target: 'retention',
                  },
                  {
                    num: '03',
                    icon: <Server2BoldDuotoneIcon size={24} color="var(--restavo-accent)" />,
                    title: 'Автоматизация бизнеса',
                    desc: 'Интеграции с кассами, расчёт зон доставки, онлайн-оплата и изолированный сервер.',
                    cta: 'Этапы запуска',
                    target: 'launch-timeline',
                  },
                  {
                    num: '04',
                    icon: <Chart2BoldDuotoneIcon size={24} color="var(--restavo-accent)" />,
                    title: 'Маркетинг и аналитика',
                    desc: 'Промокоды, push-рассылки, реферальная программа и детальная аналитика продаж.',
                    cta: 'Тарифы',
                    target: 'pricing',
                  },
                ].map((card) => (
                  <article key={card.num} className="rs-glass-card p-6 flex flex-col justify-between gap-6">
                    <div>
                      <div className="flex items-center justify-between mb-6">
                        <span
                          className="font-mono-num text-sm font-extrabold px-2.5 py-1 rounded-lg"
                          style={{
                            backgroundColor: 'color-mix(in srgb, var(--restavo-primary) 16%, transparent)',
                            color: 'var(--restavo-accent)',
                          }}
                        >
                          {card.num}
                        </span>
                        <div
                          className="w-11 h-11 rounded-2xl flex items-center justify-center border"
                          style={{
                            borderColor: 'var(--restavo-border)',
                            backgroundColor: 'var(--restavo-page-bg)',
                          }}
                        >
                          {card.icon}
                        </div>
                      </div>
                      <h3 className="text-xl font-extrabold leading-snug" style={{ color: 'var(--restavo-heading)' }}>
                        {card.title}
                      </h3>
                      <p className="text-sm mt-2.5 leading-relaxed" style={{ color: 'var(--restavo-muted)' }}>
                        {card.desc}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => scrollToSection(card.target)}
                      className="inline-flex items-center gap-2 text-sm font-bold bg-transparent border-0 p-0 cursor-pointer"
                      style={{ color: 'var(--restavo-accent)' }}
                    >
                      <span>{card.cta}</span>
                      <ArrowRightBoldDuotoneIcon size={16} />
                    </button>
                  </article>
                ))}
              </div>
            </div>
          </section>
        );

      case 'features':
        return (
          <section key="features" id="features" className="py-16 lg:py-24" style={{ backgroundColor: 'var(--restavo-section-bg)' }}>
            <div className="max-w-[1220px] mx-auto px-4 sm:px-6 space-y-12">
              <div className="text-center max-w-3xl mx-auto">
                <div className="rs-eyebrow mb-4">
                  <span className="rs-eyebrow-dot" />
                  <span>Возможности</span>
                </div>
                <h2
                  className="text-3xl sm:text-4xl lg:text-[48px] font-extrabold leading-[1.06] tracking-tight headline-balance"
                  style={{ color: 'var(--restavo-heading)' }}
                >
                  Возможности <span className="rs-gradient-text">{brandName}</span>
                </h2>
                <p className="text-sm sm:text-base mt-4" style={{ color: 'var(--restavo-muted)' }}>
                  Всё, что нужно ресторану для роста продаж и автоматизации доставки.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
                {[
                  {
                    img: '/src/assets/images/restavo_site_preview_1796092818212.jpg',
                    tag: 'Веб-сайт',
                    isNew: false,
                    title: `${brandName} Site`,
                    desc: 'Сайт доставки на вашем домене и выделенном сервере: корзина, модификаторы, онлайн-оплата и расчёт зон.',
                    target: 'pricing',
                  },
                  {
                    img: '/src/assets/images/restavo_mini_telegram_1796092820165.jpg',
                    tag: 'Мессенджеры',
                    isNew: true,
                    title: `${brandName} Mini`,
                    desc: 'Telegram Mini App и витрина в мессенджере: заказ в 2 клика без скачивания из App Store и Google Play.',
                    target: 'demos',
                  },
                  {
                    img: '/src/assets/images/blog_cover_loyalty_crm_1796147483559.jpg',
                    tag: 'Клиенты',
                    isNew: true,
                    title: 'Сегменты и возврат гостей',
                    desc: '10 сегментов по ритму покупок каждого гостя. Автосценарии возвращают выпавших с личным промокодом.',
                    target: 'retention',
                  },
                  {
                    img: '/src/assets/images/blog_cover_cafe_app_1796147481961.jpg',
                    tag: 'Надёжность',
                    isNew: false,
                    title: 'Выделенный VPS и Ed25519',
                    desc: 'Собственная база данных, SSL, автоматические бэкапы и 72 часа полной автономности без сбоев.',
                    target: 'launch-timeline',
                  },
                ].map((item) => (
                  <article key={item.title} className="rs-glass-card overflow-hidden flex flex-col">
                    <div className="aspect-[16/10] overflow-hidden">
                      <img
                        src={item.img}
                        alt={item.title}
                        className="w-full h-full object-cover block transition-transform duration-500 hover:scale-105"
                      />
                    </div>
                    <div className="p-5 flex-1 flex flex-col">
                      <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider" style={{ color: 'var(--restavo-accent)' }}>
                        <span>{item.tag}</span>
                        {item.isNew && (
                          <span
                            className="px-2 py-0.5 rounded-full text-[10px] font-bold lowercase"
                            style={{ backgroundColor: 'rgba(63, 208, 143, 0.16)', color: '#6EE7B7' }}
                          >
                            новое
                          </span>
                        )}
                      </div>
                      <h3 className="text-xl font-extrabold mt-2.5 leading-snug" style={{ color: 'var(--restavo-heading)' }}>
                        {item.title}
                      </h3>
                      <p className="text-sm mt-2 leading-relaxed flex-1" style={{ color: 'var(--restavo-muted)' }}>
                        {item.desc}
                      </p>
                      <button
                        type="button"
                        onClick={() => scrollToSection(item.target)}
                        className="mt-5 inline-flex items-center gap-2 text-sm font-bold bg-transparent border-0 p-0 cursor-pointer"
                        style={{ color: 'var(--restavo-accent)' }}
                      >
                        <span>Подробнее</span>
                        <ArrowRightBoldDuotoneIcon size={16} />
                      </button>
                    </div>
                  </article>
                ))}
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
                {[
                  {
                    title: 'Вся клиентская база — ваша',
                    desc: 'Собственные данные, аналитика, сегментация и прямой возврат гостей без посредников.',
                  },
                  {
                    title: 'Продажи через Telegram и сайт',
                    desc: 'Единая витрина на вашем домене и Telegram-магазин с общей корзиной и историей заказов.',
                  },
                  {
                    title: 'Единая программа лояльности',
                    desc: 'Бонусы, кешбэк и персональные акции для всех — как в заведении, так и в доставке.',
                  },
                ].map((card) => (
                  <div key={card.title} className="rs-glass-card p-6 space-y-2">
                    <h3 className="text-lg font-extrabold" style={{ color: 'var(--restavo-heading)' }}>
                      {card.title}
                    </h3>
                    <p className="text-sm leading-relaxed m-0" style={{ color: 'var(--restavo-muted)' }}>
                      {card.desc}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          </section>
        );

      case 'retention':
        return (
          <section key="retention" id="retention" className="py-16 lg:py-24" style={{ backgroundColor: 'var(--restavo-page-bg)' }}>
            <div className="max-w-[1220px] mx-auto px-4 sm:px-6 space-y-14">
              <div className="rs-glass-static p-6 sm:p-8 lg:p-12 space-y-8">
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-end">
                  <div className="lg:col-span-7 space-y-3">
                    <div className="rs-eyebrow">
                      <Palette2BoldDuotoneIcon size={15} />
                      <span>Дизайн</span>
                    </div>
                    <h2 className="text-2xl sm:text-3xl lg:text-[42px] font-extrabold leading-[1.08] headline-balance" style={{ color: 'var(--restavo-heading)' }}>
                      Премиум-дизайн на уровне <span className="rs-gradient-text">топовых сетевых ресторанов</span>
                    </h2>
                  </div>
                  <div className="lg:col-span-5">
                    <p className="text-sm sm:text-base leading-relaxed m-0" style={{ color: 'var(--restavo-muted)' }}>
                      Вы получаете современное приложение, сайт и мини-приложение, оформленные в едином фирменном стиле. Всё выглядит профессионально, узнаваемо и одинаково — на любом устройстве.
                    </p>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                  {[
                    { num: '01', text: 'Используйте свои цвета, шрифты, логотипы и баннеры' },
                    { num: '02', text: 'Настройте внешний вид под брендбук или создайте уникальный стиль с нуля' },
                    { num: '03', text: 'Соберите единый дизайн один раз — и он применится ко всем каналам: сайт, Telegram, VK' },
                    { num: '04', text: 'Добавляйте промо-блоки, акции и визуальные элементы — без дизайнеров и разработчиков' },
                  ].map((pt) => (
                    <div
                      key={pt.num}
                      className="p-5 rounded-2xl border space-y-3"
                      style={{
                        borderColor: 'var(--restavo-border)',
                        backgroundColor: 'color-mix(in srgb, var(--restavo-page-bg) 70%, transparent)',
                      }}
                    >
                      <span className="font-mono-num text-sm font-extrabold rs-gradient-text">{pt.num}</span>
                      <p className="text-sm leading-relaxed m-0" style={{ color: 'var(--restavo-body)' }}>
                        {pt.text}
                      </p>
                    </div>
                  ))}
                </div>
              </div>

              <div className="space-y-8">
                <div className="text-center max-w-2xl mx-auto">
                  <div className="rs-eyebrow mb-3">
                    <span className="rs-eyebrow-dot" />
                    <span>Вовлечённость и рост заказов</span>
                  </div>
                  <h2 className="text-3xl sm:text-4xl font-extrabold leading-tight" style={{ color: 'var(--restavo-heading)' }}>
                    Возвращаем гостей <span className="rs-gradient-text">чаще</span>
                  </h2>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
                  {[
                    {
                      title: 'Программа лояльности',
                      sub: 'Бонусы и кешбэк за каждый заказ',
                      desc: 'Автоматическое начисление баллов, сгораемые бонусы и персональные уровни мотивируют гостей заказывать напрямую.',
                    },
                    {
                      title: 'Конструктор акций',
                      sub: 'Push и рассылки за 1 минуту',
                      desc: 'Запускайте подарки от суммы, промокоды на день рождения и рассылки в Telegram без сторонних сервисов.',
                    },
                    {
                      title: 'Аналитика продаж',
                      sub: 'Определяйте VIP-гостей и возвращайте неактивных',
                      desc: 'Видите средний чек, частоту заказов, популярные блюда и возвращаемость по каждому каналу продаж.',
                    },
                  ].map((item) => (
                    <div key={item.title} className="rs-glass-card p-6 sm:p-7 space-y-3">
                      <div className="text-xs font-bold uppercase tracking-wider" style={{ color: 'var(--restavo-accent)' }}>
                        {item.title}
                      </div>
                      <h3 className="text-xl font-extrabold leading-snug" style={{ color: 'var(--restavo-heading)' }}>
                        {item.sub}
                      </h3>
                      <p className="text-sm leading-relaxed m-0" style={{ color: 'var(--restavo-muted)' }}>
                        {item.desc}
                      </p>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </section>
        );

      case 'calculator':
        return (
          <AggregatorSavingsCalculator
            key="calculator"
            brandName={brandName}
            allowLandingPurchase={allowLandingPurchase}
            basePlanMonthlyPrice={activePlans[1]?.monthly_price || activePlans[0]?.monthly_price || 6900}
            miniMonthlyPrice={miniAddon?.price || 2900}
            onSelectPlan={() => scrollToSection(allowLandingPurchase ? 'pricing' : 'lead-form')}
          />
        );

      case 'launch_timeline':
        return (
          <section key="launch_timeline" id="launch-timeline" className="py-14 lg:py-20" style={{ backgroundColor: 'var(--restavo-section-bg)' }}>
            <div className="max-w-[1220px] mx-auto px-4 sm:px-6 space-y-6">
              <div className="rs-glass-static p-6 sm:p-8 lg:p-10">
                <div className="text-center max-w-2xl mx-auto mb-8">
                  <div className="rs-eyebrow mb-3">
                    <HeadphonesRoundBoldDuotoneIcon size={15} />
                    <span>Поддержка 24/7 · Мы рядом до и после запуска</span>
                  </div>
                  <h2 className="text-2xl sm:text-3xl font-extrabold leading-tight" style={{ color: 'var(--restavo-heading)' }}>
                    От меню до запуска — <span className="rs-gradient-text">всё настроим сами</span>
                  </h2>
                  <p className="text-sm mt-2.5" style={{ color: 'var(--restavo-muted)' }}>
                    Перенесём каталог, подключим оплату и доставку, проверим всё и поможем с публикацией.
                  </p>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-4 sm:gap-5">
                  {[
                    {
                      step: '01',
                      icon: <Document2BoldDuotoneIcon size={24} color="var(--restavo-accent)" />,
                      title: 'Загрузим каталог',
                      desc: 'Товары, фото, описания, модификаторы и категории.',
                    },
                    {
                      step: '02',
                      icon: <WalletMoneyBoldDuotoneIcon size={24} color="var(--restavo-accent)" />,
                      title: 'Настроим оплату и доставку',
                      desc: 'Эквайринг, СБП, самовывоз, зоны и условия доставки.',
                    },
                    {
                      step: '03',
                      icon: <Rocket2BoldDuotoneIcon size={24} color="var(--restavo-accent)" />,
                      title: 'Проверим и опубликуем',
                      desc: 'Протестируем настройки и поможем с публикацией сайта и приложения.',
                    },
                  ].map((st) => (
                    <div
                      key={st.step}
                      className="rounded-2xl border p-5 flex items-start gap-4"
                      style={{
                        borderColor: 'var(--restavo-border)',
                        backgroundColor: 'color-mix(in srgb, var(--restavo-page-bg) 72%, transparent)',
                      }}
                    >
                      <div
                        className="w-12 h-12 rounded-2xl border flex items-center justify-center shrink-0"
                        style={{
                          borderColor: 'color-mix(in srgb, var(--restavo-primary) 35%, var(--restavo-border))',
                          backgroundColor: 'color-mix(in srgb, var(--restavo-primary) 12%, transparent)',
                        }}
                      >
                        {st.icon}
                      </div>
                      <div>
                        <div className="font-mono-num text-xs font-extrabold mb-1" style={{ color: 'var(--restavo-accent)' }}>
                          {st.step}
                        </div>
                        <h3 className="text-base font-extrabold" style={{ color: 'var(--restavo-heading)' }}>
                          {st.title}
                        </h3>
                        <p className="text-xs sm:text-sm mt-1 leading-relaxed" style={{ color: 'var(--restavo-muted)' }}>
                          {st.desc}
                        </p>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                {[
                  { n: '01', text: 'Регулярные обновления приложения и улучшения функционала' },
                  { n: '02', text: 'Сопровождение запуска под ключ с трекером этапов' },
                  { n: '03', text: 'Поддержка через мессенджеры, Telegram и тикеты' },
                  { n: '04', text: 'Гарантированная работа сервиса и мониторинг 24/7' },
                  { n: '05', text: 'Пошаговые инструкции и документация для самостоятельной работы' },
                  { n: '06', text: 'Выделенный сервер и полная сохранность вашей базы гостей' },
                ].map((item) => (
                  <div
                    key={item.n}
                    className="rounded-2xl border p-4 sm:p-5 flex items-start gap-3.5"
                    style={{ borderColor: 'var(--restavo-border)', backgroundColor: 'var(--restavo-card-bg)' }}
                  >
                    <span className="font-mono-num text-sm font-extrabold rs-gradient-text shrink-0">{item.n}</span>
                    <span className="text-sm leading-relaxed" style={{ color: 'var(--restavo-body)' }}>{item.text}</span>
                  </div>
                ))}
              </div>
            </div>
          </section>
        );

      case 'pricing':
        if (!isVisible('pricing')) return null;
        return (
          <section
            key="pricing"
            id="pricing"
            className="py-16 lg:py-24 relative overflow-hidden rs-grid-backdrop"
            style={{
              background:
                'radial-gradient(circle at 50% 8%, color-mix(in srgb, var(--restavo-primary) 22%, transparent), transparent 36%), var(--restavo-page-bg)',
            }}
          >
            <div className="max-w-[1220px] mx-auto px-4 sm:px-6 relative z-10 space-y-12">
              <div className="text-center max-w-3xl mx-auto">
                <div className="rs-eyebrow mb-4">
                  <span className="rs-eyebrow-dot" />
                  <span>Тарифы и запуск под ключ</span>
                </div>
                <h2
                  className="text-3xl sm:text-4xl lg:text-[48px] font-extrabold leading-[1.06] tracking-tight headline-balance"
                  style={{ color: 'var(--restavo-heading)' }}
                >
                  Запустите собственную систему <span className="rs-gradient-text">роста заказов</span> уже через несколько дней
                </h2>
                <p className="text-sm sm:text-base mt-4 max-w-2xl mx-auto" style={{ color: 'var(--restavo-muted)' }}>
                  {brandName} — это готовая платформа под ключ для роста прибыли, возврата клиентов и управления доставкой ресторана.
                </p>

                {/* Redesigned Modern Subscription Period Selector (CSS selector 3) */}
                {(() => {
                  const refPlan =
                    activePlans.find((p) => (p.limits as any)?.featured) ||
                    activePlans.find((p) => p.code === 'business') ||
                    activePlans[0];
                  const monthsNum = Number(periodMonths);
                  const refSavings = refPlan
                    ? Math.round(refPlan.monthly_price * monthsNum * (1 - periodDiscountFactor))
                    : 0;

                  const periodOptions: Array<{
                    value: '1' | '3' | '6' | '12';
                    title: string;
                    sub: string;
                    discountPct: number;
                    best?: boolean;
                  }> = [
                    { value: '1', title: '1 месяц', sub: 'Базовая ставка', discountPct: 0 },
                    { value: '3', title: '3 месяца', sub: 'Скидка −5%', discountPct: 5 },
                    { value: '6', title: '6 месяцев', sub: 'Скидка −10%', discountPct: 10 },
                    { value: '12', title: '12 месяцев', sub: '−15% выгода', discountPct: 15, best: true },
                  ];

                  return (
                    <div className="mt-8 max-w-[700px] mx-auto space-y-3">
                      <div
                        role="radiogroup"
                        aria-label="Выбор периода подписки"
                        className="grid grid-cols-2 sm:grid-cols-4 gap-2 p-2 rounded-2xl border"
                        style={{
                          borderColor: 'var(--restavo-border)',
                          backgroundColor: 'var(--restavo-card-bg)',
                        }}
                      >
                        {periodOptions.map((opt) => {
                          const active = periodMonths === opt.value;
                          return (
                            <button
                              key={opt.value}
                              type="button"
                              role="radio"
                              aria-checked={active}
                              onClick={() => setPeriodMonths(opt.value)}
                              className="relative min-h-[60px] px-2.5 sm:px-3 py-2.5 rounded-xl cursor-pointer transition-all text-center flex flex-col justify-center gap-0.5 min-w-0"
                              style={{
                                backgroundColor: active
                                  ? 'var(--restavo-primary)'
                                  : 'transparent',
                                border: active
                                  ? '1px solid var(--restavo-primary)'
                                  : opt.best
                                  ? '1px dashed color-mix(in srgb, var(--restavo-primary) 45%, var(--restavo-border))'
                                  : '1px solid transparent',
                                color: active ? '#FFFFFF' : 'var(--restavo-heading)',
                              }}
                            >
                              <span className="text-xs sm:text-sm font-extrabold leading-tight">
                                {opt.title}
                              </span>
                              <span
                                className="text-[11px] font-semibold leading-tight"
                                style={{
                                  color: active
                                    ? 'rgba(255,255,255,0.88)'
                                    : opt.discountPct > 0
                                    ? 'var(--restavo-primary)'
                                    : 'var(--restavo-muted)',
                                }}
                              >
                                {opt.sub}
                              </span>
                            </button>
                          );
                        })}
                      </div>

                      <div className="text-xs sm:text-sm font-medium" style={{ color: 'var(--restavo-muted)' }}>
                        {monthsNum === 1 ? (
                          <span>Помесячная оплата — удобно для быстрого старта и тестирования.</span>
                        ) : (
                          <span>
                            При оплате за <strong style={{ color: 'var(--restavo-heading)' }}>{monthsNum} мес.</strong>{' '}
                            цены ниже указаны с учётом скидки{' '}
                            <strong style={{ color: 'var(--restavo-primary)' }}>
                              {Math.round((1 - periodDiscountFactor) * 100)}%
                            </strong>
                            {refSavings > 0 && refPlan ? (
                              <>
                                {' '}· экономия{' '}
                                <strong className="font-mono-num" style={{ color: '#22C55E' }}>
                                  {formatRub(refSavings)}
                                </strong>{' '}
                                на тарифе «{refPlan.name}»
                              </>
                            ) : null}
                          </span>
                        )}
                      </div>
                    </div>
                  );
                })()}

                {!allowLandingPurchase && (
                  <div
                    className="mt-5 max-w-2xl mx-auto rounded-2xl border px-4 py-3 text-xs sm:text-sm flex items-center justify-center gap-2.5 text-left sm:text-center"
                    style={{
                      borderColor: 'color-mix(in srgb, var(--restavo-primary) 42%, var(--restavo-border))',
                      backgroundColor: 'color-mix(in srgb, var(--restavo-primary) 10%, var(--restavo-card-bg))',
                      color: 'var(--restavo-heading)',
                    }}
                  >
                    <ShieldCheckBoldDuotoneIcon size={20} color="var(--restavo-accent)" className="shrink-0" />
                    <span>
                      Подключение проходит через персональную консультацию: мы согласуем условия, создадим ваш аккаунт и подготовим подписку к оплате в личном кабинете.
                    </span>
                  </div>
                )}
              </div>

              <div className={pricingGridClass}>
                {activePlans.map((plan, idx) => {
                  const discountedMonthly = Math.round(plan.monthly_price * periodDiscountFactor);
                  const dailyCost = Math.max(1, Math.round(discountedMonthly / 30));
                  const isFeatured =
                    typeof (plan.limits as any)?.featured === 'boolean'
                      ? Boolean((plan.limits as any).featured)
                      : plan.code === 'business' || (activePlans.length === 3 && idx === 1);
                  const customNote = (plan.limits as any)?.note;

                  return (
                    <article
                      key={plan.code}
                      className={`rs-glass-card p-7 sm:p-8 flex flex-col justify-between relative ${
                        isFeatured ? 'rs-price-pro' : ''
                      }`}
                    >
                      {isFeatured && (
                        <div
                          className="absolute -top-3.5 left-1/2 -translate-x-1/2 px-4 py-1 rounded-full text-xs font-extrabold whitespace-nowrap shadow-lg"
                          style={{
                            background: 'linear-gradient(135deg, var(--restavo-primary), var(--restavo-accent))',
                            color: '#FFFFFF',
                          }}
                        >
                          Самый популярный
                        </div>
                      )}

                      <div>
                        <div className="mb-5">
                          <h3 className="text-2xl font-extrabold tracking-tight" style={{ color: 'var(--restavo-heading)' }}>
                            {plan.name}
                          </h3>
                          <p className="text-sm mt-1" style={{ color: 'var(--restavo-muted)' }}>
                            {plan.target_audience || plan.description}
                          </p>
                        </div>

                        <div className="mb-1 flex items-baseline flex-wrap gap-x-2 gap-y-0.5">
                          <strong className="text-4xl font-extrabold font-mono-num" style={{ color: 'var(--restavo-heading)' }}>
                            {formatRub(discountedMonthly)}
                          </strong>
                          <span className="text-sm" style={{ color: 'var(--restavo-muted)' }}>
                            / мес.
                          </span>
                          {periodDiscountFactor < 1 && (
                            <span
                              className="text-sm font-mono-num line-through opacity-55"
                              style={{ color: 'var(--restavo-muted)' }}
                            >
                              {formatRub(plan.monthly_price)}
                            </span>
                          )}
                        </div>
                        <div className="text-xs font-mono-num mb-6" style={{ color: 'var(--restavo-accent)' }}>
                          от {formatRub(dailyCost)} в день{plan.setup_fee > 0 ? ` · запуск ${formatRub(plan.setup_fee)}` : ''}
                        </div>

                        <ul className="space-y-3 list-none p-0 m-0 mb-6">
                          {plan.features.map((feat) => (
                            <li
                              key={feat}
                              className="flex items-start gap-2.5 text-sm leading-snug"
                              style={{ color: 'var(--restavo-body)' }}
                            >
                              <ShieldCheckBoldDuotoneIcon
                                size={18}
                                color="var(--restavo-accent)"
                                className="shrink-0 mt-0.5"
                              />
                              <span>{feat}</span>
                            </li>
                          ))}
                        </ul>
                      </div>

                      <div className="space-y-4">
                        <div
                          className="p-3.5 rounded-2xl border text-xs leading-relaxed"
                          style={{
                            borderColor: 'var(--restavo-border)',
                            backgroundColor: 'color-mix(in srgb, var(--restavo-page-bg) 65%, transparent)',
                            color: 'var(--restavo-muted)',
                          }}
                        >
                          {customNote ||
                            (isFeatured
                              ? '+25% средний чек · +40% повторные заказы · Рост клиентской базы и полная автоматизация.'
                              : plan.description ||
                                'Отлично для запуска собственной доставки без комиссий агрегаторам.')}
                        </div>

                        <button
                          type="button"
                          onClick={() => openCheckoutForPlan(plan.code)}
                          className={`w-full py-3.5 px-5 text-sm cursor-pointer ${
                            isFeatured ? 'rs-btn-glow' : 'rs-btn-ghost'
                          }`}
                        >
                          {allowLandingPurchase ? `Запустить «${plan.name}»` : `Обсудить «${plan.name}»`}
                        </button>
                      </div>
                    </article>
                  );
                })}
              </div>

              <div
                className="rounded-2xl border px-5 py-4 text-center text-xs sm:text-sm font-medium flex flex-wrap items-center justify-center gap-2"
                style={{
                  borderColor: 'color-mix(in srgb, var(--restavo-primary) 35%, var(--restavo-border))',
                  backgroundColor: 'var(--restavo-card-bg)',
                  color: 'var(--restavo-body)',
                }}
              >
                <ShieldCheckBoldDuotoneIcon size={18} color="var(--restavo-accent)" />
                <span>Сервер, домен, техническое обслуживание и поддержка 24/7 уже включены во все тарифы {brandName}</span>
              </div>

              <div className="rs-glass-static p-5 sm:p-8 lg:p-10 space-y-6">
                <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                  <div className="max-w-2xl">
                    <h3 className="text-2xl sm:text-3xl font-extrabold" style={{ color: 'var(--restavo-heading)' }}>
                      Как запустить <span className="rs-gradient-text">{brandName}</span>
                    </h3>
                    <p className="text-sm mt-2 m-0 leading-relaxed" style={{ color: 'var(--restavo-muted)' }}>
                      Тариф и абонентская плата в обоих вариантах одинаковые. Разница в том, кто готовит меню, контент и витрину к запуску: мы под ключ или вы сами с базовой настройкой.
                    </p>
                  </div>
                  <div
                    role="tablist"
                    aria-label="Формат запуска"
                    className="grid grid-cols-2 p-1 rounded-xl border w-full md:w-auto shrink-0"
                    style={{
                      borderColor: 'var(--restavo-border)',
                      backgroundColor: 'var(--restavo-page-bg)',
                    }}
                  >
                    {[
                      { label: 'Под ключ (3–7 дн.)', value: 'turnkey' as const },
                      { label: 'Базовый запуск', value: 'basic' as const },
                    ].map((opt) => {
                      const active = launchMode === opt.value;
                      return (
                        <button
                          key={opt.value}
                          type="button"
                          role="tab"
                          aria-selected={active}
                          onClick={() => setLaunchMode(opt.value)}
                          className="min-h-[40px] px-3 sm:px-4 py-2 rounded-lg text-xs sm:text-sm font-semibold border-0 cursor-pointer transition-all text-center leading-tight"
                          style={{
                            backgroundColor: active ? 'var(--restavo-primary)' : 'transparent',
                            color: active ? '#FFFFFF' : 'var(--restavo-muted)',
                          }}
                        >
                          {opt.label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {launchMode === 'turnkey' ? (
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                    {[
                      { num: '01', title: 'Меню', desc: 'Перенос и оформление меню, категорий, фото, описаний, состава и допов.' },
                      { num: '02', title: 'Оплата и учёт', desc: 'Подключение ЮKassa / Т-Банк / СБП, зон доставки и синхронизация с кассой.' },
                      { num: '03', title: 'Брендинг', desc: 'Настройка фирменных цветов, логотипа, баннеров и акций под ваш брендбук.' },
                      { num: '04', title: 'Публикация', desc: 'Выделенный VPS, SSL-сертификат, тестирование заказов и запуск на вашем домене.' },
                    ].map((s) => (
                      <div
                        key={s.num}
                        className="p-4 rounded-2xl border space-y-2"
                        style={{ borderColor: 'var(--restavo-border)', backgroundColor: 'var(--restavo-page-bg)' }}
                      >
                        <span className="font-mono-num text-xs font-extrabold rs-gradient-text">{s.num}</span>
                        <div className="text-base font-extrabold" style={{ color: 'var(--restavo-heading)' }}>{s.title}</div>
                        <div className="text-xs leading-relaxed" style={{ color: 'var(--restavo-muted)' }}>{s.desc}</div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div
                    className="p-4 sm:p-5 rounded-2xl border flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                    style={{ borderColor: 'var(--restavo-border)', backgroundColor: 'var(--restavo-page-bg)' }}
                  >
                    <div className="space-y-1 min-w-0">
                      <div className="text-base font-extrabold" style={{ color: 'var(--restavo-heading)' }}>
                        Базовый запуск — самостоятельное наполнение по инструкциям
                      </div>
                      <div className="text-sm" style={{ color: 'var(--restavo-muted)' }}>
                        Мы разворачиваем выделенный сервер, подключаем домен, SSL и выдаём доступ в панель администратора ресторана и базу знаний.
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => openCheckoutForPlan(activePlans[0]?.code || 'start')}
                      className="rs-btn-glow w-full sm:w-auto px-5 py-3 text-xs sm:text-sm shrink-0 cursor-pointer text-center leading-snug"
                    >
                      {allowLandingPurchase ? 'Выбрать базовый запуск' : 'Оставить заявку на запуск'}
                    </button>
                  </div>
                )}
              </div>
            </div>
          </section>
        );

      case 'lead_form':
        return (
          <section key="lead_form" id="lead-form" className="py-14 lg:py-20" style={{ backgroundColor: 'var(--restavo-section-bg)' }}>
            <div className="max-w-[1220px] mx-auto px-4 sm:px-6">
              <div className="rs-glass-static p-4 sm:p-10 lg:p-12 grid grid-cols-1 lg:grid-cols-12 gap-6 sm:gap-8 items-center">
                <div className="lg:col-span-6 space-y-4 min-w-0">
                  <div className="rs-eyebrow">
                    <SendSquareBoldDuotoneIcon size={15} className="shrink-0" />
                    <span>Бесплатная демонстрация</span>
                  </div>
                  <h2
                    className="text-2xl sm:text-3xl lg:text-4xl font-extrabold leading-[1.1] headline-balance"
                    style={{ color: 'var(--restavo-heading)' }}
                  >
                    Увеличьте продажи с помощью <span className="rs-gradient-text">собственного приложения и сайта</span> уже сегодня
                  </h2>
                  <p className="text-sm sm:text-base leading-relaxed" style={{ color: 'var(--restavo-muted)' }}>
                    Оставьте заявку, и наш менеджер свяжется с вами в ближайшее время, ответит на все вопросы и покажет демо на примере вашего заведения.
                  </p>
                  <div className="grid grid-cols-2 gap-2.5 sm:gap-3 pt-2">
                    <div className="p-3 sm:p-3.5 rounded-2xl border min-w-0" style={{ borderColor: 'var(--restavo-border)', backgroundColor: 'var(--restavo-page-bg)' }}>
                      <div className="text-[11px] sm:text-xs leading-tight" style={{ color: 'var(--restavo-muted)' }}>Средний срок запуска</div>
                      <div className="text-sm sm:text-base font-extrabold font-mono-num mt-1" style={{ color: 'var(--restavo-heading)' }}>3–7 дней</div>
                    </div>
                    <div className="p-3 sm:p-3.5 rounded-2xl border min-w-0" style={{ borderColor: 'var(--restavo-border)', backgroundColor: 'var(--restavo-page-bg)' }}>
                      <div className="text-[11px] sm:text-xs leading-tight" style={{ color: 'var(--restavo-muted)' }}>Комиссия с заказов</div>
                      <div className="text-sm sm:text-base font-extrabold font-mono-num mt-1" style={{ color: '#22C55E' }}>0 ₽ навсегда</div>
                    </div>
                  </div>
                </div>

                <form
                  onSubmit={handleSubmitLead}
                  className="lg:col-span-6 p-4 sm:p-6 rounded-2xl sm:rounded-3xl border space-y-3.5 min-w-0"
                  style={{ borderColor: 'var(--restavo-border)', backgroundColor: 'var(--restavo-page-bg)' }}
                >
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <TextInput
                      label="Ваше имя"
                      placeholder="Алексей"
                      required
                      value={leadName}
                      onChange={(e) => setLeadName(e.currentTarget.value)}
                    />
                    <TextInput
                      label="Телефон"
                      placeholder="+7 (999) 000-00-00"
                      required
                      value={leadPhone}
                      onChange={(e) => setLeadPhone(e.currentTarget.value)}
                    />
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <TextInput
                      label="Telegram (@username)"
                      placeholder="@restaurant_owner"
                      value={leadTelegram}
                      onChange={(e) => setLeadTelegram(e.currentTarget.value)}
                    />
                    <Select
                      label="Формат заведения"
                      value={leadVenue}
                      onChange={(v) => v && setLeadVenue(v)}
                      data={['Ресторан / Доставка', 'Суши-бар', 'Пиццерия', 'Бургерная', 'Кофейня / Пекарня', 'Сеть заведений']}
                    />
                  </div>
                  <Textarea
                    label="Комментарий (необязательно)"
                    placeholder="Расскажите о вашем заведении или укажите ссылку на меню..."
                    minRows={2}
                    value={leadComment}
                    onChange={(e) => setLeadComment(e.currentTarget.value)}
                  />
                  <Button type="submit" fullWidth size="md" loading={leadBusy}>
                    Получить демо и расчёт запуска
                  </Button>
                </form>
              </div>
            </div>
          </section>
        );

      case 'faq':
        if (!isVisible('faq')) return null;
        return (
          <section key="faq" id="faq" className="py-16 lg:py-24" style={{ backgroundColor: 'var(--restavo-page-bg)' }}>
            <div className="max-w-[960px] mx-auto px-4 sm:px-6">
              <div className="text-center max-w-2xl mx-auto mb-10">
                <div className="rs-eyebrow mb-4">
                  <span className="rs-eyebrow-dot" />
                  <span>Вопрос-ответ</span>
                </div>
                <h2 className="text-3xl sm:text-4xl font-extrabold leading-tight" style={{ color: 'var(--restavo-heading)' }}>
                  Ответы на <span className="rs-gradient-text">частые вопросы</span>
                </h2>
                <p className="text-sm sm:text-base mt-3" style={{ color: 'var(--restavo-muted)' }}>
                  Если не нашли ответа на свой вопрос, просто спросите у нас в Telegram или через форму выше.
                </p>
              </div>

              <Accordion
                variant="separated"
                radius="lg"
                styles={{
                  item: {
                    backgroundColor: 'var(--restavo-card-bg)',
                    border: '1px solid var(--restavo-border)',
                    borderRadius: '18px',
                  },
                  control: {
                    color: 'var(--restavo-heading)',
                    fontWeight: 700,
                  },
                  panel: {
                    color: 'var(--restavo-muted)',
                    fontSize: '14px',
                    lineHeight: 1.6,
                  },
                }}
              >
                {renderedFaq.map((item: { q: string; a: string }, idx: number) => (
                  <Accordion.Item key={idx} value={`faq-${idx}`}>
                    <Accordion.Control>{item.q}</Accordion.Control>
                    <Accordion.Panel>{item.a}</Accordion.Panel>
                  </Accordion.Item>
                ))}
              </Accordion>
            </div>
          </section>
        );

      default:
        return null;
    }
  }

  return (
    <div
      className="min-h-screen flex flex-col"
      style={{ backgroundColor: 'var(--restavo-page-bg)', color: 'var(--restavo-body)' }}
    >
      {/* =====================================================================
          HEADER (Floating dark translucent bar + Clean Mobile Drawer)
         ===================================================================== */}
      <header
        className="sticky top-0 z-40 h-16 sm:h-[72px] border-b backdrop-blur-xl"
        style={{
          backgroundColor: 'color-mix(in srgb, var(--restavo-header-bg) 82%, transparent)',
          borderColor: 'var(--restavo-border)',
        }}
      >
        <div className="max-w-[1260px] mx-auto h-full px-4 sm:px-6 flex items-center justify-between gap-4">
          <a
            href="#top"
            className="no-underline shrink-0"
            onClick={(e) => {
              e.preventDefault();
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
          >
            <BrandMark name={brandName} />
          </a>

          {/* Desktop Center Navigation */}
          <nav className="hidden lg:flex items-center gap-6" aria-label="Основная навигация">
            {navLinks.map((link) => (
              <a
                key={link.id}
                href={`#${link.id}`}
                className="text-sm font-medium no-underline transition-colors whitespace-nowrap shrink-0 hover:opacity-100 opacity-80"
                style={{ color: 'var(--restavo-heading)' }}
              >
                {link.label}
              </a>
            ))}
            <button
              type="button"
              onClick={onGoBlog}
              className="text-sm font-semibold bg-transparent border-0 p-0 cursor-pointer transition-colors whitespace-nowrap shrink-0 hover:opacity-100 opacity-90"
              style={{ color: 'var(--restavo-primary)' }}
            >
              Блог
            </button>
          </nav>

          {/* Desktop Right Controls */}
          <div className="flex items-center gap-2 shrink-0">
            {canToggleTheme && (
              <button
                type="button"
                onClick={onToggleColorMode}
                className="w-9 h-9 rounded-xl border flex items-center justify-center cursor-pointer transition-colors"
                style={{
                  borderColor: 'var(--restavo-border)',
                  backgroundColor: 'var(--restavo-card-bg)',
                  color: 'var(--restavo-heading)',
                }}
                aria-label="Переключить тему"
                title={colorMode === 'dark' ? 'Светлая тема' : 'Тёмная тема'}
              >
                {colorMode === 'dark' ? <Sun2BoldDuotoneIcon size={18} /> : <MoonBoldDuotoneIcon size={18} />}
              </button>
            )}

            <div className="hidden md:flex items-center gap-2">
              {user ? (
                <>
                  <Button
                    variant="default"
                    size="xs"
                    leftSection={<Shop2BoldDuotoneIcon size={15} />}
                    onClick={onGoPortal}
                    className="whitespace-nowrap"
                  >
                    Кабинет
                  </Button>
                  {isAdminUser && (
                    <Button
                      variant="light"
                      size="xs"
                      leftSection={<ShieldUserBoldDuotoneIcon size={15} />}
                      onClick={onGoAdmin}
                      className="whitespace-nowrap"
                    >
                      Админка
                    </Button>
                  )}
                </>
              ) : (
                <>
                  <button
                    type="button"
                    onClick={() => onOpenAuth('login')}
                    className="rs-btn-ghost px-3.5 py-2 text-xs inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                  >
                    <Login2BoldDuotoneIcon size={15} />
                    <span>Кабинет</span>
                  </button>
                  {!hideAdminOnLanding && (
                    <button
                      type="button"
                      onClick={() => onOpenAuth('admin')}
                      className="rs-btn-ghost px-3.5 py-2 text-xs inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                    >
                      <ShieldUserBoldDuotoneIcon size={15} />
                      <span>Админка</span>
                    </button>
                  )}
                </>
              )}

              <button
                type="button"
                onClick={() => scrollToSection('pricing')}
                className="rs-btn-glow px-4 py-2 text-xs cursor-pointer whitespace-nowrap"
              >
                Получить демо
              </button>
            </div>

            {/* Mobile Burger Button */}
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="lg:hidden w-10 h-10 rounded-xl border flex items-center justify-center cursor-pointer"
              style={{
                borderColor: 'var(--restavo-border)',
                backgroundColor: 'var(--restavo-card-bg)',
                color: 'var(--restavo-heading)',
              }}
              aria-label="Открыть меню"
            >
              <MenuBurgerIcon size={20} />
            </button>
          </div>
        </div>
      </header>

      {/* Mobile Slide-Out Navigation Drawer */}
      <Drawer
        opened={mobileMenuOpen}
        onClose={() => setMobileMenuOpen(false)}
        position="right"
        size="84%"
        title={<BrandMark name={brandName} />}
      >
        <div className="flex flex-col justify-between gap-6 pb-4">
          <nav className="space-y-1">
            {navLinks.map((link) => (
              <button
                key={`mob-${link.id}`}
                type="button"
                onClick={() => scrollToSection(link.id)}
                className="w-full text-left px-3.5 py-3 rounded-xl text-base font-semibold bg-transparent border-0 cursor-pointer hover:opacity-80"
                style={{ color: 'var(--restavo-heading)' }}
              >
                {link.label}
              </button>
            ))}
            <button
              type="button"
              onClick={() => {
                setMobileMenuOpen(false);
                onGoBlog();
              }}
              className="w-full text-left px-3.5 py-3 rounded-xl text-base font-semibold bg-transparent border-0 cursor-pointer hover:opacity-80"
              style={{ color: 'var(--restavo-primary)' }}
            >
              Блог и база знаний
            </button>
          </nav>

          <Divider color="var(--restavo-border)" />

          <div className="space-y-2.5">
            <button
              type="button"
              onClick={() => scrollToSection('pricing')}
              className="rs-btn-glow w-full py-3.5 text-sm cursor-pointer"
            >
              Получить демо и тарифы
            </button>
            {user ? (
              <>
                <Button fullWidth variant="default" size="md" leftSection={<Shop2BoldDuotoneIcon size={18} />} onClick={() => { setMobileMenuOpen(false); onGoPortal(); }}>
                  Личный кабинет
                </Button>
                {isAdminUser && (
                  <Button fullWidth variant="light" size="md" leftSection={<ShieldUserBoldDuotoneIcon size={18} />} onClick={() => { setMobileMenuOpen(false); onGoAdmin(); }}>
                    Админ-панель
                  </Button>
                )}
              </>
            ) : (
              <div className={`grid ${hideAdminOnLanding ? 'grid-cols-1' : 'grid-cols-2'} gap-2.5`}>
                <Button variant="default" size="sm" leftSection={<Login2BoldDuotoneIcon size={16} />} onClick={() => { setMobileMenuOpen(false); onOpenAuth('login'); }}>
                  Кабинет
                </Button>
                {!hideAdminOnLanding && (
                  <Button variant="light" size="sm" leftSection={<ShieldUserBoldDuotoneIcon size={16} />} onClick={() => { setMobileMenuOpen(false); onOpenAuth('admin'); }}>
                    Админка
                  </Button>
                )}
              </div>
            )}
          </div>
        </div>
      </Drawer>

      {/* =====================================================================
          DYNAMIC ORDERED LANDING BLOCKS (Configurable in Admin -> Design -> Blocks)
         ===================================================================== */}
      {orderedBlocks.filter((b) => b.is_visible).map((b) => renderLandingBlock(b.key))}

      {/* =====================================================================
          MODERN ADAPTIVE FOOTER (Light + Dark Theme Harmony + Top CTA Block)
         ===================================================================== */}
      <footer
        className="border-t pt-12 sm:pt-16 pb-8 sm:pb-10"
        style={{
          backgroundColor: 'var(--restavo-section-bg)',
          borderColor: 'var(--restavo-border)',
          color: 'var(--restavo-body)',
        }}
      >
        <div className="max-w-[1220px] mx-auto px-4 sm:px-6 space-y-10 sm:space-y-12">
          {/* Top Conversion CTA Banner inside Footer */}
          <div
            className="rounded-3xl border p-5 sm:p-8 lg:p-9 flex flex-col lg:flex-row lg:items-center justify-between gap-6"
            style={{
              borderColor: 'color-mix(in srgb, var(--restavo-primary) 34%, var(--restavo-border))',
              background:
                'radial-gradient(ellipse 60% 90% at 100% 0%, color-mix(in srgb, var(--restavo-primary) 14%, transparent), transparent 65%), var(--restavo-card-bg)',
            }}
          >
            <div className="space-y-2 max-w-2xl min-w-0">
              <div className="text-xs font-bold uppercase tracking-wider" style={{ color: 'var(--restavo-primary)' }}>
                Запуск под ключ за 3–7 дней
              </div>
              <h3
                className="text-xl sm:text-2xl lg:text-[28px] font-extrabold leading-tight tracking-tight m-0 headline-balance"
                style={{ color: 'var(--restavo-heading)' }}
              >
                Готовы перевести заказы на собственный сайт и Telegram Mini App?
              </h3>
              <p className="text-xs sm:text-sm leading-relaxed m-0" style={{ color: 'var(--restavo-muted)' }}>
                Покажем живое демо на примере вашего меню и рассчитаем экономию на комиссиях агрегаторов.
              </p>
            </div>

            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 shrink-0">
              <button
                type="button"
                onClick={() => scrollToSection(allowLandingPurchase ? 'pricing' : 'lead-form')}
                className="rs-btn-glow px-5 py-3.5 text-xs sm:text-sm inline-flex items-center justify-center gap-2 cursor-pointer text-center leading-snug"
              >
                <span>{allowLandingPurchase ? 'Выбрать тариф' : 'Запросить демо'}</span>
                <ArrowRightBoldDuotoneIcon size={17} className="shrink-0" />
              </button>
              <a
                href={`https://t.me/${(bootstrap.settings.support_telegram || '@restavo_support').replace(/^@/, '')}`}
                target="_blank"
                rel="noopener noreferrer"
                className="rs-btn-ghost px-5 py-3.5 text-xs sm:text-sm inline-flex items-center justify-center gap-2 no-underline text-center leading-snug"
              >
                <SendSquareBoldDuotoneIcon size={16} className="shrink-0" color="var(--restavo-primary)" />
                <span>Написать в Telegram</span>
              </a>
            </div>
          </div>

          {/* Structured 4-Section Navigation Grid */}
          <div
            className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-8 lg:gap-10 pb-10 border-b"
            style={{ borderColor: 'var(--restavo-border)' }}
          >
            {/* Brand & Payments */}
            <div className="sm:col-span-2 lg:col-span-4 space-y-4 min-w-0">
              <BrandMark name={brandName} />
              <p className="text-xs sm:text-sm leading-relaxed m-0" style={{ color: 'var(--restavo-muted)' }}>
                {bootstrap.settings.brand_tagline ||
                  'Готовая платформа для ресторанов, кафе и доставки еды: свой сайт, Telegram Mini App, бонусная программа, CRM и выделенный сервер по подписке.'}
              </p>
              <div className="pt-1 space-y-1.5">
                <div className="text-[11px] font-bold uppercase tracking-wider" style={{ color: 'var(--restavo-muted)' }}>
                  Приём оплаты
                </div>
                <div className="text-xs font-medium leading-relaxed" style={{ color: 'var(--restavo-body)' }}>
                  {paymentProviderOptions.map((o) => translateProviderName(o.value)).join(' · ')}
                </div>
              </div>
            </div>

            {/* Platform Sections */}
            <div className="lg:col-span-2 space-y-3 min-w-0">
              <div className="text-xs font-bold uppercase tracking-wider" style={{ color: 'var(--restavo-heading)' }}>
                Платформа
              </div>
              <nav className="flex flex-col gap-2.5" aria-label="Разделы лендинга">
                {navLinks.map((l) => (
                  <a
                    key={`foot-${l.id}`}
                    href={`#${l.id}`}
                    className="text-xs sm:text-sm no-underline transition-opacity hover:opacity-100 opacity-80"
                    style={{ color: 'var(--restavo-body)' }}
                  >
                    {l.label}
                  </a>
                ))}
              </nav>
            </div>

            {/* Portals & Knowledge Base */}
            <div className="lg:col-span-3 space-y-3 min-w-0">
              <div className="text-xs font-bold uppercase tracking-wider" style={{ color: 'var(--restavo-heading)' }}>
                Доступ и ресурсы
              </div>
              <div className="flex flex-col items-start gap-2.5">
                <button
                  type="button"
                  onClick={() => (user ? onGoPortal() : onOpenAuth('login'))}
                  className="text-left text-xs sm:text-sm bg-transparent border-0 p-0 cursor-pointer transition-opacity hover:opacity-100 opacity-85"
                  style={{ color: 'var(--restavo-body)' }}
                >
                  Личный кабинет клиента
                </button>
                <button
                  type="button"
                  onClick={onGoBlog}
                  className="text-left text-xs sm:text-sm bg-transparent border-0 p-0 cursor-pointer transition-opacity hover:opacity-100 opacity-90"
                  style={{ color: 'var(--restavo-primary)', fontWeight: 600 }}
                >
                  Блог и база знаний
                </button>
                <span className="text-[11px] font-mono-num -mt-1.5" style={{ color: 'var(--restavo-muted)' }}>
                  {domainConfig.blog_domain}
                </span>
                {(!hideAdminOnLanding || isAdminUser) && (
                  <button
                    type="button"
                    onClick={() => (isAdminUser ? onGoAdmin() : onOpenAuth('admin'))}
                    className="text-left text-xs sm:text-sm bg-transparent border-0 p-0 cursor-pointer transition-opacity hover:opacity-100 opacity-80"
                    style={{ color: 'var(--restavo-body)' }}
                  >
                    Центральная админ-панель
                  </button>
                )}
                <a
                  href="#launch-timeline"
                  className="text-xs sm:text-sm no-underline transition-opacity hover:opacity-100 opacity-80"
                  style={{ color: 'var(--restavo-body)' }}
                >
                  Этапы запуска под ключ
                </a>
              </div>
            </div>

            {/* Support & Direct Contacts */}
            <div className="lg:col-span-3 space-y-3 min-w-0">
              <div className="text-xs font-bold uppercase tracking-wider" style={{ color: 'var(--restavo-heading)' }}>
                Поддержка и контакты
              </div>
              <div className="space-y-2.5">
                <a
                  href={`https://t.me/${(bootstrap.settings.support_telegram || '@restavo_support').replace(/^@/, '')}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex items-center gap-2.5 p-2.5 rounded-xl border no-underline transition-colors"
                  style={{
                    borderColor: 'var(--restavo-border)',
                    backgroundColor: 'var(--restavo-card-bg)',
                  }}
                >
                  <SendSquareBoldDuotoneIcon size={18} color="var(--restavo-primary)" className="shrink-0" />
                  <div className="min-w-0">
                    <div className="text-[11px]" style={{ color: 'var(--restavo-muted)' }}>Telegram</div>
                    <div className="text-xs font-bold truncate" style={{ color: 'var(--restavo-heading)' }}>
                      {bootstrap.settings.support_telegram || '@restavo_support'}
                    </div>
                  </div>
                </a>

                <a
                  href={`mailto:${bootstrap.settings.support_email || 'support@restavo.ru'}`}
                  className="flex items-center gap-2.5 p-2.5 rounded-xl border no-underline transition-colors"
                  style={{
                    borderColor: 'var(--restavo-border)',
                    backgroundColor: 'var(--restavo-card-bg)',
                  }}
                >
                  <HeadphonesRoundBoldDuotoneIcon size={18} color="var(--restavo-primary)" className="shrink-0" />
                  <div className="min-w-0">
                    <div className="text-[11px]" style={{ color: 'var(--restavo-muted)' }}>Почта и поддержка 24/7</div>
                    <div className="text-xs font-bold truncate" style={{ color: 'var(--restavo-heading)' }}>
                      {bootstrap.settings.support_email || 'support@restavo.ru'}
                    </div>
                  </div>
                </a>
              </div>
            </div>
          </div>

          {/* Bottom Legal & Back-to-Top Row */}
          <div className="flex flex-col sm:flex-row items-center justify-between gap-3 text-xs" style={{ color: 'var(--restavo-muted)' }}>
            <div className="text-center sm:text-left">
              © {new Date().getFullYear()} {brandName}. Все права защищены · Платформа для ресторанного бизнеса (РФ и СНГ).
            </div>
            <button
              type="button"
              onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
              className="px-3.5 py-2 rounded-xl border text-xs font-semibold cursor-pointer transition-colors shrink-0"
              style={{
                borderColor: 'var(--restavo-border)',
                backgroundColor: 'var(--restavo-card-bg)',
                color: 'var(--restavo-heading)',
              }}
            >
              Наверх ↑
            </button>
          </div>
        </div>
      </footer>

      {/* =====================================================================
          CHECKOUT MODAL (Modern Adapted Glass Modal)
         ===================================================================== */}
      <Modal
        opened={checkoutOpen}
        onClose={() => setCheckoutOpen(false)}
        centered
        size="lg"
        title={pendingOrder ? `Оплата заказа ${pendingOrder.orderNumber}` : `Оформление подписки ${brandName}`}
      >
        {pendingOrder ? (
          <Stack gap="md">
            <div
              className="p-4 rounded-xl border space-y-1.5 text-sm"
              style={{ borderColor: 'var(--restavo-border)', backgroundColor: 'var(--restavo-section-bg)' }}
            >
              <div>
                Заказ: <strong className="font-mono-num">{pendingOrder.orderNumber}</strong>
              </div>
              <div>
                К оплате: <strong className="font-mono-num">{formatRub(pendingOrder.totalAmount)}</strong>
              </div>
              <div>
                Платёжный шлюз: <strong>{translateProviderName(pendingOrder.provider)}</strong>
              </div>
            </div>
            <Text size="xs" c="dimmed">
              Нажмите кнопку ниже, чтобы подтвердить успешный платёж через серверный вебхук и автоматически создать сайт, подписку и анкету запуска.
            </Text>
            <Button size="md" loading={checkoutBusy} onClick={handleSimulatePaymentSuccess}>
              Подтвердить оплату и активировать сайт
            </Button>
          </Stack>
        ) : (
          <form onSubmit={handleCreateOrder}>
            <Stack gap="sm">
              <Select
                label="Тарифный план"
                value={selectedPlanCode}
                onChange={(v) => v && setSelectedPlanCode(v)}
                data={activePlans.map((p) => ({
                  value: p.code,
                  label: `${p.name} — ${formatRub(p.monthly_price)}/мес (запуск ${formatRub(p.setup_fee)})`,
                }))}
              />

              <div className="space-y-1.5">
                <Text size="xs" fw={600}>Период оплаты</Text>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
                  {[
                    { value: '1' as const, label: '1 мес' },
                    { value: '3' as const, label: '3 мес (−5%)' },
                    { value: '6' as const, label: '6 мес (−10%)' },
                    { value: '12' as const, label: '12 мес (−15%)' },
                  ].map((opt) => {
                    const active = periodMonths === opt.value;
                    return (
                      <button
                        key={opt.value}
                        type="button"
                        onClick={() => setPeriodMonths(opt.value)}
                        className="min-h-[38px] px-2.5 py-2 rounded-xl text-xs font-semibold cursor-pointer transition-all text-center leading-tight"
                        style={{
                          backgroundColor: active ? 'var(--restavo-primary)' : 'var(--restavo-section-bg)',
                          color: active ? '#FFFFFF' : 'var(--restavo-heading)',
                          border: `1px solid ${active ? 'var(--restavo-primary)' : 'var(--restavo-border)'}`,
                        }}
                      >
                        {opt.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              {activeAddons.length > 0 && (
                <div className="space-y-2.5 pt-1">
                  <Text size="xs" fw={600}>Дополнительные модули</Text>
                  {activeAddons.map((addon) => (
                    <Checkbox
                      key={addon.code}
                      label={`${addon.name} (+${formatRub(addon.price)}${addon.billing_type === 'recurring' ? '/мес' : ' разово'})`}
                      checked={selectedAddons.includes(addon.code)}
                      onChange={(e) => {
                        const checked = e.currentTarget.checked;
                        setSelectedAddons((prev) =>
                          checked ? [...prev, addon.code] : prev.filter((c) => c !== addon.code)
                        );
                      }}
                    />
                  ))}
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <TextInput
                  label="Название ресторана / проекта"
                  placeholder="Суши-бар Сакура"
                  required
                  value={siteName}
                  onChange={(e) => setSiteName(e.currentTarget.value)}
                />
                <Select
                  label="Формат"
                  value={venueType}
                  onChange={(v) => v && setVenueType(v)}
                  data={['Пиццерия', 'Суши-бар', 'Ресторан', 'Бургерная', 'Кофейня', 'Доставка еды']}
                />
                <TextInput
                  label="Контактное лицо"
                  required
                  value={customerName}
                  onChange={(e) => setCustomerName(e.currentTarget.value)}
                />
                <TextInput
                  label="Email"
                  type="email"
                  required
                  value={customerEmail}
                  onChange={(e) => setCustomerEmail(e.currentTarget.value)}
                />
                <TextInput
                  label="Телефон"
                  required
                  value={customerPhone}
                  onChange={(e) => setCustomerPhone(e.currentTarget.value)}
                />
                <TextInput
                  label="Промокод (например START10)"
                  value={promoCode}
                  onChange={(e) => setPromoCode(e.currentTarget.value)}
                  error={priceCalc?.promoError || undefined}
                />
              </div>

              <Select
                label="Способ оплаты"
                value={provider}
                onChange={(v) => v && setProvider(v)}
                data={paymentProviderOptions}
              />

              {priceCalc && (
                <div
                  className="p-3.5 rounded-xl border text-xs space-y-1 font-mono-num"
                  style={{ borderColor: 'var(--restavo-border)', backgroundColor: 'var(--restavo-section-bg)' }}
                >
                  <div className="flex justify-between">
                    <span>Подписка ({periodMonths} мес):</span>
                    <span>{formatRub(priceCalc.basePrice)}</span>
                  </div>
                  {priceCalc.setupFee > 0 && (
                    <div className="flex justify-between">
                      <span>Запуск под ключ:</span>
                      <span>{formatRub(priceCalc.setupFee)}</span>
                    </div>
                  )}
                  {priceCalc.addonsTotal > 0 && (
                    <div className="flex justify-between">
                      <span>Доп. модули:</span>
                      <span>{formatRub(priceCalc.addonsTotal)}</span>
                    </div>
                  )}
                  {priceCalc.periodDiscount > 0 && (
                    <div className="flex justify-between text-emerald-500">
                      <span>Скидка за период:</span>
                      <span>−{formatRub(priceCalc.periodDiscount)}</span>
                    </div>
                  )}
                  {priceCalc.promoDiscount > 0 && (
                    <div className="flex justify-between text-emerald-500">
                      <span>Скидка по промокоду:</span>
                      <span>−{formatRub(priceCalc.promoDiscount)}</span>
                    </div>
                  )}
                  <Divider my={6} />
                  <div className="flex justify-between text-sm font-extrabold">
                    <span>Итого к оплате:</span>
                    <span>{formatRub(priceCalc.total)}</span>
                  </div>
                </div>
              )}

              <Button type="submit" size="md" loading={checkoutBusy}>
                Перейти к оплате {priceCalc ? formatRub(priceCalc.total) : ''}
              </Button>
            </Stack>
          </form>
        )}
      </Modal>
    </div>
  );
}
