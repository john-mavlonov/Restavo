import React, { useMemo, useState } from 'react';
import {
  Button,
  Modal,
  NumberInput,
  PasswordInput,
  SegmentedControl,
  Select,
  Stack,
  Switch,
  TextInput,
  Textarea,
} from '@mantine/core';
import { notifications } from '@mantine/notifications';
import {
  AddCircleBoldDuotoneIcon,
  BoltCircleBoldDuotoneIcon,
  CardTransferBoldDuotoneIcon,
  CheckCircleBoldDuotoneIcon,
  DangerCircleBoldDuotoneIcon,
  SendSquareBoldDuotoneIcon,
  SettingsMinimalisticBoldDuotoneIcon,
  TrashBinMinimalisticBoldDuotoneIcon,
  Tuning2BoldDuotoneIcon,
} from '@solar-icons/react';
import { apiRequest, formatRuDate } from '../../api';

export interface IntegrationItem {
  id: number;
  code: string;
  name: string;
  category: 'messaging' | 'payment' | 'crm' | 'analytics' | 'webhook';
  provider_type: string;
  description: string;
  is_enabled: boolean;
  is_builtin: boolean;
  config: Record<string, any>;
  secretMeta: Record<string, { configured: boolean; masked: string }>;
  last_test_status: 'untested' | 'ok' | 'error';
  last_test_message: string;
  last_tested_at: string | null;
}

interface IntegrationsTabProps {
  integrations: IntegrationItem[];
  onRefresh: () => Promise<void>;
}

const CATEGORY_LABELS: Record<string, string> = {
  all: 'Все интеграции',
  messaging: 'Боты и мессенджеры',
  payment: 'Платёжные шлюзы',
  custom: 'Вебхуки и прочие',
};

function getProviderCategoryLabel(cat: string): string {
  switch (cat) {
    case 'messaging':
      return 'Мессенджер / Бот';
    case 'payment':
      return 'Оплата';
    case 'crm':
      return 'CRM';
    case 'analytics':
      return 'Аналитика';
    case 'webhook':
      return 'Вебхук';
    default:
      return 'Интеграция';
  }
}

export function IntegrationsTab({ integrations, onRefresh }: IntegrationsTabProps) {
  const [filterCat, setFilterCat] = useState<string>('all');
  const [busyId, setBusyId] = useState<number | null>(null);
  const [testingId, setTestingId] = useState<number | null>(null);

  // Edit integration modal
  const [editing, setEditing] = useState<IntegrationItem | null>(null);
  const [editName, setEditName] = useState('');
  const [editDesc, setEditDesc] = useState('');
  const [editEnabled, setEditEnabled] = useState(true);
  const [editConfig, setEditConfig] = useState<Record<string, any>>({});
  const [editSecrets, setEditSecrets] = useState<Record<string, string>>({});
  const [savingEdit, setSavingEdit] = useState(false);

  // Create custom integration modal
  const [createOpen, setCreateOpen] = useState(false);
  const [creating, setCreating] = useState(false);
  const [newForm, setNewForm] = useState({
    code: '',
    name: '',
    category: 'payment' as 'payment' | 'messaging' | 'webhook' | 'crm' | 'analytics',
    provider_type: 'custom',
    description: '',
    webhookUrl: '',
    feePercent: 2.5,
    minAmount: 100,
    maxAmount: 2000000,
    apiKey: '',
    secretKey: '',
    botToken: '',
    adminChatId: '',
  });

  const filtered = useMemo(() => {
    if (filterCat === 'all') return integrations;
    if (filterCat === 'custom') return integrations.filter((i) => !['messaging', 'payment'].includes(i.category));
    return integrations.filter((i) => i.category === filterCat);
  }, [integrations, filterCat]);

  const stats = useMemo(() => {
    const enabled = integrations.filter((i) => i.is_enabled).length;
    const paymentEnabled = integrations.filter((i) => i.category === 'payment' && i.is_enabled).length;
    const tg = integrations.find((i) => i.provider_type === 'telegram');
    return {
      total: integrations.length,
      enabled,
      paymentEnabled,
      tgOk: Boolean(tg && tg.is_enabled && tg.last_test_status === 'ok'),
    };
  }, [integrations]);

  function openEditModal(item: IntegrationItem) {
    setEditing(item);
    setEditName(item.name);
    setEditDesc(item.description || '');
    setEditEnabled(item.is_enabled);
    setEditConfig({ ...(item.config || {}) });
    setEditSecrets({});
  }

  async function toggleEnabled(item: IntegrationItem, nextVal: boolean) {
    setBusyId(item.id);
    try {
      await apiRequest(`/api/admin/integrations/${item.id}`, {
        method: 'PATCH',
        body: { is_enabled: nextVal },
      });
      notifications.show({
        title: nextVal ? `«${item.name}» включена` : `«${item.name}» отключена`,
        message:
          item.category === 'payment'
            ? 'Список способов оплаты на сайте и в кабинете клиентов обновлён.'
            : 'Статус интеграции обновлён.',
        color: nextVal ? 'green' : 'gray',
      });
      await onRefresh();
    } catch (err: any) {
      notifications.show({ title: 'Ошибка обновления', message: err.message, color: 'red' });
    } finally {
      setBusyId(null);
    }
  }

  async function saveEdit() {
    if (!editing) return;
    setSavingEdit(true);
    try {
      await apiRequest(`/api/admin/integrations/${editing.id}`, {
        method: 'PATCH',
        body: {
          name: editName.trim(),
          description: editDesc.trim(),
          is_enabled: editEnabled,
          config: editConfig,
          secrets: editSecrets,
        },
      });
      notifications.show({
        title: 'Настройки сохранены',
        message: `Параметры интеграции «${editName.trim()}» обновлены. Секретные ключи надёжно хранятся на сервере.`,
        color: 'green',
      });
      setEditing(null);
      await onRefresh();
    } catch (err: any) {
      notifications.show({ title: 'Ошибка сохранения', message: err.message, color: 'red' });
    } finally {
      setSavingEdit(false);
    }
  }

  async function runTest(item: IntegrationItem, sendTestMessage = false) {
    setTestingId(item.id);
    try {
      const res = await apiRequest<{ ok: boolean; message: string }>(`/api/admin/integrations/${item.id}/test`, {
        method: 'POST',
        body: { sendTestMessage },
      });
      notifications.show({
        title: res.ok ? `Проверка «${item.name}» пройдена` : `Проверка «${item.name}» не пройдена`,
        message: res.message,
        color: res.ok ? 'green' : 'orange',
      });
      await onRefresh();
    } catch (err: any) {
      notifications.show({ title: 'Ошибка проверки', message: err.message, color: 'red' });
    } finally {
      setTestingId(null);
    }
  }

  async function deleteIntegration(item: IntegrationItem) {
    setBusyId(item.id);
    try {
      await apiRequest(`/api/admin/integrations/${item.id}`, { method: 'DELETE' });
      notifications.show({ title: 'Интеграция удалена', message: `«${item.name}» удалена из системы.`, color: 'gray' });
      await onRefresh();
    } catch (err: any) {
      notifications.show({ title: 'Ошибка удаления', message: err.message, color: 'red' });
    } finally {
      setBusyId(null);
    }
  }

  async function createIntegration() {
    if (!newForm.code.trim() || !newForm.name.trim()) {
      notifications.show({ title: 'Заполните обязательные поля', message: 'Укажите код и название интеграции.', color: 'yellow' });
      return;
    }
    setCreating(true);
    try {
      const config: Record<string, any> = {};
      const secrets: Record<string, string> = {};
      if (newForm.category === 'payment') {
        config.feePercent = Number(newForm.feePercent) || 0;
        config.minAmount = Number(newForm.minAmount) || 100;
        config.maxAmount = Number(newForm.maxAmount) || 2000000;
      }
      if (newForm.webhookUrl.trim()) config.webhookUrl = newForm.webhookUrl.trim();
      if (newForm.adminChatId.trim()) config.adminChatId = newForm.adminChatId.trim();
      if (newForm.apiKey.trim()) secrets.apiKey = newForm.apiKey.trim();
      if (newForm.secretKey.trim()) secrets.secretKey = newForm.secretKey.trim();
      if (newForm.botToken.trim()) secrets.botToken = newForm.botToken.trim();

      await apiRequest('/api/admin/integrations', {
        method: 'POST',
        body: {
          code: newForm.code.trim().toLowerCase(),
          name: newForm.name.trim(),
          category: newForm.category,
          provider_type: newForm.provider_type,
          description: newForm.description.trim(),
          is_enabled: true,
          config,
          secrets,
        },
      });
      notifications.show({ title: 'Интеграция добавлена', message: `«${newForm.name.trim()}» готова к проверке и работе.`, color: 'green' });
      setCreateOpen(false);
      setNewForm({
        code: '',
        name: '',
        category: 'payment',
        provider_type: 'custom',
        description: '',
        webhookUrl: '',
        feePercent: 2.5,
        minAmount: 100,
        maxAmount: 2000000,
        apiKey: '',
        secretKey: '',
        botToken: '',
        adminChatId: '',
      });
      await onRefresh();
    } catch (err: any) {
      notifications.show({ title: 'Ошибка создания', message: err.message, color: 'red' });
    } finally {
      setCreating(false);
    }
  }

  return (
    <Stack gap="lg">
      {/* KPI Header Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <div className="restavo-surface p-4">
          <div className="text-xs font-medium" style={{ color: 'var(--restavo-muted)' }}>Всего интеграций</div>
          <div className="font-mono-num text-2xl font-extrabold mt-1" style={{ color: 'var(--restavo-heading)' }}>
            {stats.total}
          </div>
          <div className="text-[11px] mt-1" style={{ color: 'var(--restavo-muted)' }}>Включено: {stats.enabled}</div>
        </div>
        <div className="restavo-surface p-4">
          <div className="text-xs font-medium" style={{ color: 'var(--restavo-muted)' }}>Активные платёжные шлюзы</div>
          <div className="font-mono-num text-2xl font-extrabold mt-1" style={{ color: 'var(--restavo-primary)' }}>
            {stats.paymentEnabled}
          </div>
          <div className="text-[11px] mt-1" style={{ color: 'var(--restavo-muted)' }}>Доступны на сайте и в ЛК</div>
        </div>
        <div className="restavo-surface p-4">
          <div className="text-xs font-medium" style={{ color: 'var(--restavo-muted)' }}>Telegram Bot API</div>
          <div className="text-base font-bold mt-1.5" style={{ color: stats.tgOk ? '#16A34A' : 'var(--restavo-heading)' }}>
            {stats.tgOk ? 'Подключён и проверен' : 'Требует настройки'}
          </div>
          <div className="text-[11px] mt-1" style={{ color: 'var(--restavo-muted)' }}>Уведомления и рассылки</div>
        </div>
        <div className="restavo-surface p-4 flex flex-col justify-between">
          <div className="text-xs font-medium" style={{ color: 'var(--restavo-muted)' }}>Безопасная проверка</div>
          <div className="text-xs mt-1 leading-relaxed" style={{ color: 'var(--restavo-body)' }}>
            Тесты проверяют ключи и доступность API без создания реальных списаний.
          </div>
        </div>
      </div>

      {/* Filter & Action Toolbar */}
      <div className="restavo-surface p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <SegmentedControl
          size="xs"
          value={filterCat}
          onChange={setFilterCat}
          data={[
            { label: CATEGORY_LABELS.all, value: 'all' },
            { label: CATEGORY_LABELS.messaging, value: 'messaging' },
            { label: CATEGORY_LABELS.payment, value: 'payment' },
            { label: CATEGORY_LABELS.custom, value: 'custom' },
          ]}
        />
        <Button
          size="sm"
          leftSection={<AddCircleBoldDuotoneIcon size={17} />}
          onClick={() => setCreateOpen(true)}
        >
          Добавить интеграцию
        </Button>
      </div>

      {/* Cards Grid */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
        {filtered.map((item) => {
          const isTg = item.provider_type === 'telegram';
          const isPayment = item.category === 'payment';
          const hasSecrets = Object.values(item.secretMeta || {}).some((s) => s.configured);
          return (
            <div
              key={item.id}
              className="restavo-surface p-5 flex flex-col justify-between gap-4 transition-all"
              style={{
                opacity: item.is_enabled ? 1 : 0.78,
                borderColor:
                  item.last_test_status === 'ok'
                    ? 'rgba(22, 163, 74, 0.38)'
                    : item.last_test_status === 'error'
                    ? 'rgba(220, 38, 38, 0.35)'
                    : 'var(--restavo-border)',
              }}
            >
              <div className="space-y-3">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-start gap-3 min-w-0">
                    <div
                      className="w-10 h-10 rounded-xl flex items-center justify-center shrink-0 border"
                      style={{
                        backgroundColor: 'var(--restavo-section-bg)',
                        borderColor: 'var(--restavo-border)',
                        color: isTg ? '#0EA5E9' : isPayment ? 'var(--restavo-primary)' : 'var(--restavo-accent)',
                      }}
                    >
                      {isTg ? (
                        <SendSquareBoldDuotoneIcon size={20} />
                      ) : isPayment ? (
                        <CardTransferBoldDuotoneIcon size={20} />
                      ) : (
                        <BoltCircleBoldDuotoneIcon size={20} />
                      )}
                    </div>
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-sm font-bold truncate" style={{ color: 'var(--restavo-heading)' }}>
                          {item.name}
                        </span>
                        <span
                          className="text-[11px] font-semibold px-2 py-0.5 rounded-md border"
                          style={{
                            borderColor: 'var(--restavo-border)',
                            backgroundColor: 'var(--restavo-section-bg)',
                            color: 'var(--restavo-muted)',
                          }}
                        >
                          {getProviderCategoryLabel(item.category)}
                        </span>
                      </div>
                      <p className="text-xs mt-1 leading-relaxed" style={{ color: 'var(--restavo-muted)' }}>
                        {item.description || `Код интеграции: ${item.code}`}
                      </p>
                    </div>
                  </div>
                  <Switch
                    checked={item.is_enabled}
                    disabled={busyId === item.id}
                    onChange={(e) => toggleEnabled(item, e.target.checked)}
                    color="brand"
                    aria-label={`Включить ${item.name}`}
                  />
                </div>

                {/* Key metadata strip */}
                <div
                  className="rounded-xl p-3 border text-xs grid grid-cols-1 sm:grid-cols-2 gap-2"
                  style={{ borderColor: 'var(--restavo-border)', backgroundColor: 'var(--restavo-section-bg)' }}
                >
                  {isTg && (
                    <>
                      <div>
                        <span style={{ color: 'var(--restavo-muted)' }}>Токен бота: </span>
                        <span className="font-mono-num font-semibold">
                          {item.secretMeta?.botToken?.configured ? item.secretMeta.botToken.masked : 'Не указан'}
                        </span>
                      </div>
                      <div>
                        <span style={{ color: 'var(--restavo-muted)' }}>Чат админа: </span>
                        <span className="font-mono-num font-semibold">
                          {item.config?.adminChatId || 'Не указан'}
                        </span>
                      </div>
                      {item.config?.botUsername && (
                        <div className="sm:col-span-2">
                          <span style={{ color: 'var(--restavo-muted)' }}>Имя бота: </span>
                          <span className="font-semibold" style={{ color: 'var(--restavo-primary)' }}>
                            {item.config.botUsername}
                          </span>
                        </div>
                      )}
                    </>
                  )}
                  {isPayment && (
                    <>
                      <div>
                        <span style={{ color: 'var(--restavo-muted)' }}>Комиссия / лимиты: </span>
                        <span className="font-mono-num font-semibold">
                          {item.config?.feePercent ?? 0}% · {Number(item.config?.minAmount ?? 100).toLocaleString('ru-RU')}–
                          {Number(item.config?.maxAmount ?? 5000000).toLocaleString('ru-RU')} ₽
                        </span>
                      </div>
                      <div>
                        <span style={{ color: 'var(--restavo-muted)' }}>Ключи доступа: </span>
                        <span className="font-semibold" style={{ color: hasSecrets || item.provider_type === 'invoice' ? '#16A34A' : 'var(--restavo-muted)' }}>
                          {item.provider_type === 'invoice'
                            ? item.config?.inn
                              ? `ИНН ${item.config.inn}`
                              : 'Реквизиты счёта'
                            : hasSecrets
                            ? 'Сохранены на сервере'
                            : 'Не заданы'}
                        </span>
                      </div>
                    </>
                  )}
                  {!isTg && !isPayment && (
                    <div className="sm:col-span-2">
                      <span style={{ color: 'var(--restavo-muted)' }}>Endpoint: </span>
                      <span className="font-mono-num">{item.config?.webhookUrl || 'Не задан'}</span>
                    </div>
                  )}
                </div>

                {/* Last test status box */}
                {item.last_tested_at && (
                  <div
                    className="rounded-lg px-3 py-2 text-xs flex items-start gap-2 border"
                    style={{
                      borderColor: item.last_test_status === 'ok' ? 'rgba(22,163,74,0.35)' : 'rgba(220,38,38,0.35)',
                      backgroundColor: item.last_test_status === 'ok' ? 'rgba(22,163,74,0.08)' : 'rgba(220,38,38,0.08)',
                    }}
                  >
                    {item.last_test_status === 'ok' ? (
                      <CheckCircleBoldDuotoneIcon size={16} color="#16A34A" className="shrink-0 mt-0.5" />
                    ) : (
                      <DangerCircleBoldDuotoneIcon size={16} color="#DC2626" className="shrink-0 mt-0.5" />
                    )}
                    <div className="min-w-0 flex-1">
                      <div className="font-medium leading-snug">{item.last_test_message}</div>
                      <div className="font-mono-num text-[11px] mt-0.5" style={{ color: 'var(--restavo-muted)' }}>
                        Проверено: {formatRuDate(item.last_tested_at)}
                      </div>
                    </div>
                  </div>
                )}
              </div>

              {/* Action Buttons */}
              <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t" style={{ borderColor: 'var(--restavo-border)' }}>
                <div className="flex flex-wrap gap-2">
                  <Button
                    size="xs"
                    variant="default"
                    leftSection={<SettingsMinimalisticBoldDuotoneIcon size={14} />}
                    onClick={() => openEditModal(item)}
                  >
                    Настроить
                  </Button>
                  <Button
                    size="xs"
                    variant="light"
                    loading={testingId === item.id}
                    leftSection={<Tuning2BoldDuotoneIcon size={14} />}
                    onClick={() => runTest(item, false)}
                  >
                    {isPayment ? 'Проверить без оплаты' : 'Проверить связь'}
                  </Button>
                  {isTg && (
                    <Button
                      size="xs"
                      variant="subtle"
                      loading={testingId === item.id}
                      leftSection={<SendSquareBoldDuotoneIcon size={14} />}
                      onClick={() => runTest(item, true)}
                    >
                      Тест в чат
                    </Button>
                  )}
                </div>
                {!item.is_builtin && (
                  <Button
                    size="xs"
                    variant="subtle"
                    color="red"
                    loading={busyId === item.id}
                    leftSection={<TrashBinMinimalisticBoldDuotoneIcon size={14} />}
                    onClick={() => deleteIntegration(item)}
                  >
                    Удалить
                  </Button>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {/* Edit Integration Modal */}
      <Modal
        opened={Boolean(editing)}
        onClose={() => setEditing(null)}
        title={`Настройка интеграции: ${editing?.name || ''}`}
        size="lg"
        centered
      >
        {editing && (
          <Stack gap="md">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <TextInput label="Название" value={editName} onChange={(e) => setEditName(e.target.value)} />
              <div className="flex items-end pb-1">
                <Switch
                  label="Интеграция активна"
                  checked={editEnabled}
                  onChange={(e) => setEditEnabled(e.target.checked)}
                  color="brand"
                />
              </div>
            </div>
            <Textarea
              label="Описание"
              autosize
              minRows={4}
              maxRows={10}
              value={editDesc}
              onChange={(e) => setEditDesc(e.target.value)}
            />

            {/* Provider-specific fields */}
            {editing.provider_type === 'telegram' && (
              <>
                <PasswordInput
                  label="Токен Telegram-бота (от @BotFather)"
                  placeholder={editing.secretMeta?.botToken?.configured ? `Сохранён (${editing.secretMeta.botToken.masked}) — введите новый для замены` : '123456789:AAH...'}
                  value={editSecrets.botToken || ''}
                  onChange={(e) => setEditSecrets((s) => ({ ...s, botToken: e.target.value }))}
                />
                <TextInput
                  label="Admin Chat ID (для уведомлений и тестов)"
                  placeholder="-1001234567890 или 123456789"
                  value={editConfig.adminChatId || ''}
                  onChange={(e) => setEditConfig((c) => ({ ...c, adminChatId: e.target.value }))}
                />
              </>
            )}

            {editing.provider_type === 'yookassa' && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <TextInput
                  label="Shop ID (ЮKassa)"
                  placeholder="123456"
                  value={editConfig.shopId || ''}
                  onChange={(e) => setEditConfig((c) => ({ ...c, shopId: e.target.value }))}
                />
                <PasswordInput
                  label="Секретный ключ API"
                  placeholder={editing.secretMeta?.secretKey?.configured ? `Сохранён (${editing.secretMeta.secretKey.masked})` : 'live_... или test_...'}
                  value={editSecrets.secretKey || ''}
                  onChange={(e) => setEditSecrets((s) => ({ ...s, secretKey: e.target.value }))}
                />
              </div>
            )}

            {editing.provider_type === 'tribute' && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <PasswordInput
                  label="Tribute API Key"
                  placeholder={editing.secretMeta?.apiKey?.configured ? `Сохранён (${editing.secretMeta.apiKey.masked})` : 'Вставьте API-ключ'}
                  value={editSecrets.apiKey || ''}
                  onChange={(e) => setEditSecrets((s) => ({ ...s, apiKey: e.target.value }))}
                />
                <PasswordInput
                  label="Webhook Secret"
                  placeholder={editing.secretMeta?.webhookSecret?.configured ? `Сохранён (${editing.secretMeta.webhookSecret.masked})` : 'Секрет подписи вебхуков'}
                  value={editSecrets.webhookSecret || ''}
                  onChange={(e) => setEditSecrets((s) => ({ ...s, webhookSecret: e.target.value }))}
                />
              </div>
            )}

            {editing.provider_type === 'lava' && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <TextInput
                  label="Shop ID (Lava)"
                  value={editConfig.shopId || ''}
                  onChange={(e) => setEditConfig((c) => ({ ...c, shopId: e.target.value }))}
                />
                <PasswordInput
                  label="Секретный ключ Lava"
                  placeholder={editing.secretMeta?.secretKey?.configured ? `Сохранён (${editing.secretMeta.secretKey.masked})` : 'Секретный ключ'}
                  value={editSecrets.secretKey || ''}
                  onChange={(e) => setEditSecrets((s) => ({ ...s, secretKey: e.target.value }))}
                />
              </div>
            )}

            {editing.provider_type === 'platega' && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <TextInput
                  label="Merchant ID (Platega)"
                  value={editConfig.merchantId || ''}
                  onChange={(e) => setEditConfig((c) => ({ ...c, merchantId: e.target.value }))}
                />
                <PasswordInput
                  label="Secret Key (Platega)"
                  placeholder={editing.secretMeta?.secretKey?.configured ? `Сохранён (${editing.secretMeta.secretKey.masked})` : 'Secret Key'}
                  value={editSecrets.secretKey || ''}
                  onChange={(e) => setEditSecrets((s) => ({ ...s, secretKey: e.target.value }))}
                />
              </div>
            )}

            {editing.provider_type === 'tbank' && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <TextInput
                  label="Terminal Key (Т-Банк)"
                  value={editConfig.terminalKey || ''}
                  onChange={(e) => setEditConfig((c) => ({ ...c, terminalKey: e.target.value }))}
                />
                <PasswordInput
                  label="Пароль терминала"
                  placeholder={editing.secretMeta?.password?.configured ? `Сохранён (${editing.secretMeta.password.masked})` : 'Пароль'}
                  value={editSecrets.password || ''}
                  onChange={(e) => setEditSecrets((s) => ({ ...s, password: e.target.value }))}
                />
              </div>
            )}

            {editing.provider_type === 'invoice' && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <TextInput
                  label="Название юрлица / ИП"
                  placeholder="ООО «РЕСТАВО»"
                  value={editConfig.companyName || ''}
                  onChange={(e) => setEditConfig((c) => ({ ...c, companyName: e.target.value }))}
                />
                <TextInput
                  label="ИНН"
                  placeholder="7700000000"
                  value={editConfig.inn || ''}
                  onChange={(e) => setEditConfig((c) => ({ ...c, inn: e.target.value }))}
                />
              </div>
            )}

            {!['telegram', 'yookassa', 'tribute', 'lava', 'platega', 'tbank', 'invoice'].includes(editing.provider_type) && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <TextInput
                  label="HTTPS Endpoint / Webhook URL"
                  placeholder="https://api.example.com/hook"
                  value={editConfig.webhookUrl || ''}
                  onChange={(e) => setEditConfig((c) => ({ ...c, webhookUrl: e.target.value }))}
                />
                <PasswordInput
                  label="API Key / Секретный токен"
                  placeholder={editing.secretMeta?.apiKey?.configured ? `Сохранён (${editing.secretMeta.apiKey.masked})` : 'Секрет'}
                  value={editSecrets.apiKey || ''}
                  onChange={(e) => setEditSecrets((s) => ({ ...s, apiKey: e.target.value }))}
                />
              </div>
            )}

            {editing.category === 'payment' && (
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2 border-t" style={{ borderColor: 'var(--restavo-border)' }}>
                <NumberInput
                  label="Комиссия (%)"
                  decimalScale={2}
                  min={0}
                  max={30}
                  value={Number(editConfig.feePercent ?? 0)}
                  onChange={(v) => setEditConfig((c) => ({ ...c, feePercent: Number(v) || 0 }))}
                />
                <NumberInput
                  label="Мин. сумма (₽)"
                  min={0}
                  value={Number(editConfig.minAmount ?? 100)}
                  onChange={(v) => setEditConfig((c) => ({ ...c, minAmount: Number(v) || 0 }))}
                />
                <NumberInput
                  label="Макс. сумма (₽)"
                  min={100}
                  value={Number(editConfig.maxAmount ?? 5000000)}
                  onChange={(v) => setEditConfig((c) => ({ ...c, maxAmount: Number(v) || 5000000 }))}
                />
              </div>
            )}

            <div className="flex justify-end gap-2 pt-2">
              <Button variant="default" onClick={() => setEditing(null)}>Отмена</Button>
              <Button loading={savingEdit} onClick={saveEdit}>Сохранить настройки</Button>
            </div>
          </Stack>
        )}
      </Modal>

      {/* Create Custom Integration Modal */}
      <Modal
        opened={createOpen}
        onClose={() => setCreateOpen(false)}
        title="Новая интеграция"
        size="lg"
        centered
      >
        <Stack gap="md">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <TextInput
              label="Название"
              placeholder="Например: CloudPayments или Мой Telegram-бот"
              required
              value={newForm.name}
              onChange={(e) => setNewForm((f) => ({ ...f, name: e.target.value }))}
            />
            <TextInput
              label="Уникальный код (латиница)"
              placeholder="cloudpayments"
              required
              value={newForm.code}
              onChange={(e) => setNewForm((f) => ({ ...f, code: e.target.value }))}
            />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Select
              label="Категория"
              value={newForm.category}
              onChange={(v) => v && setNewForm((f) => ({ ...f, category: v as any }))}
              data={[
                { value: 'payment', label: 'Платёжный шлюз' },
                { value: 'messaging', label: 'Бот / Мессенджер' },
                { value: 'webhook', label: 'Вебхук / Внешнее API' },
                { value: 'crm', label: 'CRM-система' },
                { value: 'analytics', label: 'Аналитика' },
              ]}
            />
            <Select
              label="Тип провайдера"
              value={newForm.provider_type}
              onChange={(v) => v && setNewForm((f) => ({ ...f, provider_type: v }))}
              data={[
                { value: 'custom', label: 'Пользовательский шлюз / API' },
                { value: 'telegram', label: 'Telegram Bot API' },
                { value: 'yookassa', label: 'ЮKassa' },
                { value: 'tribute', label: 'Tribute' },
                { value: 'lava', label: 'Lava' },
                { value: 'platega', label: 'Platega' },
                { value: 'tbank', label: 'Т-Банк' },
                { value: 'webhook', label: 'HTTPS Вебхук' },
              ]}
            />
          </div>
          <Textarea
            label="Описание"
            placeholder="Назначение интеграции и заметки для администраторов"
            autosize
            minRows={4}
            maxRows={10}
            value={newForm.description}
            onChange={(e) => setNewForm((f) => ({ ...f, description: e.target.value }))}
          />
          {newForm.provider_type === 'telegram' ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <PasswordInput
                label="Токен бота"
                value={newForm.botToken}
                onChange={(e) => setNewForm((f) => ({ ...f, botToken: e.target.value }))}
              />
              <TextInput
                label="Admin Chat ID"
                value={newForm.adminChatId}
                onChange={(e) => setNewForm((f) => ({ ...f, adminChatId: e.target.value }))}
              />
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <TextInput
                label="HTTPS Endpoint / Webhook URL"
                placeholder="https://api.service.ru/v1"
                value={newForm.webhookUrl}
                onChange={(e) => setNewForm((f) => ({ ...f, webhookUrl: e.target.value }))}
              />
              <PasswordInput
                label="API Key / Secret Key"
                value={newForm.secretKey}
                onChange={(e) => setNewForm((f) => ({ ...f, secretKey: e.target.value }))}
              />
            </div>
          )}
          {newForm.category === 'payment' && (
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <NumberInput
                label="Комиссия (%)"
                decimalScale={2}
                value={newForm.feePercent}
                onChange={(v) => setNewForm((f) => ({ ...f, feePercent: Number(v) || 0 }))}
              />
              <NumberInput
                label="Мин. сумма (₽)"
                value={newForm.minAmount}
                onChange={(v) => setNewForm((f) => ({ ...f, minAmount: Number(v) || 0 }))}
              />
              <NumberInput
                label="Макс. сумма (₽)"
                value={newForm.maxAmount}
                onChange={(v) => setNewForm((f) => ({ ...f, maxAmount: Number(v) || 2000000 }))}
              />
            </div>
          )}
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="default" onClick={() => setCreateOpen(false)}>Отмена</Button>
            <Button loading={creating} onClick={createIntegration}>Создать интеграцию</Button>
          </div>
        </Stack>
      </Modal>
    </Stack>
  );
}
