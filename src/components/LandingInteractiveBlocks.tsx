import React, { useMemo, useState } from 'react';
import { Slider } from '@mantine/core';
import {
  ArrowRightBoldDuotoneIcon,
  CalculatorBoldDuotoneIcon,
  Cart3BoldDuotoneIcon,
  CheckCircleBoldDuotoneIcon,
  HeartBoldDuotoneIcon,
  MagnifierBoldDuotoneIcon,
  MonitorBoldDuotoneIcon,
  Rocket2BoldDuotoneIcon,
  ShieldCheckBoldDuotoneIcon,
  Smartphone2BoldDuotoneIcon,
} from '@solar-icons/react';
import { formatRub } from '../api';

/* ============================================================================
   SHARED RESILIENT FOOD PHOTO COMPONENT
   ============================================================================ */

function DishPhoto({
  src,
  alt,
  className = '',
}: {
  src: string;
  alt: string;
  className?: string;
}) {
  const [failed, setFailed] = useState(false);

  if (failed || !src) {
    return (
      <div
        className={`flex items-center justify-center text-xs font-semibold px-3 text-center ${className}`}
        style={{
          background:
            'radial-gradient(circle at 75% 25%, color-mix(in srgb, var(--restavo-primary) 24%, transparent), transparent 65%), var(--restavo-section-bg)',
          color: 'var(--restavo-muted)',
        }}
      >
        {alt}
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={className}
    />
  );
}

/* ============================================================================
   0. DIRECTIONS SHOWCASE (Modern Editorial Storefront Showcase — Selector #4)
   ============================================================================ */

interface DirectionNiche {
  id: 'sushi' | 'pizza' | 'cafe' | 'burger' | 'restaurant' | 'ready';
  label: string;
  storeName: string;
  storeTagline: string;
  promoBanner: string;
  deliveryEta: string;
  freeFrom: number;
  headline: string;
  summary: string;
  metrics: Array<{ value: string; label: string }>;
  highlights: string[];
  products: Array<{
    id: string;
    name: string;
    composition: string;
    meta: string;
    price: number;
    oldPrice?: number;
    tag?: string;
    image: string;
  }>;
}

const DIRECTION_NICHES: DirectionNiche[] = [
  {
    id: 'sushi',
    label: 'Суши и роллы',
    storeName: 'RICE & ROLL',
    storeTagline: 'Рис · роллы · доставка',
    promoBanner: 'Сейчас особенно выгодно · Скидка −10% при самовывозе и бонусы с каждого сета',
    deliveryEta: '35–45 мин',
    freeFrom: 1500,
    headline: 'Витрина суши-доставки, где сеты собираются в 2 клика',
    summary:
      'Современный каталог как у флагманских доставок: крупные фото роллов, вес и количество кусочков, старая и новая цена по акции, избранное, история заказов и мгновенная корзина без комиссий агрегаторам.',
    metrics: [
      { value: '0%', label: 'Комиссия с каждого заказа' },
      { value: '+24%', label: 'К среднему чеку за счёт сетов' },
      { value: '3–5 дней', label: 'Запуск сайта под ключ' },
    ],
    highlights: [
      'Автоподбор палочек, соевого соуса, имбиря и васаби в корзине',
      'Расчёт зон и бесплатной доставки по адресу гостя на карте',
      'Единая база меню для сайта и Telegram Mini App',
    ],
    products: [
      {
        id: 'dir-s1',
        name: 'Сет «Осака Лосось»',
        composition: 'Нигири с лососем, роллы с лососем, сливочным сыром, авокадо и икрой тобико',
        meta: '680 г · 16 шт',
        price: 1890,
        oldPrice: 2150,
        tag: 'Акция',
        image: '/src/assets/images/demo_sushi_set_1796094767647.jpg',
      },
      {
        id: 'dir-s2',
        name: 'Филадельфия с лососем',
        composition: 'Охлаждённый лосось, сливочный сыр, спелый авокадо, рис',
        meta: '270 г · 8 шт',
        price: 690,
        tag: 'Хит',
        image: '/src/assets/images/demo_salmon_roll_closeup_1796149539537.jpg',
      },
    ],
  },
  {
    id: 'pizza',
    label: 'Пиццерии',
    storeName: 'NEAPOL 450°',
    storeTagline: 'Неаполитанская пицца на дровах',
    promoBanner: 'Комбо 2 пиццы + соусы и лимонад за 1 590 ₽ · Доставка бесплатно от 1 200 ₽',
    deliveryEta: '30–40 мин',
    freeFrom: 1200,
    headline: 'Меню пиццерии с выбором диаметра, борта и комбо',
    summary:
      'Гость сразу видит состав, вес и диаметр, в одно касание добавляет сырный борт или соусы к корочкам и оплачивает заказ через СБП за 30 секунд.',
    metrics: [
      { value: '+28%', label: 'Допродажи бортов и соусов' },
      { value: '0%', label: 'Комиссий сторонним площадкам' },
      { value: '30 сек', label: 'Среднее время заказа гостем' },
    ],
    highlights: [
      'Удобный переключатель размера 30 / 35 / 40 см и вида теста',
      'Сборка комбо-наборов с автоматическим пересчётом выгоды',
      'Уведомления о статусе приготовления прямо в Telegram',
    ],
    products: [
      {
        id: 'dir-p1',
        name: 'Маргарита Неаполь',
        composition: 'Томаты Mutti, моцарелла fior di latte, свежий базилик, оливковое масло',
        meta: '520 г · 33 см',
        price: 690,
        oldPrice: 790,
        tag: 'Хит',
        image: '/src/assets/images/demo_neapolitan_pizza_1796094767646.jpg',
      },
      {
        id: 'dir-p2',
        name: 'Сет «Вечерняя Италия»',
        composition: '2 неаполитанские пиццы пепперони, 2 фирменных соуса и цитрусовый лимонад',
        meta: '1 180 г · 2 пиццы',
        price: 1590,
        oldPrice: 1850,
        tag: 'Выгода −14%',
        image: '/src/assets/images/demo_pizza_combo_set_1796150924208.jpg',
      },
    ],
  },
  {
    id: 'cafe',
    label: 'Кофейни и пекарни',
    storeName: 'ЗЕРНО & КРЮ',
    storeTagline: 'Спешелти кофе · свежая выпечка',
    promoBanner: 'Предзаказ к удобному времени без очереди · Кэшбэк 7% баллами',
    deliveryEta: '15–20 мин',
    freeFrom: 900,
    headline: 'Предзаказ кофе и выпечки без очереди у кассы',
    summary:
      'Идеально для утреннего трафика: гость выбирает объём, альтернативное молоко, сироп и свежий круассан по дороге, а на кассе просто забирает готовый заказ.',
    metrics: [
      { value: '+42%', label: 'Повторных визитов с бонусами' },
      { value: '2×', label: 'Быстрее выдача в утренний пик' },
      { value: '100%', label: 'Клиентская база в вашей CRM' },
    ],
    highlights: [
      'Модификаторы молока, сиропов, температуры и декафа',
      'Бонусная карта и накопительный кэшбэк прямо в телефоне',
      'Push-акции на свежую выпечку в тихие часы дня',
    ],
    products: [
      {
        id: 'dir-c1',
        name: 'Флэт Уайт + Круассан',
        composition: 'Эспрессо на зерне Эфиопия, сливочный круассан из печи',
        meta: '250 мл · 95 г',
        price: 490,
        oldPrice: 570,
        tag: 'Утро',
        image: '/src/assets/images/demo_specialty_coffee_pastry_1796149541462.jpg',
      },
      {
        id: 'dir-c2',
        name: 'Сет завтраков в офис',
        composition: '4 спешелти напитка и 4 свежих круассана с фисташкой, миндалём и шоколадом',
        meta: '1 380 г · на 4 персоны',
        price: 1890,
        tag: 'Для команды',
        image: '/src/assets/images/demo_cafe_breakfast_box_1796150926986.jpg',
      },
    ],
  },
  {
    id: 'burger',
    label: 'Бургерные и гриль',
    storeName: 'BLACK ANGUS LAB',
    storeTagline: 'Крафтовые бургеры · смокер',
    promoBanner: 'Бесплатный картофель фри к первому заказу по промокоду START',
    deliveryEta: '25–35 мин',
    freeFrom: 1100,
    headline: 'Аппетитная витрина для бургерных и стритфуда',
    summary:
      'Выбор прожарки, двойной котлеты, картофеля и соусов в одном окне. Яркие фото и мгновенное оформление повышают конверсию мобильного трафика.',
    metrics: [
      { value: '+31%', label: 'Конверсия в заказ со смартфона' },
      { value: '+210 ₽', label: 'Рост чека на допах и фри' },
      { value: '24/7', label: 'Выделенный сервер и поддержка' },
    ],
    highlights: [
      'Выбор степени прожарки и добавок без лишних кликов',
      'Умные рекомендации соусов, фри и напитков в корзине',
      'Интеграция с кассой и кухонным экраном без ручного ввода',
    ],
    products: [
      {
        id: 'dir-b1',
        name: 'Крафт-бургер Black Angus',
        composition: 'Булочка бриошь, мраморная говядина, чеддер, томаты, рукола, картофель фри и соус',
        meta: '440 г',
        price: 590,
        oldPrice: 660,
        tag: 'Хит',
        image: '/src/assets/images/demo_craft_burger_1796094768442.jpg',
      },
      {
        id: 'dir-b2',
        name: 'Гриль-бокс на двоих',
        composition: '2 крафтовых бургера, картофель фри, фирменные соусы и цитрусовый лимонад',
        meta: '1 120 г',
        price: 1390,
        oldPrice: 1590,
        tag: 'Комбо',
        image: '/src/assets/images/demo_grill_box_burgers_1796150925637.jpg',
      },
    ],
  },
  {
    id: 'restaurant',
    label: 'Рестораны и бары',
    storeName: 'MAISON BISTRO',
    storeTagline: 'Авторская кухня · доставка из зала',
    promoBanner: 'Ресторанное качество дома · Подарок от шефа при заказе от 2 500 ₽',
    deliveryEta: '40–55 мин',
    freeFrom: 2500,
    headline: 'Премиальный сайт доставки в фирменном стиле ресторана',
    summary:
      'Никаких шаблонных агрегаторов: ваш логотип, типографика, палитра и единая программа лояльности работают и в зале, и в собственной доставке.',
    metrics: [
      { value: '100%', label: 'Собственный бренд и домен' },
      { value: '+38%', label: 'Возврат гостей через CRM' },
      { value: '0%', label: 'Скрытых процентов с оборота' },
    ],
    highlights: [
      'Тонкая настройка дизайна под брендбук и тёмную/светлую тему',
      'Сегментация гостей и персональные предложения на дни рождения',
      'Бронирование столов, самовывоз и курьерская доставка в одном окне',
    ],
    products: [
      {
        id: 'dir-r1',
        name: 'Авторский сет от шефа',
        composition: 'Медальоны из говядины с овощами гриль, тёплые закуски и 3 фирменных соуса',
        meta: '1 250 г · на 2–3 гостей',
        price: 2890,
        tag: 'Шеф-меню',
        image: '/src/assets/images/demo_chef_tasting_set_1796150927641.jpg',
      },
      {
        id: 'dir-r2',
        name: 'Неаполитанская Маргарита',
        composition: 'Воздушное тесто из дровяной печи, моцарелла fior di latte и свежий базилик',
        meta: '520 г',
        price: 780,
        tag: 'Из печи',
        image: '/src/assets/images/demo_neapolitan_pizza_1796094767646.jpg',
      },
    ],
  },
  {
    id: 'ready',
    label: 'Готовая еда и кулинарии',
    storeName: 'FRESH DAILY',
    storeTagline: 'Рационы · кулинария · на каждый день',
    promoBanner: 'Соберите корзину на 3 дня вперёд со скидкой 10% и доставкой к утру',
    deliveryEta: 'К выбранному слоту',
    freeFrom: 1800,
    headline: 'Удобный заказ готовых блюд и рационов на неделю',
    summary:
      'Повторный заказ прошлого набора в один клик, история покупок, точное КБЖУ и слоты доставки по времени для регулярных заказов домой и в офис.',
    metrics: [
      { value: '3.4×', label: 'Частота заказов в месяц' },
      { value: '1 клик', label: 'Повтор прошлого заказа' },
      { value: '−78%', label: 'Экономия против агрегаторов' },
    ],
    highlights: [
      'История заказов с быстрым повтором любимой корзины',
      'Выбор временного слота доставки на сегодня или завтра',
      'Регулярные акции, промокоды и накопительная скидка',
    ],
    products: [
      {
        id: 'dir-f1',
        name: 'Набор «Баланс дня»',
        composition: 'Ягодный завтрак, курица с киноа, лосось со стручковой фасолью и свежий салат',
        meta: '1 150 г · 1 850 ккал',
        price: 1490,
        oldPrice: 1690,
        tag: 'Выбор гостей',
        image: '/src/assets/images/demo_meal_prep_boxes_1796150930223.jpg',
      },
      {
        id: 'dir-f2',
        name: 'Боул с лососем и авокадо',
        composition: 'Слабосолёный лосось, рис, бобы эдамаме, спелый авокадо, огурец и кунжутный соус',
        meta: '340 г · 490 ккал',
        price: 620,
        tag: 'Свежее',
        image: '/src/assets/images/demo_salmon_poke_bowl_1796150929804.jpg',
      },
    ],
  },
];

export function DirectionsShowcase({
  brandName = 'RESTAVO',
  allowLandingPurchase = true,
  onSelectPlan,
  onOpenLead,
}: {
  brandName?: string;
  allowLandingPurchase?: boolean;
  onSelectPlan: () => void;
  onOpenLead: () => void;
}) {
  const [nicheId, setNicheId] = useState<DirectionNiche['id']>('sushi');
  const [fulfillment, setFulfillment] = useState<'delivery' | 'pickup'>('delivery');
  const [cart, setCart] = useState<Record<string, number>>({ 'dir-s1': 1 });

  const niche = DIRECTION_NICHES.find((n) => n.id === nicheId) || DIRECTION_NICHES[0];

  function adjustQty(productId: string, delta: number) {
    setCart((prev) => {
      const next = Math.max(0, (prev[productId] || 0) + delta);
      return { ...prev, [productId]: next };
    });
  }

  const basket = useMemo(() => {
    let count = 0;
    let rawSum = 0;
    for (const p of niche.products) {
      const q = cart[p.id] || 0;
      count += q;
      rawSum += q * p.price;
    }
    const discount = fulfillment === 'pickup' ? Math.round(rawSum * 0.1) : 0;
    const total = Math.max(0, rawSum - discount);
    const remainFree = Math.max(0, niche.freeFrom - total);
    return { count, total, discount, remainFree };
  }, [niche, cart, fulfillment]);

  return (
    <div className="max-w-[1220px] mx-auto px-4 sm:px-6 space-y-8 sm:space-y-10">
      {/* Header */}
      <div className="text-center max-w-3xl mx-auto">
        <div
          className="text-xs font-semibold tracking-wide mb-3"
          style={{ color: 'var(--restavo-primary)' }}
        >
          Готовые витрины для общепита и доставки
        </div>
        <h2
          className="text-3xl sm:text-4xl lg:text-[46px] font-extrabold leading-[1.08] tracking-tight headline-balance"
          style={{ color: 'var(--restavo-heading)' }}
        >
          {brandName} адаптируется под <span className="rs-gradient-text">любой формат заведения</span>
        </h2>
        <p className="text-sm sm:text-base mt-3.5 max-w-2xl mx-auto leading-relaxed" style={{ color: 'var(--restavo-muted)' }}>
          Выберите вашу нишу и посмотрите, как выглядит реальная запущенная витрина — с меню, акциями, историей заказов и живой корзиной.
        </p>
      </div>

      {/* Interactive Niche Selector: Clean 2-Column Grid on Mobile (All Visible at Once), Single Row on Desktop */}
      <div className="flex justify-center">
        <div
          className="grid grid-cols-2 sm:grid-cols-3 lg:inline-flex items-center gap-1.5 sm:gap-1 p-1.5 rounded-2xl border w-full lg:w-auto"
          style={{
            borderColor: 'var(--restavo-border)',
            backgroundColor: 'var(--restavo-card-bg)',
          }}
        >
          {DIRECTION_NICHES.map((item) => {
            const active = item.id === nicheId;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setNicheId(item.id);
                  setCart((prev) =>
                    prev[item.products[0].id] !== undefined
                      ? prev
                      : { ...prev, [item.products[0].id]: 1 }
                  );
                }}
                className="min-h-[44px] lg:min-h-0 px-3 sm:px-4 py-2 rounded-xl text-xs sm:text-sm font-semibold border-0 cursor-pointer transition-all text-center leading-snug lg:whitespace-nowrap"
                style={{
                  backgroundColor: active ? 'var(--restavo-primary)' : 'transparent',
                  color: active ? '#FFFFFF' : 'var(--restavo-body)',
                }}
              >
                {item.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Main Split Showcase: 7-col Live Flagship Storefront + 5-col Sales Outcomes */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8 items-stretch">
        {/* LEFT: Realistic Editorial Storefront Preview */}
        <div className="lg:col-span-7 flex flex-col min-w-0">
          <div
            className="rounded-3xl border overflow-hidden flex-1 flex flex-col"
            style={{
              borderColor: 'var(--restavo-border)',
              backgroundColor: 'var(--restavo-card-bg)',
            }}
          >
            {/* Storefront Top Bar */}
            <div
              className="px-3.5 sm:px-5 py-3.5 border-b flex items-center justify-between gap-2.5 sm:gap-3"
              style={{
                borderColor: 'var(--restavo-border)',
                backgroundColor: 'var(--restavo-page-bg)',
              }}
            >
              <div className="min-w-0">
                <div
                  className="text-sm sm:text-base font-extrabold tracking-[0.06em] truncate leading-none"
                  style={{ color: 'var(--restavo-heading)' }}
                >
                  {niche.storeName}
                </div>
                <div
                  className="text-[10px] sm:text-[11px] mt-1 truncate"
                  style={{ color: 'var(--restavo-muted)' }}
                >
                  {niche.storeTagline} · {niche.deliveryEta}
                </div>
              </div>

              <div
                className="hidden sm:flex items-center gap-4 text-xs font-medium shrink-0"
                style={{ color: 'var(--restavo-muted)' }}
              >
                <span style={{ color: 'var(--restavo-heading)', fontWeight: 700 }}>Меню</span>
                <span>Акции</span>
                <span>История</span>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <span
                  className="hidden md:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full border text-[11px]"
                  style={{
                    borderColor: 'var(--restavo-border)',
                    backgroundColor: 'var(--restavo-card-bg)',
                    color: 'var(--restavo-muted)',
                  }}
                >
                  <MagnifierBoldDuotoneIcon size={13} />
                  <span>Найти блюдо</span>
                </span>
                <span
                  className="inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-xl text-[11px] sm:text-xs font-bold font-mono-num whitespace-nowrap"
                  style={{
                    backgroundColor: 'color-mix(in srgb, var(--restavo-primary) 14%, transparent)',
                    color: 'var(--restavo-primary)',
                  }}
                >
                  <Cart3BoldDuotoneIcon size={15} className="shrink-0" />
                  <span>{basket.count} · {formatRub(basket.total)}</span>
                </span>
              </div>
            </div>

            {/* Promo & Fulfillment Bar */}
            <div
              className="px-3.5 sm:px-5 py-3 border-b flex flex-col sm:flex-row sm:items-center justify-between gap-2.5"
              style={{
                borderColor: 'var(--restavo-border)',
                backgroundColor: 'color-mix(in srgb, var(--restavo-section-bg) 55%, var(--restavo-card-bg))',
              }}
            >
              <div className="text-xs leading-snug min-w-0" style={{ color: 'var(--restavo-body)' }}>
                {niche.promoBanner}
              </div>
              <div
                className="grid grid-cols-2 p-1 rounded-xl border w-full sm:w-auto sm:shrink-0"
                style={{
                  borderColor: 'var(--restavo-border)',
                  backgroundColor: 'var(--restavo-page-bg)',
                }}
              >
                {(['delivery', 'pickup'] as const).map((mode) => {
                  const active = fulfillment === mode;
                  return (
                    <button
                      key={mode}
                      type="button"
                      onClick={() => setFulfillment(mode)}
                      className="min-h-[34px] px-2.5 sm:px-3 py-1.5 rounded-lg text-[11px] font-semibold border-0 cursor-pointer transition-colors text-center leading-tight"
                      style={{
                        backgroundColor: active ? 'var(--restavo-primary)' : 'transparent',
                        color: active ? '#FFFFFF' : 'var(--restavo-muted)',
                      }}
                    >
                      {mode === 'delivery' ? 'Доставка' : 'Самовывоз −10%'}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Product Grid (Editorial 2-column storefront cards) */}
            <div className="p-4 sm:p-5 flex-1 flex flex-col justify-between gap-4">
              <div>
                <div className="flex items-baseline justify-between gap-2 mb-3.5">
                  <div className="text-sm sm:text-base font-bold" style={{ color: 'var(--restavo-heading)' }}>
                    Специальные предложения
                  </div>
                  <div className="text-xs" style={{ color: 'var(--restavo-muted)' }}>
                    Попробуйте добавить в корзину
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  {niche.products.map((prod) => {
                    const qty = cart[prod.id] || 0;
                    return (
                      <div
                        key={prod.id}
                        className="rounded-2xl border overflow-hidden flex flex-col justify-between transition-transform duration-200 hover:-translate-y-0.5"
                        style={{
                          borderColor: 'var(--restavo-border)',
                          backgroundColor: 'var(--restavo-page-bg)',
                        }}
                      >
                        <div>
                          <div className="relative aspect-[4/3] overflow-hidden">
                            <DishPhoto
                              src={prod.image}
                              alt={prod.name}
                              className="w-full h-full object-cover block"
                            />
                            <div
                              className="absolute inset-0 pointer-events-none"
                              style={{
                                background: 'linear-gradient(180deg, rgba(0,0,0,0.22) 0%, transparent 45%, rgba(0,0,0,0.42) 100%)',
                              }}
                            />
                            {prod.tag && (
                              <span
                                className="absolute top-2.5 left-2.5 px-2.5 py-1 rounded-lg text-[11px] font-bold"
                                style={{
                                  backgroundColor: 'rgba(15, 12, 26, 0.78)',
                                  color: '#FFFFFF',
                                  backdropFilter: 'blur(6px)',
                                }}
                              >
                                {prod.tag}
                              </span>
                            )}
                            <span
                              className="absolute bottom-2.5 left-2.5 text-[11px] font-medium text-white/95 font-mono-num"
                            >
                              {prod.meta}
                            </span>
                          </div>

                          <div className="p-3.5 pb-2">
                            <div
                              className="text-sm font-bold leading-snug"
                              style={{ color: 'var(--restavo-heading)' }}
                            >
                              {prod.name}
                            </div>
                            <p
                              className="text-xs mt-1 leading-relaxed line-clamp-2 m-0"
                              style={{ color: 'var(--restavo-muted)' }}
                            >
                              {prod.composition}
                            </p>
                          </div>
                        </div>

                        <div className="px-3.5 pb-3.5 pt-2 flex items-center justify-between gap-2">
                          <div className="flex items-baseline gap-2 min-w-0">
                            <span
                              className="text-base font-extrabold font-mono-num whitespace-nowrap"
                              style={{ color: 'var(--restavo-heading)' }}
                            >
                              {formatRub(prod.price)}
                            </span>
                            {prod.oldPrice && (
                              <span
                                className="text-xs font-mono-num line-through whitespace-nowrap opacity-60"
                                style={{ color: 'var(--restavo-muted)' }}
                              >
                                {formatRub(prod.oldPrice)}
                              </span>
                            )}
                          </div>

                          {qty === 0 ? (
                            <button
                              type="button"
                              onClick={() => adjustQty(prod.id, 1)}
                              className="px-3.5 py-2 rounded-xl text-xs font-bold border-0 cursor-pointer transition-opacity hover:opacity-90 whitespace-nowrap shrink-0"
                              style={{
                                backgroundColor: 'var(--restavo-primary)',
                                color: '#FFFFFF',
                              }}
                            >
                              + В корзину
                            </button>
                          ) : (
                            <div
                              className="inline-flex items-center gap-1 p-1 rounded-xl border shrink-0"
                              style={{
                                borderColor: 'var(--restavo-border)',
                                backgroundColor: 'var(--restavo-card-bg)',
                              }}
                            >
                              <button
                                type="button"
                                onClick={() => adjustQty(prod.id, -1)}
                                aria-label="Уменьшить количество"
                                className="w-7 h-7 rounded-lg border-0 bg-transparent text-sm font-bold cursor-pointer flex items-center justify-center"
                                style={{ color: 'var(--restavo-heading)' }}
                              >
                                −
                              </button>
                              <span
                                className="w-5 text-center text-xs font-bold font-mono-num"
                                style={{ color: 'var(--restavo-heading)' }}
                              >
                                {qty}
                              </span>
                              <button
                                type="button"
                                onClick={() => adjustQty(prod.id, 1)}
                                aria-label="Увеличить количество"
                                className="w-7 h-7 rounded-lg border-0 text-sm font-bold cursor-pointer flex items-center justify-center"
                                style={{
                                  backgroundColor: 'var(--restavo-primary)',
                                  color: '#FFFFFF',
                                }}
                              >
                                +
                              </button>
                            </div>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Storefront Bottom Delivery Status Strip */}
              <div
                className="pt-3.5 border-t flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs"
                style={{ borderColor: 'var(--restavo-border)' }}
              >
                <div style={{ color: 'var(--restavo-muted)' }}>
                  {fulfillment === 'pickup' ? (
                    <span>
                      Применена скидка самовывоза{' '}
                      <strong className="font-mono-num" style={{ color: '#22C55E' }}>
                        −{formatRub(basket.discount)}
                      </strong>
                    </span>
                  ) : basket.remainFree === 0 && basket.count > 0 ? (
                    <span style={{ color: '#22C55E', fontWeight: 600 }}>
                      Бесплатная доставка открыта — заказ от {formatRub(niche.freeFrom)}
                    </span>
                  ) : (
                    <span>
                      До бесплатной доставки:{' '}
                      <strong className="font-mono-num" style={{ color: 'var(--restavo-heading)' }}>
                        {formatRub(basket.remainFree)}
                      </strong>
                    </span>
                  )}
                </div>
                <div className="font-mono-num font-bold" style={{ color: 'var(--restavo-heading)' }}>
                  Итого в витрине: {formatRub(basket.total)}
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* RIGHT: High-Converting Business Proof & Action Column */}
        <div className="lg:col-span-5 flex flex-col min-w-0">
          <div
            className="rounded-3xl border p-5 sm:p-7 flex-1 flex flex-col justify-between gap-6"
            style={{
              borderColor: 'var(--restavo-border)',
              backgroundColor: 'var(--restavo-card-bg)',
            }}
          >
            <div className="space-y-5">
              <div>
                <div className="text-xs font-semibold" style={{ color: 'var(--restavo-primary)' }}>
                  Формат: {niche.label}
                </div>
                <h3
                  className="text-xl sm:text-[26px] font-extrabold leading-tight tracking-tight mt-2 headline-balance"
                  style={{ color: 'var(--restavo-heading)' }}
                >
                  {niche.headline}
                </h3>
                <p className="text-sm mt-3 leading-relaxed m-0" style={{ color: 'var(--restavo-muted)' }}>
                  {niche.summary}
                </p>
              </div>

              {/* Quantified 3-Column Metrics Row (clean hairline dividers, zero nested boxes) */}
              <div
                className="grid grid-cols-3 gap-2.5 sm:gap-3 py-4 border-y"
                style={{ borderColor: 'var(--restavo-border)' }}
              >
                {niche.metrics.map((m) => (
                  <div key={m.label} className="min-w-0">
                    <div
                      className="text-base sm:text-xl font-extrabold font-mono-num leading-none"
                      style={{ color: 'var(--restavo-heading)' }}
                    >
                      {m.value}
                    </div>
                    <div
                      className="text-[11px] sm:text-xs mt-1.5 leading-snug"
                      style={{ color: 'var(--restavo-muted)' }}
                    >
                      {m.label}
                    </div>
                  </div>
                ))}
              </div>

              {/* Concrete Deliverables */}
              <ul className="space-y-2.5 list-none p-0 m-0">
                {niche.highlights.map((item) => (
                  <li
                    key={item}
                    className="flex items-start gap-2.5 text-sm leading-snug"
                    style={{ color: 'var(--restavo-body)' }}
                  >
                    <CheckCircleBoldDuotoneIcon
                      size={18}
                      color="var(--restavo-primary)"
                      className="shrink-0 mt-0.5"
                    />
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            </div>

            {/* Single Dominant Primary CTA + Quiet Secondary Link */}
            <div className="space-y-3 pt-2">
              <button
                type="button"
                onClick={allowLandingPurchase ? onSelectPlan : onOpenLead}
                className="rs-btn-glow w-full py-3.5 px-4 sm:px-5 text-sm inline-flex items-center justify-center gap-2 cursor-pointer text-center leading-snug"
              >
                <span>{allowLandingPurchase ? 'Запустить такой сайт под ключ' : 'Обсудить запуск для моего бизнеса'}</span>
                <ArrowRightBoldDuotoneIcon size={17} className="shrink-0" />
              </button>
              <button
                type="button"
                onClick={onOpenLead}
                className="w-full py-2 text-xs sm:text-sm font-semibold bg-transparent border-0 cursor-pointer transition-opacity hover:opacity-80"
                style={{ color: 'var(--restavo-muted)' }}
              >
                Получить персональное демо на вашем меню →
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

/* ============================================================================
   1. INTERACTIVE DISH BUILDER (Redesigned Selector #1)
   ============================================================================ */

interface BuilderDish {
  id: 'pizza' | 'sushi' | 'burger';
  tab: string;
  name: string;
  weight: string;
  subtitle: string;
  basePrice: number;
  image: string;
  sizes: Array<{ id: string; label: string; short: string; delta: number }>;
  extras: Array<{ id: string; label: string; price: number }>;
}

const BUILDER_DISHES: BuilderDish[] = [
  {
    id: 'pizza',
    tab: 'Пицца',
    name: 'Маргарита Неаполь',
    weight: '520 г',
    subtitle: 'Томатный соус Mutti, моцарелла fior di latte, свежий базилик, оливковое масло',
    basePrice: 690,
    image: '/src/assets/images/demo_neapolitan_pizza_1796094767646.jpg',
    sizes: [
      { id: '30', label: '30 см · Тонкое', short: '30 см', delta: 0 },
      { id: '35', label: '35 см · Пышное', short: '35 см', delta: 190 },
      { id: '40', label: '40 см · Компания', short: '40 см', delta: 340 },
    ],
    extras: [
      { id: 'cheese_rim', label: 'Сырный борт', price: 140 },
      { id: 'extra_mozza', label: 'Двойная моцарелла', price: 120 },
      { id: 'jalapeno', label: 'Перец халапеньо', price: 70 },
      { id: 'truffle', label: 'Трюфельный соус', price: 95 },
      { id: 'bacon', label: 'Хрустящий бекон', price: 130 },
      { id: 'arugula', label: 'Свежая рукола', price: 85 },
    ],
  },
  {
    id: 'sushi',
    tab: 'Суши и роллы',
    name: 'Сет «Осака Лосось»',
    weight: '680 г',
    subtitle: 'Нигири с охлаждённым лососем, роллы с лососем, сливочным сыром, авокадо и икрой тобико',
    basePrice: 1490,
    image: '/src/assets/images/demo_sushi_set_1796094767647.jpg',
    sizes: [
      { id: '16', label: '16 шт · Стандарт', short: '16 шт', delta: 0 },
      { id: '32', label: '32 шт · Большой', short: '32 шт', delta: 640 },
      { id: '48', label: '48 шт · Компания', short: '48 шт', delta: 1190 },
    ],
    extras: [
      { id: 'salmon_x2', label: 'Доп. Филадельфия', price: 390 },
      { id: 'unagi', label: 'Соус Унаги', price: 70 },
      { id: 'spicy', label: 'Соус Спайси', price: 70 },
      { id: 'wakame', label: 'Салат Чука', price: 240 },
      { id: 'tempura', label: 'Креветки темпура', price: 340 },
      { id: 'sticks', label: 'Приборы + имбирь', price: 0 },
    ],
  },
  {
    id: 'burger',
    tab: 'Бургеры',
    name: 'Крафт-бургер Black Angus',
    weight: '440 г',
    subtitle: 'Булочка бриошь, мраморная говядина, чеддер, спелые томаты, красный лук и рукола',
    basePrice: 560,
    image: '/src/assets/images/demo_craft_burger_1796094768442.jpg',
    sizes: [
      { id: 'single', label: '1 котлета · 180 г', short: '1 котлета', delta: 0 },
      { id: 'double', label: '2 котлеты · 360 г', short: '2 котлеты', delta: 240 },
      { id: 'combo', label: 'Комбо + Фри + Соус', short: 'Комбо', delta: 320 },
    ],
    extras: [
      { id: 'fries', label: 'Картофель фри', price: 190 },
      { id: 'cheddar_x2', label: 'Двойной чеддер', price: 90 },
      { id: 'bacon_b', label: 'Бекон гриль', price: 110 },
      { id: 'bbq', label: 'Соус BBQ', price: 65 },
      { id: 'jalapeno_b', label: 'Халапеньо', price: 60 },
      { id: 'onion_rings', label: 'Луковые кольца', price: 180 },
    ],
  },
];

const FREE_DELIVERY_THRESHOLD = 1500;

export function InteractiveDishBuilder({ onSelectPlan }: { onSelectPlan: () => void }) {
  const [dishId, setDishId] = useState<'pizza' | 'sushi' | 'burger'>('pizza');
  const dish = BUILDER_DISHES.find((d) => d.id === dishId) || BUILDER_DISHES[0];

  const [sizeId, setSizeId] = useState<string>(dish.sizes[0].id);
  const [selectedExtras, setSelectedExtras] = useState<string[]>(['cheese_rim']);
  const [qty, setQty] = useState(1);
  const [cartItems, setCartItems] = useState<Array<{ key: string; label: string; sum: number; count: number }>>([
    { key: 'init', label: 'Маргарита Неаполь · 30 см', sum: 830, count: 1 },
  ]);
  const [justAdded, setJustAdded] = useState(false);

  function switchDish(nextId: 'pizza' | 'sushi' | 'burger') {
    const next = BUILDER_DISHES.find((d) => d.id === nextId) || BUILDER_DISHES[0];
    setDishId(nextId);
    setSizeId(next.sizes[0].id);
    setSelectedExtras([next.extras[0].id]);
    setQty(1);
  }

  function toggleExtra(id: string) {
    setSelectedExtras((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  }

  const activeSize = dish.sizes.find((s) => s.id === sizeId) || dish.sizes[0];
  const activeExtrasList = useMemo(
    () => dish.extras.filter((e) => selectedExtras.includes(e.id)),
    [dish, selectedExtras]
  );

  const unitPrice = useMemo(() => {
    const extrasSum = activeExtrasList.reduce((acc, e) => acc + e.price, 0);
    return dish.basePrice + activeSize.delta + extrasSum;
  }, [dish, activeSize, activeExtrasList]);

  const lineTotal = unitPrice * qty;

  const cartStats = useMemo(() => {
    const count = cartItems.reduce((acc, it) => acc + it.count, 0);
    const sum = cartItems.reduce((acc, it) => acc + it.sum, 0);
    const pct = Math.min(100, Math.round((sum / FREE_DELIVERY_THRESHOLD) * 100));
    const left = Math.max(0, FREE_DELIVERY_THRESHOLD - sum);
    return { count, sum, pct, left };
  }, [cartItems]);

  function handleAddToCart() {
    setCartItems((prev) => [
      ...prev,
      {
        key: `${dish.id}-${Date.now()}`,
        label: `${dish.name} · ${activeSize.short}`,
        sum: lineTotal,
        count: qty,
      },
    ]);
    setJustAdded(true);
    setTimeout(() => setJustAdded(false), 1100);
  }

  return (
    <section
      id="builder"
      className="py-16 lg:py-24 relative overflow-hidden"
      style={{ backgroundColor: 'var(--restavo-page-bg)' }}
    >
      <div className="max-w-[1220px] mx-auto px-4 sm:px-6">
        <div className="text-center max-w-3xl mx-auto mb-10 sm:mb-12">
          <div className="rs-eyebrow mb-4">
            <span className="rs-eyebrow-dot" />
            <span>Попробуйте сами</span>
          </div>
          <h2
            className="text-3xl sm:text-4xl lg:text-[46px] font-extrabold leading-[1.08] tracking-tight headline-balance"
            style={{ color: 'var(--restavo-heading)' }}
          >
            Соберите заказ так, <span className="rs-gradient-text">как это сделает ваш гость</span>
          </h2>
          <p className="text-sm sm:text-base mt-4 max-w-2xl mx-auto leading-relaxed" style={{ color: 'var(--restavo-muted)' }}>
            Конструктор блюд в RESTAVO: гость сам выбирает размер, соусы и добавки, сразу видит цену и оформляет заказ без звонков и ошибок на кухне.
          </p>
        </div>

        {/* Redesigned Modern Studio Card (CSS selector 1) */}
        <div
          className="rounded-3xl border overflow-hidden"
          style={{
            borderColor: 'var(--restavo-border)',
            backgroundColor: 'var(--restavo-card-bg)',
          }}
        >
          {/* Top Bar: Dish Switcher + Live Guest Order Progress */}
          <div
            className="px-4 sm:px-7 py-4 border-b flex flex-col md:flex-row md:items-center justify-between gap-3.5 sm:gap-4"
            style={{
              borderColor: 'var(--restavo-border)',
              backgroundColor: 'color-mix(in srgb, var(--restavo-section-bg) 50%, var(--restavo-card-bg))',
            }}
          >
            <div
              className="grid grid-cols-3 sm:inline-flex items-center gap-1 p-1 rounded-xl border w-full sm:w-auto"
              style={{
                borderColor: 'var(--restavo-border)',
                backgroundColor: 'var(--restavo-page-bg)',
              }}
            >
              {BUILDER_DISHES.map((item) => {
                const active = item.id === dishId;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => switchDish(item.id)}
                    className="min-h-[40px] sm:min-h-0 px-2 sm:px-4 py-2 rounded-lg text-xs sm:text-sm font-semibold border-0 cursor-pointer transition-all text-center leading-tight sm:whitespace-nowrap"
                    style={{
                      backgroundColor: active ? 'var(--restavo-primary)' : 'transparent',
                      color: active ? '#FFFFFF' : 'var(--restavo-body)',
                    }}
                  >
                    {item.tab}
                  </button>
                );
              })}
            </div>

            {/* Live Cart & Free Delivery Progress */}
            <div className="flex flex-wrap items-center gap-3 sm:gap-4 min-w-0">
              <div className="min-w-0 flex-1 sm:w-[240px] sm:flex-none">
                <div className="flex items-center justify-between gap-2 text-[11px] mb-1">
                  <span className="truncate" style={{ color: 'var(--restavo-muted)' }}>
                    {cartStats.left === 0
                      ? 'Бесплатная доставка открыта'
                      : `До бесплатной: ${formatRub(cartStats.left)}`}
                  </span>
                  <span className="font-mono-num font-bold shrink-0" style={{ color: 'var(--restavo-heading)' }}>
                    {cartStats.count} поз. · {formatRub(cartStats.sum)}
                  </span>
                </div>
                <div
                  className="h-1.5 rounded-full overflow-hidden"
                  style={{ backgroundColor: 'var(--restavo-border)' }}
                >
                  <div
                    className="h-full rounded-full transition-all duration-300"
                    style={{
                      width: `${cartStats.pct}%`,
                      backgroundColor: cartStats.left === 0 ? '#22C55E' : 'var(--restavo-primary)',
                    }}
                  />
                </div>
              </div>

              {cartItems.length > 0 && (
                <button
                  type="button"
                  onClick={() => setCartItems([])}
                  className="text-xs font-medium bg-transparent border-0 p-0 cursor-pointer hover:underline whitespace-nowrap shrink-0"
                  style={{ color: 'var(--restavo-muted)' }}
                >
                  Очистить
                </button>
              )}
            </div>
          </div>

          {/* 12-Column Split Body */}
          <div className="grid grid-cols-1 lg:grid-cols-12 items-stretch">
            {/* Left 6 Cols: Editorial Dish Photo + Live Receipt + Business Proof */}
            <div
              className="lg:col-span-6 p-5 sm:p-7 flex flex-col justify-between gap-6 border-b lg:border-b-0 lg:border-r"
              style={{ borderColor: 'var(--restavo-border)' }}
            >
              <div className="space-y-4">
                <div className="relative aspect-[16/10] sm:aspect-[4/3] rounded-2xl overflow-hidden">
                  <DishPhoto
                    src={dish.image}
                    alt={dish.name}
                    className="w-full h-full object-cover block"
                  />
                  <div
                    className="absolute inset-0 pointer-events-none"
                    style={{
                      background: 'linear-gradient(180deg, transparent 42%, rgba(9, 7, 16, 0.84) 100%)',
                    }}
                  />
                  <div className="absolute bottom-4 left-4 right-4 flex items-end justify-between gap-3 text-white">
                    <div className="min-w-0">
                      <div className="text-[11px] font-medium text-white/75">
                        {dish.tab} · {dish.weight}
                      </div>
                      <div className="text-lg sm:text-xl font-extrabold leading-tight truncate mt-0.5">
                        {dish.name}
                      </div>
                    </div>
                    <div className="text-right shrink-0">
                      <div className="text-[11px] text-white/70">Сейчас выбрано</div>
                      <div className="text-lg font-extrabold font-mono-num">
                        {formatRub(unitPrice)}
                      </div>
                    </div>
                  </div>
                </div>

                {/* Live Selection Summary Line */}
                <div className="text-xs leading-relaxed" style={{ color: 'var(--restavo-muted)' }}>
                  <span className="font-semibold" style={{ color: 'var(--restavo-heading)' }}>
                    Состав заказа:{' '}
                  </span>
                  <span>{activeSize.label}</span>
                  {activeExtrasList.length > 0 && (
                    <span> · + {activeExtrasList.map((e) => e.label).join(', ')}</span>
                  )}
                </div>
              </div>

              {/* Clean 3-Point Conversion Proof (No Nested Cards) */}
              <div
                className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-5 border-t"
                style={{ borderColor: 'var(--restavo-border)' }}
              >
                <div>
                  <div className="text-base font-extrabold font-mono-num" style={{ color: 'var(--restavo-heading)' }}>
                    +18–25%
                  </div>
                  <div className="text-xs mt-1 leading-snug" style={{ color: 'var(--restavo-muted)' }}>
                    Рост среднего чека за счёт допов в 1 касание
                  </div>
                </div>
                <div>
                  <div className="text-base font-extrabold font-mono-num" style={{ color: 'var(--restavo-heading)' }}>
                    0 ошибок
                  </div>
                  <div className="text-xs mt-1 leading-snug" style={{ color: 'var(--restavo-muted)' }}>
                    Модификаторы сразу уходят в чек кухни
                  </div>
                </div>
                <div>
                  <div className="text-base font-extrabold font-mono-num" style={{ color: 'var(--restavo-heading)' }}>
                    30 сек
                  </div>
                  <div className="text-xs mt-1 leading-snug" style={{ color: 'var(--restavo-muted)' }}>
                    До оплаты по СБП без звонков оператору
                  </div>
                </div>
              </div>
            </div>

            {/* Right 6 Cols: Tactile Modifier Configurator */}
            <div className="lg:col-span-6 p-5 sm:p-7 flex flex-col justify-between gap-6">
              <div className="space-y-6">
                <div>
                  <h3 className="text-xl sm:text-2xl font-extrabold leading-tight" style={{ color: 'var(--restavo-heading)' }}>
                    {dish.name}
                  </h3>
                  <p className="text-xs sm:text-sm mt-1.5 leading-relaxed m-0" style={{ color: 'var(--restavo-muted)' }}>
                    {dish.subtitle}
                  </p>
                </div>

                {/* Step 1: Size / Portion */}
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-bold" style={{ color: 'var(--restavo-heading)' }}>
                      1. Выберите размер или порцию
                    </span>
                    <span className="font-mono-num" style={{ color: 'var(--restavo-muted)' }}>
                      {activeSize.delta > 0 ? `+${formatRub(activeSize.delta)}` : 'Базовая цена'}
                    </span>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                    {dish.sizes.map((s) => {
                      const active = s.id === sizeId;
                      return (
                        <button
                          key={s.id}
                          type="button"
                          onClick={() => setSizeId(s.id)}
                          className="px-3.5 py-2.5 rounded-xl text-left cursor-pointer transition-all"
                          style={{
                            backgroundColor: active
                              ? 'color-mix(in srgb, var(--restavo-primary) 14%, var(--restavo-page-bg))'
                              : 'var(--restavo-page-bg)',
                            border: `1.5px solid ${active ? 'var(--restavo-primary)' : 'var(--restavo-border)'}`,
                          }}
                        >
                          <div
                            className="text-xs font-bold leading-tight truncate"
                            style={{ color: 'var(--restavo-heading)' }}
                          >
                            {s.label}
                          </div>
                          <div
                            className="text-[11px] font-mono-num mt-1"
                            style={{ color: active ? 'var(--restavo-primary)' : 'var(--restavo-muted)' }}
                          >
                            {s.delta > 0 ? `+${formatRub(s.delta)}` : formatRub(dish.basePrice)}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Step 2: Extras */}
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-bold" style={{ color: 'var(--restavo-heading)' }}>
                      2. Добавить по вкусу
                    </span>
                    <span style={{ color: 'var(--restavo-muted)' }}>
                      Выбрано: {activeExtrasList.length}
                    </span>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {dish.extras.map((ex) => {
                      const checked = selectedExtras.includes(ex.id);
                      return (
                        <button
                          key={ex.id}
                          type="button"
                          onClick={() => toggleExtra(ex.id)}
                          className="min-h-[44px] px-3.5 py-2 rounded-xl text-xs flex items-center justify-between gap-2 cursor-pointer transition-all text-left"
                          style={{
                            backgroundColor: checked
                              ? 'color-mix(in srgb, var(--restavo-primary) 13%, var(--restavo-page-bg))'
                              : 'var(--restavo-page-bg)',
                            border: `1.5px solid ${checked ? 'var(--restavo-primary)' : 'var(--restavo-border)'}`,
                            color: 'var(--restavo-heading)',
                          }}
                        >
                          <span className="inline-flex items-center gap-2 min-w-0">
                            <span
                              className="w-4 h-4 rounded-full flex items-center justify-center shrink-0 text-[10px] font-bold transition-colors"
                              style={{
                                backgroundColor: checked ? 'var(--restavo-primary)' : 'transparent',
                                border: `1.5px solid ${checked ? 'var(--restavo-primary)' : 'var(--restavo-border)'}`,
                                color: '#FFFFFF',
                              }}
                            >
                              {checked ? '✓' : ''}
                            </span>
                            <span className="truncate font-semibold">{ex.label}</span>
                          </span>
                          <span
                            className="font-mono-num shrink-0 font-bold"
                            style={{ color: checked ? 'var(--restavo-primary)' : 'var(--restavo-muted)' }}
                          >
                            {ex.price > 0 ? `+${ex.price} ₽` : '0 ₽'}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>

              {/* Action Dock: Qty Stepper + Add to Cart + Connect Link */}
              <div className="pt-4 border-t space-y-3" style={{ borderColor: 'var(--restavo-border)' }}>
                <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
                  <div
                    className="inline-flex items-center justify-between sm:justify-center gap-2 px-2 py-1.5 rounded-xl border shrink-0"
                    style={{
                      borderColor: 'var(--restavo-border)',
                      backgroundColor: 'var(--restavo-page-bg)',
                    }}
                  >
                    <button
                      type="button"
                      onClick={() => setQty((q) => Math.max(1, q - 1))}
                      aria-label="Уменьшить количество"
                      className="w-8 h-8 rounded-lg border-0 bg-transparent text-base font-bold cursor-pointer flex items-center justify-center"
                      style={{ color: 'var(--restavo-heading)' }}
                    >
                      −
                    </button>
                    <span
                      className="w-7 text-center text-sm font-extrabold font-mono-num"
                      style={{ color: 'var(--restavo-heading)' }}
                    >
                      {qty}
                    </span>
                    <button
                      type="button"
                      onClick={() => setQty((q) => Math.min(20, q + 1))}
                      aria-label="Увеличить количество"
                      className="w-8 h-8 rounded-lg border-0 bg-transparent text-base font-bold cursor-pointer flex items-center justify-center"
                      style={{ color: 'var(--restavo-heading)' }}
                    >
                      +
                    </button>
                  </div>

                  <button
                    type="button"
                    onClick={handleAddToCart}
                    className="rs-btn-glow flex-1 py-3 px-4 sm:px-5 text-sm inline-flex items-center justify-center gap-2 cursor-pointer text-center leading-snug"
                  >
                    <Cart3BoldDuotoneIcon size={18} className="shrink-0" />
                    <span>
                      {justAdded ? 'Добавлено в заказ ✓' : `В корзину · ${formatRub(lineTotal)}`}
                    </span>
                  </button>
                </div>

                <div className="flex items-center justify-between gap-2 text-xs pt-1">
                  <span style={{ color: 'var(--restavo-muted)' }}>
                    Хотите такой же конструктор в своём меню?
                  </span>
                  <button
                    type="button"
                    onClick={onSelectPlan}
                    className="inline-flex items-center gap-1 font-bold bg-transparent border-0 p-0 cursor-pointer whitespace-nowrap shrink-0 hover:underline"
                    style={{ color: 'var(--restavo-primary)' }}
                  >
                    <span>Подключить</span>
                    <ArrowRightBoldDuotoneIcon size={14} />
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

/* ============================================================================
   2. FORMAT DEMOS SHOWCASE (Redesigned Selector #2 — True Web vs Telegram View)
   ============================================================================ */

interface FormatDemo {
  id: 'sushi' | 'pizza' | 'burger';
  tab: string;
  kicker: string;
  titlePrefix: string;
  titleAccent: string;
  description: string;
  features: string[];
  brandName: string;
  tagline: string;
  deliveryEta: string;
  freeDeliveryFrom: number;
  items: Array<{
    id: string;
    name: string;
    weight: string;
    price: number;
    oldPrice?: number;
    category: 'hits' | 'promo';
    tag?: string;
    image: string;
  }>;
}

const FORMAT_DEMOS: FormatDemo[] = [
  {
    id: 'sushi',
    tab: 'Суши и роллы',
    kicker: 'Веб-витрина и Telegram Mini App',
    titlePrefix: 'Для суши-баров ',
    titleAccent: 'и доставки роллов',
    description:
      'Витрина для высокой конверсии в повторные заказы: быстрый выбор сетов, старые и акционные цены, подбор соусов и заказ в 2 клика прямо в Telegram.',
    features: [
      'Сеты и конструктор роллов',
      'Расчёт зон доставки на карте',
      'Скидка −10% за самовывоз',
      'Единая корзина сайт + Telegram',
    ],
    brandName: 'SAKURA ROLL',
    tagline: 'Роллы · сеты · доставка',
    deliveryEta: '35–45 мин',
    freeDeliveryFrom: 1500,
    items: [
      {
        id: 's1',
        name: 'Сет «Осака Лосось»',
        weight: '680 г · 16 шт',
        price: 1690,
        oldPrice: 1950,
        category: 'promo',
        tag: 'Акция',
        image: '/src/assets/images/demo_sushi_set_1796094767647.jpg',
      },
      {
        id: 's2',
        name: 'Филадельфия Лосось-Авокадо',
        weight: '270 г · 8 шт',
        price: 620,
        category: 'hits',
        tag: 'Хит',
        image: '/src/assets/images/demo_salmon_roll_closeup_1796149539537.jpg',
      },
    ],
  },
  {
    id: 'pizza',
    tab: 'Пиццерии',
    kicker: 'Высокий средний чек и комбо',
    titlePrefix: 'Для пиццерий ',
    titleAccent: 'и итальянских тратторий',
    description:
      'Удобное меню с выбором диаметра, типа теста, сырного борта и комбо-наборов. Гость оформляет заказ без звонка и получает статус готовности в мессенджере.',
    features: [
      'Выбор диаметра 30 / 35 / 40 см',
      'Комбо-наборы с автоскидкой',
      'Оплата СБП и картой РФ',
      'Бонусы, кэшбэк и промокоды',
    ],
    brandName: 'NEAPOL 450°',
    tagline: 'Пицца на дровах · траттория',
    deliveryEta: '30–40 мин',
    freeDeliveryFrom: 1200,
    items: [
      {
        id: 'p1',
        name: 'Маргарита Неаполь',
        weight: '520 г · 33 см',
        price: 690,
        oldPrice: 790,
        category: 'promo',
        tag: '−13%',
        image: '/src/assets/images/demo_neapolitan_pizza_1796094767646.jpg',
      },
      {
        id: 'p2',
        name: 'Комбо «2 пиццы + лимонад»',
        weight: '1 180 г · 2 соуса',
        price: 1590,
        category: 'hits',
        tag: 'Хит',
        image: '/src/assets/images/demo_pizza_combo_set_1796150924208.jpg',
      },
    ],
  },
  {
    id: 'burger',
    tab: 'Бургерные и гриль',
    kicker: 'Быстрый заказ со смартфона',
    titlePrefix: 'Для бургерных ',
    titleAccent: 'и стритфуд-проектов',
    description:
      'Молниеносная витрина для доставки и предзаказа к столу: прожарка котлеты, допы, картофель фри и напитки собираются за пару секунд на любом экране.',
    features: [
      'Выбор степени прожарки',
      'Допродажи фри и соусов',
      'Самовывоз без очереди',
      'Свой сервер и 0% комиссии',
    ],
    brandName: 'BLACK ANGUS LAB',
    tagline: 'Крафтовые бургеры · гриль',
    deliveryEta: '25–35 мин',
    freeDeliveryFrom: 1100,
    items: [
      {
        id: 'b1',
        name: 'Крафт-бургер Black Angus',
        weight: '440 г · с фри',
        price: 590,
        oldPrice: 660,
        category: 'hits',
        tag: 'Хит',
        image: '/src/assets/images/demo_craft_burger_1796094768442.jpg',
      },
      {
        id: 'b2',
        name: 'Гриль-бокс на двоих',
        weight: '1 120 г · 2 бургера и фри',
        price: 1390,
        oldPrice: 1590,
        category: 'promo',
        tag: 'Комбо',
        image: '/src/assets/images/demo_grill_box_burgers_1796150925637.jpg',
      },
    ],
  },
];

export function FormatDemosShowcase({
  brandName = 'RESTAVO',
  allowLandingPurchase = true,
  onSelectPlan,
  onOpenLead,
}: {
  brandName?: string;
  allowLandingPurchase?: boolean;
  onSelectPlan: () => void;
  onOpenLead: () => void;
}) {
  const [activeId, setActiveId] = useState<'sushi' | 'pizza' | 'burger'>('sushi');
  const [surface, setSurface] = useState<'web' | 'mobile'>('web');
  const [orderType, setOrderType] = useState<'delivery' | 'pickup'>('delivery');
  const [menuTab, setMenuTab] = useState<'all' | 'hits' | 'promo'>('all');
  const [cart, setCart] = useState<Record<string, number>>({ s1: 1, p1: 1, b1: 1 });
  const [favorites, setFavorites] = useState<Record<string, boolean>>({});

  const demo = FORMAT_DEMOS.find((d) => d.id === activeId) || FORMAT_DEMOS[0];

  const visibleItems = useMemo(() => {
    if (menuTab === 'all') return demo.items;
    return demo.items.filter((it) => it.category === menuTab);
  }, [demo, menuTab]);

  function updateQty(itemId: string, delta: number) {
    setCart((prev) => {
      const next = Math.max(0, (prev[itemId] || 0) + delta);
      return { ...prev, [itemId]: next };
    });
  }

  function toggleFav(itemId: string) {
    setFavorites((prev) => ({ ...prev, [itemId]: !prev[itemId] }));
  }

  const cartSummary = useMemo(() => {
    let count = 0;
    let sum = 0;
    for (const item of demo.items) {
      const q = cart[item.id] || 0;
      count += q;
      sum += q * item.price;
    }
    const discount = orderType === 'pickup' ? Math.round(sum * 0.1) : 0;
    return { count, sum, total: Math.max(0, sum - discount), discount };
  }, [demo, cart, orderType]);

  return (
    <section
      id="demos"
      className="py-16 lg:py-24 relative overflow-hidden rs-grid-backdrop"
      style={{ backgroundColor: 'var(--restavo-section-bg)' }}
    >
      <div className="max-w-[1220px] mx-auto px-4 sm:px-6 relative z-10">
        <div className="text-center max-w-3xl mx-auto mb-10 sm:mb-12">
          <div className="rs-eyebrow mb-4">
            <span className="rs-eyebrow-dot" />
            <span>Готовые решения</span>
          </div>
          <h2
            className="text-3xl sm:text-4xl lg:text-[48px] font-extrabold leading-[1.06] tracking-tight headline-balance"
            style={{ color: 'var(--restavo-heading)' }}
          >
            Посмотрите {brandName} <span className="rs-gradient-text">в разных форматах</span>
          </h2>
          <p className="text-sm sm:text-base mt-4 max-w-xl mx-auto" style={{ color: 'var(--restavo-muted)' }}>
            У каждой ниши — свой стиль, акценты и сценарий заказа. Переключите формат и проверьте веб-сайт и Telegram Mini App вживую.
          </p>
        </div>

        {/* Niche tabs: Clean 2-col Grid on Mobile, Centered Row on Desktop */}
        <div className="flex justify-center mb-7 sm:mb-8">
          <div className="grid grid-cols-2 sm:inline-flex gap-2 w-full sm:w-auto">
            {FORMAT_DEMOS.map((d, idx) => {
              const active = d.id === activeId;
              return (
                <button
                  key={d.id}
                  type="button"
                  onClick={() => {
                    setActiveId(d.id);
                    setMenuTab('all');
                  }}
                  className={`min-h-[44px] px-4 sm:px-5 py-2.5 rounded-xl text-xs sm:text-sm font-semibold cursor-pointer transition-all text-center leading-snug ${
                    idx === 2 ? 'col-span-2 sm:col-span-1' : ''
                  }`}
                  style={{
                    backgroundColor: active ? 'var(--restavo-primary)' : 'var(--restavo-card-bg)',
                    color: active ? '#FFFFFF' : 'var(--restavo-body)',
                    border: `1px solid ${active ? 'var(--restavo-primary)' : 'var(--restavo-border)'}`,
                  }}
                >
                  {d.tab}
                </button>
              );
            })}
          </div>
        </div>

        {/* Redesigned Featured Demo Card (CSS selector 2) */}
        <div
          className="rounded-3xl border overflow-hidden grid grid-cols-1 lg:grid-cols-12 items-stretch"
          style={{
            borderColor: 'var(--restavo-border)',
            backgroundColor: 'var(--restavo-card-bg)',
          }}
        >
          {/* Left 5 Cols: Conversion Copy & Deliverables */}
          <div
            className="lg:col-span-5 p-5 sm:p-8 lg:p-10 flex flex-col justify-between gap-6 sm:gap-7 border-b lg:border-b-0 lg:border-r min-w-0"
            style={{ borderColor: 'var(--restavo-border)' }}
          >
            <div className="space-y-4 sm:space-y-5">
              <div className="text-xs font-semibold" style={{ color: 'var(--restavo-primary)' }}>
                {demo.kicker}
              </div>

              <h3
                className="text-2xl sm:text-3xl font-extrabold leading-[1.12] tracking-tight headline-balance"
                style={{ color: 'var(--restavo-heading)' }}
              >
                {demo.titlePrefix}
                <span className="rs-gradient-text">{demo.titleAccent}</span>
              </h3>

              <p className="text-sm sm:text-[15px] leading-relaxed m-0" style={{ color: 'var(--restavo-muted)' }}>
                {demo.description}
              </p>

              <ul
                className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-1 gap-2.5 list-none p-0 m-0 pt-4 border-t"
                style={{ borderColor: 'var(--restavo-border)' }}
              >
                {demo.features.map((feat) => (
                  <li
                    key={feat}
                    className="flex items-center gap-2.5 text-sm font-medium"
                    style={{ color: 'var(--restavo-body)' }}
                  >
                    <ShieldCheckBoldDuotoneIcon size={18} color="var(--restavo-primary)" className="shrink-0" />
                    <span>{feat}</span>
                  </li>
                ))}
              </ul>
            </div>

            <div className="space-y-3">
              <div
                className="flex flex-wrap items-center justify-between gap-2 text-xs py-2.5 border-y"
                style={{ borderColor: 'var(--restavo-border)', color: 'var(--restavo-muted)' }}
              >
                <span>Комиссия с заказов: <strong style={{ color: 'var(--restavo-heading)' }}>0%</strong></span>
                <span>Запуск: <strong style={{ color: 'var(--restavo-heading)' }}>3–5 дней</strong></span>
              </div>

              <div className="flex flex-col sm:flex-row lg:flex-col xl:flex-row gap-2.5 pt-1">
                <button
                  type="button"
                  onClick={allowLandingPurchase ? onSelectPlan : onOpenLead}
                  className="rs-btn-glow flex-1 px-4 sm:px-5 py-3.5 text-sm inline-flex items-center justify-center gap-2 cursor-pointer text-center leading-snug"
                >
                  <span>{allowLandingPurchase ? 'Запустить такой сайт' : 'Обсудить запуск'}</span>
                  <ArrowRightBoldDuotoneIcon size={17} className="shrink-0" />
                </button>
                <button
                  type="button"
                  onClick={onOpenLead}
                  className="rs-btn-ghost px-4 sm:px-5 py-3.5 text-sm cursor-pointer text-center leading-snug"
                >
                  Демо под моё меню
                </button>
              </div>
            </div>
          </div>

          {/* Right 7 Cols: Adaptive Web Storefront vs Telegram Mini App */}
          <div
            className="lg:col-span-7 p-4 sm:p-7 lg:p-8 flex flex-col justify-between gap-4 sm:gap-5 min-w-0"
            style={{
              backgroundColor: 'color-mix(in srgb, var(--restavo-page-bg) 72%, var(--restavo-section-bg))',
            }}
          >
            {/* Preview Controls Bar: Web vs Telegram Mini + Delivery vs Pickup */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 sm:gap-3">
              <div
                className="grid grid-cols-2 p-1 rounded-xl border w-full sm:w-auto"
                style={{ borderColor: 'var(--restavo-border)', backgroundColor: 'var(--restavo-card-bg)' }}
              >
                <button
                  type="button"
                  onClick={() => setSurface('web')}
                  className="min-h-[38px] px-2.5 sm:px-3.5 py-2 rounded-lg text-xs font-semibold inline-flex items-center justify-center gap-1.5 border-0 cursor-pointer transition-colors leading-tight"
                  style={{
                    backgroundColor: surface === 'web' ? 'var(--restavo-primary)' : 'transparent',
                    color: surface === 'web' ? '#FFFFFF' : 'var(--restavo-body)',
                  }}
                >
                  <MonitorBoldDuotoneIcon size={15} className="shrink-0" />
                  <span className="truncate">{brandName} Site</span>
                </button>
                <button
                  type="button"
                  onClick={() => setSurface('mobile')}
                  className="min-h-[38px] px-2.5 sm:px-3.5 py-2 rounded-lg text-xs font-semibold inline-flex items-center justify-center gap-1.5 border-0 cursor-pointer transition-colors leading-tight"
                  style={{
                    backgroundColor: surface === 'mobile' ? 'var(--restavo-primary)' : 'transparent',
                    color: surface === 'mobile' ? '#FFFFFF' : 'var(--restavo-body)',
                  }}
                >
                  <Smartphone2BoldDuotoneIcon size={15} className="shrink-0" />
                  <span className="truncate">Telegram Mini</span>
                </button>
              </div>

              <div
                className="grid grid-cols-2 p-1 rounded-xl border w-full sm:w-auto"
                style={{ borderColor: 'var(--restavo-border)', backgroundColor: 'var(--restavo-card-bg)' }}
              >
                {(['delivery', 'pickup'] as const).map((mode) => (
                  <button
                    key={mode}
                    type="button"
                    onClick={() => setOrderType(mode)}
                    className="min-h-[38px] px-2.5 sm:px-3 py-2 rounded-lg text-xs font-semibold border-0 cursor-pointer transition-colors text-center leading-tight"
                    style={{
                      backgroundColor: orderType === mode ? 'var(--restavo-primary)' : 'transparent',
                      color: orderType === mode ? '#FFFFFF' : 'var(--restavo-muted)',
                    }}
                  >
                    {mode === 'delivery' ? 'Доставка' : 'Самовывоз −10%'}
                  </button>
                ))}
              </div>
            </div>

            {/* Interactive Frame (adapts structure between Web Storefront & Mobile Telegram Mini App) */}
            <div className="flex justify-center flex-1 items-center min-w-0">
              <div
                className={`w-full transition-all duration-300 border overflow-hidden ${
                  surface === 'mobile' ? 'max-w-[360px] rounded-[28px]' : 'rounded-2xl'
                }`}
                style={{
                  borderColor: 'var(--restavo-border)',
                  backgroundColor: 'var(--restavo-card-bg)',
                }}
              >
                {/* Storefront Header */}
                <div
                  className="px-3.5 sm:px-4 py-3 border-b flex flex-wrap items-center justify-between gap-2.5"
                  style={{ borderColor: 'var(--restavo-border)', backgroundColor: 'var(--restavo-page-bg)' }}
                >
                  <div className="min-w-0 flex-1">
                    <div className="text-xs sm:text-sm font-extrabold tracking-wide truncate" style={{ color: 'var(--restavo-heading)' }}>
                      {demo.brandName}
                    </div>
                    <div className="text-[11px] truncate" style={{ color: 'var(--restavo-muted)' }}>
                      {surface === 'mobile' ? 'Telegram Mini App' : demo.tagline} · {demo.deliveryEta}
                    </div>
                  </div>

                  {/* Category Filter Pills — Accessible on both Mobile & Desktop */}
                  {surface === 'web' && (
                    <div className="flex items-center gap-1 shrink-0">
                      {([
                        { id: 'all', label: 'Все' },
                        { id: 'hits', label: 'Хиты' },
                        { id: 'promo', label: 'Акции' },
                      ] as const).map((t) => (
                        <button
                          key={t.id}
                          type="button"
                          onClick={() => setMenuTab(t.id)}
                          className="px-2.5 py-1 rounded-lg text-[11px] font-semibold border-0 cursor-pointer transition-colors whitespace-nowrap"
                          style={{
                            backgroundColor:
                              menuTab === t.id
                                ? 'color-mix(in srgb, var(--restavo-primary) 15%, transparent)'
                                : 'transparent',
                            color: menuTab === t.id ? 'var(--restavo-primary)' : 'var(--restavo-muted)',
                          }}
                        >
                          {t.label}
                        </button>
                      ))}
                    </div>
                  )}
                </div>

                {/* Menu Items Grid (2-col on Web, compact vertical list on Telegram Mini) */}
                <div
                  className={`p-3.5 sm:p-4 ${
                    surface === 'web' ? 'grid grid-cols-1 sm:grid-cols-2 gap-3.5' : 'space-y-3'
                  }`}
                >
                  {visibleItems.map((item) => {
                    const qty = cart[item.id] || 0;
                    const fav = Boolean(favorites[item.id]);

                    if (surface === 'web') {
                      return (
                        <div
                          key={item.id}
                          className="rounded-xl border overflow-hidden flex flex-col justify-between"
                          style={{ borderColor: 'var(--restavo-border)', backgroundColor: 'var(--restavo-page-bg)' }}
                        >
                          <div>
                            <div className="relative aspect-[16/10] overflow-hidden">
                              <DishPhoto
                                src={item.image}
                                alt={item.name}
                                className="w-full h-full object-cover block"
                              />
                              {item.tag && (
                                <span
                                  className="absolute top-2 left-2 px-2 py-0.5 rounded-md text-[10px] font-bold"
                                  style={{ backgroundColor: 'rgba(15,12,26,0.78)', color: '#FFFFFF' }}
                                >
                                  {item.tag}
                                </span>
                              )}
                              <button
                                type="button"
                                onClick={() => toggleFav(item.id)}
                                aria-label="Добавить в избранное"
                                className="absolute top-2 right-2 w-7 h-7 rounded-full border-0 flex items-center justify-center cursor-pointer transition-transform active:scale-95"
                                style={{
                                  backgroundColor: 'rgba(15,12,26,0.68)',
                                  color: fav ? '#F43F5E' : '#FFFFFF',
                                }}
                              >
                                <HeartBoldDuotoneIcon size={14} />
                              </button>
                            </div>
                            <div className="p-3 pb-1.5">
                              <div className="text-xs sm:text-sm font-bold leading-snug truncate" style={{ color: 'var(--restavo-heading)' }}>
                                {item.name}
                              </div>
                              <div className="text-[11px] mt-0.5" style={{ color: 'var(--restavo-muted)' }}>
                                {item.weight}
                              </div>
                            </div>
                          </div>

                          <div className="px-3 pb-3 pt-2 flex items-center justify-between gap-2">
                            <div className="flex items-baseline gap-1.5 min-w-0">
                              <span className="font-mono-num text-sm font-extrabold" style={{ color: 'var(--restavo-heading)' }}>
                                {formatRub(item.price)}
                              </span>
                              {item.oldPrice && (
                                <span className="font-mono-num text-[11px] line-through opacity-55" style={{ color: 'var(--restavo-muted)' }}>
                                  {formatRub(item.oldPrice)}
                                </span>
                              )}
                            </div>

                            <div className="inline-flex items-center gap-1 shrink-0">
                              <button
                                type="button"
                                onClick={() => updateQty(item.id, -1)}
                                className="w-7 h-7 rounded-lg border text-xs font-bold cursor-pointer flex items-center justify-center"
                                style={{ borderColor: 'var(--restavo-border)', backgroundColor: 'var(--restavo-card-bg)', color: 'var(--restavo-heading)' }}
                              >
                                −
                              </button>
                              <span className="font-mono-num text-xs font-bold w-5 text-center" style={{ color: 'var(--restavo-heading)' }}>
                                {qty}
                              </span>
                              <button
                                type="button"
                                onClick={() => updateQty(item.id, 1)}
                                className="w-7 h-7 rounded-lg border-0 text-xs font-bold cursor-pointer flex items-center justify-center"
                                style={{ backgroundColor: 'var(--restavo-primary)', color: '#FFFFFF' }}
                              >
                                +
                              </button>
                            </div>
                          </div>
                        </div>
                      );
                    }

                    return (
                      <div
                        key={item.id}
                        className="p-2.5 rounded-2xl border flex items-center gap-3"
                        style={{ borderColor: 'var(--restavo-border)', backgroundColor: 'var(--restavo-page-bg)' }}
                      >
                        <DishPhoto
                          src={item.image}
                          alt={item.name}
                          className="w-16 h-16 rounded-xl object-cover shrink-0 block"
                        />
                        <div className="flex-1 min-w-0">
                          <div className="text-xs font-bold truncate" style={{ color: 'var(--restavo-heading)' }}>
                            {item.name}
                          </div>
                          <div className="text-[11px] mt-0.5" style={{ color: 'var(--restavo-muted)' }}>
                            {item.weight}
                          </div>
                          <div className="flex items-center justify-between mt-2">
                            <span className="font-mono-num text-xs font-extrabold" style={{ color: 'var(--restavo-heading)' }}>
                              {formatRub(item.price)}
                            </span>
                            <div className="inline-flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => updateQty(item.id, -1)}
                                className="w-7 h-7 rounded-lg border text-xs font-bold cursor-pointer flex items-center justify-center"
                                style={{ borderColor: 'var(--restavo-border)', backgroundColor: 'var(--restavo-card-bg)', color: 'var(--restavo-heading)' }}
                              >
                                −
                              </button>
                              <span className="font-mono-num text-xs font-bold w-4 text-center" style={{ color: 'var(--restavo-heading)' }}>
                                {qty}
                              </span>
                              <button
                                type="button"
                                onClick={() => updateQty(item.id, 1)}
                                className="w-7 h-7 rounded-lg border-0 text-xs font-bold cursor-pointer flex items-center justify-center"
                                style={{ backgroundColor: 'var(--restavo-primary)', color: '#FFFFFF' }}
                              >
                                +
                              </button>
                            </div>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>

                {/* Checkout Action Bar inside Preview (Zero Overflow on Mobile & Mini App) */}
                <div className="px-3.5 sm:px-4 pb-3.5 sm:pb-4 space-y-2">
                  {cartSummary.discount > 0 && (
                    <div
                      className="flex items-center justify-between gap-2 px-1 text-[11px] font-medium"
                      style={{ color: 'var(--restavo-muted)' }}
                    >
                      <span>Скидка за самовывоз (−10%)</span>
                      <span className="font-mono-num font-bold shrink-0" style={{ color: '#22C55E' }}>
                        −{formatRub(cartSummary.discount)}
                      </span>
                    </div>
                  )}
                  <button
                    type="button"
                    onClick={onSelectPlan}
                    className="rs-btn-glow w-full px-3.5 sm:px-4 py-3 text-xs sm:text-sm flex items-center justify-between gap-2.5 cursor-pointer"
                  >
                    <span className="inline-flex items-center gap-2 min-w-0">
                      <Cart3BoldDuotoneIcon size={16} className="shrink-0" />
                      <span className="truncate">Оформить заказ ({cartSummary.count})</span>
                    </span>
                    <span className="font-mono-num font-extrabold whitespace-nowrap shrink-0">
                      {formatRub(cartSummary.total)}
                    </span>
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

/* ============================================================================
   3. DELIVERY & AGGREGATOR SAVINGS CALCULATOR (Mobile-First, Zero Overflow)
   ============================================================================ */

export function AggregatorSavingsCalculator({
  brandName = 'RESTAVO',
  allowLandingPurchase = true,
  basePlanMonthlyPrice,
  miniMonthlyPrice,
  onSelectPlan,
}: {
  brandName?: string;
  allowLandingPurchase?: boolean;
  basePlanMonthlyPrice: number;
  miniMonthlyPrice: number;
  onSelectPlan: () => void;
}) {
  const [monthlyTurnover, setMonthlyTurnover] = useState(900000);
  const [commissionPct, setCommissionPct] = useState(28);
  const [includeMini, setIncludeMini] = useState(true);

  const calc = useMemo(() => {
    const aggregatorFee = Math.round((monthlyTurnover * commissionPct) / 100);
    const restavoCost = basePlanMonthlyPrice + (includeMini ? miniMonthlyPrice : 0);
    const monthlySavings = Math.max(0, aggregatorFee - restavoCost);
    const yearlySavings = monthlySavings * 12;
    const savedPct = aggregatorFee > 0 ? Math.min(99, Math.round((monthlySavings / aggregatorFee) * 100)) : 0;
    return { aggregatorFee, restavoCost, monthlySavings, yearlySavings, savedPct };
  }, [monthlyTurnover, commissionPct, includeMini, basePlanMonthlyPrice, miniMonthlyPrice]);

  return (
    <section
      id="savings"
      className="py-14 sm:py-16 lg:py-20"
      style={{ backgroundColor: 'var(--restavo-page-bg)' }}
    >
      <div className="max-w-[1220px] mx-auto px-4 sm:px-6">
        <div className="rs-glass-static p-4 sm:p-8 lg:p-12 grid grid-cols-1 lg:grid-cols-12 gap-6 sm:gap-8 lg:gap-10 items-center">
          <div className="lg:col-span-7 space-y-5 sm:space-y-6 min-w-0">
            <div className="rs-eyebrow">
              <CalculatorBoldDuotoneIcon size={16} className="shrink-0" />
              <span>Экономия на агрегаторах</span>
            </div>

            <h2
              className="text-2xl sm:text-3xl lg:text-[40px] font-extrabold leading-[1.12] headline-balance"
              style={{ color: 'var(--restavo-heading)' }}
            >
              До <span className="rs-gradient-text">{calc.savedPct}% экономии</span> на комиссиях агрегаторов с первого месяца
            </h2>

            <p className="text-sm sm:text-base leading-relaxed m-0" style={{ color: 'var(--restavo-muted)' }}>
              Вместо 25–35% с каждого заказа вы платите фиксированную подписку {brandName}. Подключите Яндекс Доставку или своих курьеров — вся клиентская база остаётся у вас.
            </p>

            <div className="space-y-5 pt-1">
              <div>
                <div className="flex items-center justify-between gap-2 text-xs sm:text-sm mb-2">
                  <span style={{ color: 'var(--restavo-muted)' }}>Оборот доставки в месяц</span>
                  <span className="font-mono-num font-extrabold text-sm sm:text-base shrink-0" style={{ color: 'var(--restavo-heading)' }}>
                    {formatRub(monthlyTurnover)}
                  </span>
                </div>
                <Slider
                  min={150000}
                  max={4000000}
                  step={50000}
                  value={monthlyTurnover}
                  onChange={setMonthlyTurnover}
                  color="brand"
                  label={(v) => formatRub(v)}
                />
              </div>

              <div>
                <div className="flex items-center justify-between gap-2 text-xs sm:text-sm mb-2">
                  <span style={{ color: 'var(--restavo-muted)' }}>Комиссия агрегатора</span>
                  <span className="font-mono-num font-extrabold text-sm sm:text-base shrink-0" style={{ color: 'var(--restavo-heading)' }}>
                    {commissionPct}%
                  </span>
                </div>
                <Slider
                  min={15}
                  max={35}
                  step={1}
                  value={commissionPct}
                  onChange={setCommissionPct}
                  color="brand"
                  label={(v) => `${v}%`}
                />
              </div>

              {/* Crisp Tactile Toggle Row — Fixed Switch Track, Clean Label Wrapping, Zero Collision */}
              <button
                type="button"
                role="switch"
                aria-checked={includeMini}
                onClick={() => setIncludeMini((v) => !v)}
                className="w-full p-3.5 rounded-2xl border flex items-center justify-between gap-3.5 text-left cursor-pointer transition-colors"
                style={{
                  borderColor: includeMini
                    ? 'color-mix(in srgb, var(--restavo-primary) 55%, var(--restavo-border))'
                    : 'var(--restavo-border)',
                  backgroundColor: includeMini
                    ? 'color-mix(in srgb, var(--restavo-primary) 8%, var(--restavo-page-bg))'
                    : 'var(--restavo-page-bg)',
                }}
              >
                <div className="min-w-0 flex-1">
                  <div className="text-xs sm:text-sm font-bold leading-snug" style={{ color: 'var(--restavo-heading)' }}>
                    Включить {brandName} Mini
                  </div>
                  <div className="text-[11px] sm:text-xs mt-0.5 leading-snug" style={{ color: 'var(--restavo-muted)' }}>
                    Telegram Mini App · <span className="font-mono-num">+{formatRub(miniMonthlyPrice)}/мес</span>
                  </div>
                </div>
                <span
                  aria-hidden="true"
                  className="relative inline-flex items-center w-11 h-6 rounded-full shrink-0 transition-colors p-0.5"
                  style={{
                    backgroundColor: includeMini ? 'var(--restavo-primary)' : 'var(--restavo-border)',
                  }}
                >
                  <span
                    className="w-5 h-5 rounded-full bg-white shadow-sm transition-transform duration-200"
                    style={{
                      transform: includeMini ? 'translateX(20px)' : 'translateX(0px)',
                    }}
                  />
                </span>
              </button>
            </div>
          </div>

          <div className="lg:col-span-5 min-w-0">
            <div
              className="rounded-3xl p-4 sm:p-7 border space-y-5"
              style={{
                borderColor: 'color-mix(in srgb, var(--restavo-primary) 55%, var(--restavo-border))',
                background:
                  'radial-gradient(circle at 50% 0%, color-mix(in srgb, var(--restavo-primary) 24%, transparent), transparent 55%), var(--restavo-page-bg)',
              }}
            >
              <div className="grid grid-cols-2 gap-3 pb-4 border-b" style={{ borderColor: 'var(--restavo-border)' }}>
                <div className="min-w-0">
                  <div className="text-[11px] sm:text-xs leading-tight" style={{ color: 'var(--restavo-muted)' }}>
                    Комиссия агрегаторам
                  </div>
                  <div className="text-sm sm:text-lg font-bold font-mono-num line-through opacity-85 mt-1 break-words" style={{ color: '#F87171' }}>
                    {formatRub(calc.aggregatorFee)}/мес
                  </div>
                </div>
                <div className="text-right min-w-0">
                  <div className="text-[11px] sm:text-xs leading-tight" style={{ color: 'var(--restavo-muted)' }}>
                    Подписка {brandName}
                  </div>
                  <div className="text-sm sm:text-lg font-bold font-mono-num mt-1 break-words" style={{ color: 'var(--restavo-heading)' }}>
                    {formatRub(calc.restavoCost)}/мес
                  </div>
                </div>
              </div>

              <div className="min-w-0">
                <div className="text-[11px] sm:text-xs font-semibold uppercase tracking-wider mb-1" style={{ color: 'var(--restavo-accent)' }}>
                  Ваша экономия в месяц
                </div>
                <div className="text-2xl sm:text-4xl font-extrabold font-mono-num leading-tight break-words" style={{ color: 'var(--restavo-heading)' }}>
                  +{formatRub(calc.monthlySavings)}
                </div>
                <div className="text-xs sm:text-sm mt-2 leading-snug" style={{ color: 'var(--restavo-muted)' }}>
                  За год останется в бизнесе:{' '}
                  <strong className="font-mono-num whitespace-nowrap" style={{ color: '#22C55E' }}>
                    {formatRub(calc.yearlySavings)}
                  </strong>
                </div>
              </div>

              <button
                type="button"
                onClick={onSelectPlan}
                className="rs-btn-glow w-full py-3.5 px-4 text-xs sm:text-sm inline-flex items-center justify-center gap-2 cursor-pointer text-center leading-snug"
              >
                <Rocket2BoldDuotoneIcon size={17} className="shrink-0" />
                <span>{allowLandingPurchase ? 'Перевести заказы на свой сайт' : 'Обсудить условия запуска'}</span>
              </button>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
