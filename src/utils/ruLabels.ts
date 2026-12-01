// Unified Russian labels for all platform statuses, roles, providers, channels, and logs

export function translateSubscriptionStatus(status?: string | null): string {
  switch (status) {
    case 'active':
      return 'Активна';
    case 'pending':
      return 'Ожидает оплаты';
    case 'trial':
      return 'Пробный период';
    case 'grace_period':
      return 'Льготный период';
    case 'frozen':
      return 'Заморожена';
    case 'suspended':
      return 'Приостановлена';
    case 'archived':
      return 'В архиве';
    default:
      return status || 'Не указан';
  }
}

export function translateSiteSystemStatus(status?: string | null): string {
  switch (status) {
    case 'pending_payment':
      return 'Ожидает оплаты';
    case 'active':
      return 'Работает';
    case 'grace_period':
      return 'Льготный период';
    case 'restricted':
      return 'Ограничен';
    case 'suspended':
      return 'Приостановлен';
    case 'maintenance':
      return 'Техобслуживание';
    case 'archived':
      return 'В архиве';
    default:
      return status || 'Не указан';
  }
}

export function translateEnforcementMode(mode?: string | null): string {
  switch (mode) {
    case 'notify_only':
      return 'Только уведомление';
    case 'grace_period':
      return 'Льготный период';
    case 'owner_banner':
      return 'Баннер владельцу';
    case 'orders_disabled':
      return 'Приём заказов отключён';
    case 'addon_disabled':
      return 'Доп. модуль отключён';
    case 'suspended':
      return 'Витрина остановлена';
    default:
      return mode || 'По умолчанию';
  }
}

export function translateOnboardingStatus(status?: string | null): string {
  switch (status) {
    case 'draft':
      return 'Черновик';
    case 'submitted':
      return 'Отправлена на проверку';
    case 'revision_requested':
      return 'Требуются уточнения';
    case 'approved':
      return 'Принята';
    default:
      return status || 'Черновик';
  }
}

export function translatePaymentStatus(status?: string | null): string {
  switch (status) {
    case 'pending':
      return 'Ожидает оплаты';
    case 'succeeded':
      return 'Оплачен';
    case 'failed':
      return 'Ошибка оплаты';
    case 'refunded':
      return 'Возврат';
    case 'partially_refunded':
      return 'Частичный возврат';
    default:
      return status || 'Неизвестно';
  }
}

export function translateProviderName(provider?: string | null): string {
  switch (provider) {
    case 'yookassa':
      return 'ЮKassa';
    case 'tbank':
      return 'Т-Банк';
    case 'invoice':
      return 'Безналичный счёт';
    case 'tribute':
      return 'Tribute';
    case 'lava':
      return 'Lava';
    case 'platega':
      return 'Platega';
    case 'telegram':
      return 'Telegram Bot API';
    case 'manual':
      return 'Вручную';
    default:
      return provider || 'Не указан';
  }
}

export function translateConnectivityStatus(status?: string | null): string {
  switch (status) {
    case 'online':
      return 'В сети';
    case 'offline':
      return 'Не в сети';
    case 'degraded':
      return 'Сбой связи';
    case 'suspended_unpaid':
      return 'Приостановлен';
    default:
      return status || 'Ожидает';
  }
}

export function translateBackupStatus(status?: string | null): string {
  switch (status) {
    case 'ok':
      return 'Выполнен';
    case 'pending':
      return 'Ожидает';
    case 'failed':
      return 'Ошибка';
    default:
      return status || '—';
  }
}

export function translateTicketStatus(status?: string | null): string {
  switch (status) {
    case 'open':
      return 'Открыт';
    case 'in_progress':
      return 'В работе';
    case 'waiting_client':
      return 'Ждёт клиента';
    case 'resolved':
      return 'Решён';
    case 'closed':
      return 'Закрыт';
    default:
      return status || 'Открыт';
  }
}

export function translateRole(role?: string | null): string {
  switch (role) {
    case 'super_admin':
      return 'Суперадминистратор';
    case 'admin':
      return 'Администратор';
    case 'manager':
      return 'Менеджер';
    case 'customer':
      return 'Клиент';
    default:
      return role || 'Пользователь';
  }
}

export function translateRecipientType(type?: string | null): string {
  switch (type) {
    case 'client':
      return 'Клиент';
    case 'admin_group':
      return 'Группа администраторов';
    case 'manager':
      return 'Менеджер';
    case 'all':
      return 'Все пользователи';
    default:
      return type || 'Клиент';
  }
}

export function translateChannel(channel?: string | null): string {
  switch (channel) {
    case 'telegram':
      return 'Telegram';
    case 'email':
      return 'Email';
    case 'in_app':
      return 'В кабинете';
    case 'web_push':
      return 'Web Push';
    default:
      return channel || 'В кабинете';
  }
}

export function translateProductStatus(status?: string | null): string {
  switch (status) {
    case 'active':
      return 'Активен (в продаже)';
    case 'in_development':
      return 'В разработке';
    case 'sale_disabled':
      return 'Продажа отключена';
    case 'hidden':
      return 'Скрыт с лендинга';
    default:
      return status || 'Активен';
  }
}

export function translateLogLevel(level?: string | null): string {
  switch (level) {
    case 'fatal':
      return 'Критическая';
    case 'error':
      return 'Ошибка';
    case 'warn':
      return 'Предупреждение';
    case 'audit':
      return 'Действие';
    case 'info':
      return 'Событие';
    default:
      return 'Событие';
  }
}

export function translateLogSource(source?: string | null): string {
  switch (source) {
    case 'backend':
      return 'API / Сервер';
    case 'frontend':
      return 'Сайт';
    case 'auth':
      return 'Авторизация';
    case 'payment':
      return 'Платежи';
    case 'instance':
      return 'Серверы';
    case 'integration':
      return 'Интеграции';
    case 'audit':
      return 'Аудит';
    default:
      return source || 'Система';
  }
}

export function translateAuditAction(action?: string | null): string {
  const map: Record<string, string> = {
    admin_user_created: 'Создан пользователь',
    admin_user_updated: 'Обновлён пользователь',
    subscription_assigned_manually: 'Назначена персональная подписка',
    subscription_updated: 'Обновлена подписка',
    site_updated: 'Обновлён сайт клиента',
    order_created: 'Создан заказ',
    payment_confirmed: 'Подтверждена оплата',
    payment_refunded: 'Оформлен возврат платежа',
    expense_created: 'Добавлен расход',
    finance_entry_created: 'Добавлена финансовая операция',
    finance_entry_deleted: 'Удалена финансовая операция',
    finance_category_created: 'Создана финансовая категория',
    finance_category_deleted: 'Удалена финансовая категория',
    product_created: 'Создан продукт',
    product_updated: 'Обновлён продукт',
    product_deleted: 'Удалён продукт',
    plan_created: 'Создан тариф',
    plan_updated: 'Обновлён тариф',
    plan_deleted: 'Удалён тариф',
    promocode_created: 'Создан промокод',
    lead_updated: 'Обновлена заявка CRM',
    cms_published: 'Опубликованы изменения лендинга',
    cms_rollback: 'Восстановлена версия лендинга',
    theme_updated: 'Обновлена тема оформления',
    theme_rollback: 'Восстановлена версия темы',
    notification_template_created: 'Создано системное уведомление',
    notification_template_updated: 'Обновлено системное уведомление',
    notification_template_deleted: 'Удалено системное уведомление',
    notification_test_sent: 'Отправлено тестовое уведомление',
    broadcast_sent: 'Отправлена рассылка пользователям',
    integration_created: 'Добавлена интеграция',
    integration_updated: 'Обновлена интеграция',
    integration_deleted: 'Удалена интеграция',
    integration_tested: 'Проверена интеграция',
    setting_updated: 'Изменена настройка платформы',
    domains_updated: 'Обновлены домены и поддомены',
    error_logs_cleared: 'Очищен журнал ошибок',
    enrollment_token_created: 'Создан токен привязки VPS',
    instance_registered: 'Зарегистрирован сервер клиента',
  };
  return (action && map[action]) || action || 'Операция системы';
}

// Safely render an SVG string as an isolated data URI inside an <img> tag (prevents any script execution)
export function sanitizeSvgMarkup(raw: string): string {
  let s = String(raw || '').trim();
  if (!s.toLowerCase().includes('<svg')) return '';
  // Remove scripts, foreignObjects, iframes, and inline event handlers
  s = s
    .replace(/<script[\s\S]*?>[\s\S]*?<\/script>/gi, '')
    .replace(/<foreignObject[\s\S]*?>[\s\S]*?<\/foreignObject>/gi, '')
    .replace(/<iframe[\s\S]*?>[\s\S]*?<\/iframe>/gi, '')
    .replace(/\son[a-z]+\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)/gi, '')
    .replace(/javascript\s*:/gi, '');
  if (!s.toLowerCase().includes('xmlns=')) {
    s = s.replace(/<svg/i, '<svg xmlns="http://www.w3.org/2000/svg"');
  }
  return s;
}

export function svgToSafeDataUri(rawSvg: string, colorMode: 'light' | 'dark'): string {
  const clean = sanitizeSvgMarkup(rawSvg);
  if (!clean) return '';
  const ink = colorMode === 'dark' ? '#E7E2F7' : '#1E1B4B';
  const themed = clean.replace(/currentColor/g, ink);
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(themed)}`;
}
