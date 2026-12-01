import React, { useEffect, useState } from 'react';
import {
  Button,
  Checkbox,
  Modal,
  MultiSelect,
  Select,
  Stack,
  Switch,
  TextInput,
  Textarea,
} from '@mantine/core';
import { notifications } from '@mantine/notifications';
import {
  AddCircleBoldDuotoneIcon,
  BellBoldDuotoneIcon,
  SendSquareBoldDuotoneIcon,
  RefreshBoldDuotoneIcon,
  SettingsMinimalisticBoldDuotoneIcon,
  TrashBinMinimalisticBoldDuotoneIcon,
  UsersGroupTwoRoundedBoldDuotoneIcon,
} from '@solar-icons/react';
import { apiRequest, formatRuDate } from '../../api';
import { translateChannel, translateRecipientType, translateRole } from '../../utils/ruLabels';

export interface NotificationTemplateItem {
  id: number;
  event_code: string;
  title: string;
  recipient_type: string;
  is_enabled: boolean;
  channels: string[];
  subject: string;
  body: string;
  default_body: string;
  telegram_emoji_id: string;
  allowed_variables: Array<{ key: string; desc: string; example: string }>;
}

export interface BroadcastCampaignItem {
  id: number;
  title: string;
  subject: string;
  body: string;
  channels: string[];
  segment: { roles?: string[]; subStatus?: string; search?: string };
  recipients_count: number;
  status: string;
  created_by: string;
  created_at: string;
}

interface NotificationsTabProps {
  templates: NotificationTemplateItem[];
  broadcasts: BroadcastCampaignItem[];
  onRefresh: () => Promise<void>;
}

const SITE_EVENT_PRESETS = [
  { code: 'site_published', title: 'Сайт опубликован и запущен', subject: 'Ваш сайт {{site_name}} опубликован!' },
  { code: 'subscription_expiring', title: 'Скоро окончание подписки', subject: 'Напоминание о продлении подписки {{site_name}}' },
  { code: 'personal_subscription_assigned', title: 'Назначена персональная подписка', subject: 'Подписка {{plan_name}} готова к оплате' },
  { code: 'support_ticket_created', title: 'Новое обращение в поддержку', subject: 'Получено новое обращение по {{site_name}}' },
  { code: 'instance_offline', title: 'Потеря связи с сервером клиента', subject: 'Внимание: сервер {{domain}} не отвечает' },
  { code: 'ssl_expiring', title: 'Истекает SSL-сертификат домена', subject: 'Требуется обновление SSL для {{domain}}' },
  { code: 'promo_special', title: 'Специальное предложение клиенту', subject: 'Персональная скидка для {{first_name}}' },
];

const BROADCAST_TAGS = [
  { key: '{{first_name}}', label: 'Имя' },
  { key: '{{last_name}}', label: 'Фамилия' },
  { key: '{{email}}', label: 'Email' },
  { key: '{{company_name}}', label: 'Компания' },
  { key: '{{site_name}}', label: 'Проект / Сайт' },
  { key: '{{plan_name}}', label: 'Тариф' },
  { key: '{{brand_name}}', label: 'Название платформы' },
];

export function NotificationsTab({ templates, broadcasts, onRefresh }: NotificationsTabProps) {
  const [togglingCode, setTogglingCode] = useState<string | null>(null);

  // Edit template modal ("Настроить")
  const [editing, setEditing] = useState<NotificationTemplateItem | null>(null);
  const [editSubject, setEditSubject] = useState('');
  const [editBody, setEditBody] = useState('');
  const [editEmoji, setEditEmoji] = useState('');
  const [editChannels, setEditChannels] = useState<string[]>(['in_app', 'telegram']);
  const [editEnabled, setEditEnabled] = useState(true);
  const [savingEdit, setSavingEdit] = useState(false);
  const [testingCode, setTestingCode] = useState<string | null>(null);

  // Create new event notification modal
  const [createOpen, setCreateOpen] = useState(false);
  const [creating, setCreating] = useState(false);
  const [createForm, setCreateForm] = useState({
    event_code: '',
    title: '',
    recipient_type: 'client' as 'client' | 'admin_group' | 'all',
    channels: ['in_app', 'telegram'],
    subject: '',
    body: 'Здравствуйте, {{first_name}}!\nПо проекту {{site_name}} произошло обновление.',
    telegram_emoji_id: '',
  });

  // Broadcast modal ("Создать рассылку")
  const [broadcastOpen, setBroadcastOpen] = useState(false);
  const [sendingBroadcast, setSendingBroadcast] = useState(false);
  const [bTitle, setBTitle] = useState('');
  const [bSubject, setBSubject] = useState('');
  const [bBody, setBBody] = useState('Здравствуйте, {{first_name}}!\n\nДелимся важными новостями платформы {{brand_name}}.');
  const [bChannels, setBChannels] = useState<string[]>(['in_app', 'telegram']);
  const [bRoles, setBRoles] = useState<string[]>(['customer']);
  const [bSubStatus, setBSubStatus] = useState<string>('all');
  const [bSearch, setBSearch] = useState('');
  const [previewInfo, setPreviewInfo] = useState<{ count: number; sample: Array<{ id: number; name: string; email: string; role: string }> }>({
    count: 0,
    sample: [],
  });

  useEffect(() => {
    if (!broadcastOpen) return;
    let active = true;
    apiRequest<{ count: number; sample: any[] }>('/api/admin/notifications/broadcast/preview', {
      method: 'POST',
      body: { roles: bRoles.length ? bRoles : ['customer'], subStatus: bSubStatus, search: bSearch },
    })
      .then((res) => {
        if (active) setPreviewInfo(res);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [broadcastOpen, bRoles, bSubStatus, bSearch]);

  function openEdit(tpl: NotificationTemplateItem) {
    setEditing(tpl);
    setEditSubject(tpl.subject || '');
    setEditBody(tpl.body || '');
    setEditEmoji(tpl.telegram_emoji_id || '');
    setEditChannels(tpl.channels?.length ? tpl.channels : ['in_app']);
    setEditEnabled(tpl.is_enabled);
  }

  async function toggleTemplate(tpl: NotificationTemplateItem, next: boolean) {
    setTogglingCode(tpl.event_code);
    try {
      await apiRequest(`/api/admin/notifications/templates/${encodeURIComponent(tpl.event_code)}`, {
        method: 'PATCH',
        body: { is_enabled: next },
      });
      notifications.show({
        title: next ? 'Уведомление включено' : 'Уведомление отключено',
        message: tpl.title,
        color: next ? 'green' : 'gray',
      });
      await onRefresh();
    } catch (err: any) {
      notifications.show({ title: 'Ошибка', message: err.message, color: 'red' });
    } finally {
      setTogglingCode(null);
    }
  }

  async function saveTemplateEdit() {
    if (!editing) return;
    setSavingEdit(true);
    try {
      await apiRequest(`/api/admin/notifications/templates/${encodeURIComponent(editing.event_code)}`, {
        method: 'PATCH',
        body: {
          is_enabled: editEnabled,
          channels: editChannels.length ? editChannels : ['in_app'],
          subject: editSubject.trim(),
          body: editBody,
          telegram_emoji_id: editEmoji.trim(),
        },
      });
      notifications.show({ title: 'Шаблон сохранён', message: `«${editing.title}» обновлён.`, color: 'green' });
      setEditing(null);
      await onRefresh();
    } catch (err: any) {
      notifications.show({ title: 'Ошибка сохранения', message: err.message, color: 'red' });
    } finally {
      setSavingEdit(false);
    }
  }

  async function resetTemplateDefault() {
    if (!editing) return;
    setSavingEdit(true);
    try {
      await apiRequest(`/api/admin/notifications/templates/${encodeURIComponent(editing.event_code)}`, {
        method: 'PATCH',
        body: { resetToDefault: true },
      });
      setEditBody(editing.default_body);
      notifications.show({ title: 'Сброшено по умолчанию', message: 'Восстановлен исходный текст шаблона.', color: 'blue' });
      await onRefresh();
    } finally {
      setSavingEdit(false);
    }
  }

  async function sendTest(eventCode: string) {
    setTestingCode(eventCode);
    try {
      const res = await apiRequest<{ telegramDelivered: boolean; telegramConfigured: boolean; telegramError?: string }>(
        '/api/admin/notifications/test-dispatch',
        { method: 'POST', body: { eventCode } }
      );
      notifications.show({
        title: 'Тестовое уведомление отправлено',
        message: res.telegramDelivered
          ? 'Доставлено в личный кабинет и в Telegram-чат администратора.'
          : res.telegramConfigured
          ? `Сохранено в кабинете. Telegram-бот ответил ошибкой: ${res.telegramError}`
          : 'Сохранено в кабинете. Подключите Telegram-бота во вкладке «Интеграции» для доставки в Telegram.',
        color: res.telegramDelivered ? 'green' : 'blue',
      });
    } catch (err: any) {
      notifications.show({ title: 'Ошибка теста', message: err.message, color: 'red' });
    } finally {
      setTestingCode(null);
    }
  }

  async function deleteTemplate(tpl: NotificationTemplateItem) {
    try {
      await apiRequest(`/api/admin/notifications/templates/${encodeURIComponent(tpl.event_code)}`, { method: 'DELETE' });
      notifications.show({ title: 'Уведомление удалено', message: tpl.title, color: 'gray' });
      if (editing?.event_code === tpl.event_code) setEditing(null);
      await onRefresh();
    } catch (err: any) {
      notifications.show({ title: 'Ошибка удаления', message: err.message, color: 'red' });
    }
  }

  async function createTemplate() {
    if (!createForm.event_code.trim() || !createForm.title.trim() || !createForm.subject.trim() || !createForm.body.trim()) {
      notifications.show({ title: 'Заполните обязательные поля', message: 'Укажите код события, название, заголовок и текст.', color: 'yellow' });
      return;
    }
    setCreating(true);
    try {
      await apiRequest('/api/admin/notifications/templates', {
        method: 'POST',
        body: createForm,
      });
      notifications.show({ title: 'Уведомление создано', message: `Событие «${createForm.title.trim()}» добавлено в список.`, color: 'green' });
      setCreateOpen(false);
      setCreateForm({
        event_code: '',
        title: '',
        recipient_type: 'client',
        channels: ['in_app', 'telegram'],
        subject: '',
        body: 'Здравствуйте, {{first_name}}!\nПо проекту {{site_name}} произошло обновление.',
        telegram_emoji_id: '',
      });
      await onRefresh();
    } catch (err: any) {
      notifications.show({ title: 'Ошибка создания', message: err.message, color: 'red' });
    } finally {
      setCreating(false);
    }
  }

  async function sendBroadcast() {
    if (!bTitle.trim() || !bSubject.trim() || !bBody.trim()) {
      notifications.show({ title: 'Заполните поля рассылки', message: 'Укажите название, заголовок и текст сообщения.', color: 'yellow' });
      return;
    }
    setSendingBroadcast(true);
    try {
      const res = await apiRequest<{ recipientsCount: number; telegramSummarySent: boolean }>('/api/admin/notifications/broadcast', {
        method: 'POST',
        body: {
          title: bTitle.trim(),
          subject: bSubject.trim(),
          body: bBody,
          channels: bChannels.length ? bChannels : ['in_app'],
          segment: {
            roles: bRoles.length ? bRoles : ['customer'],
            subStatus: bSubStatus,
            search: bSearch.trim(),
          },
        },
      });
      notifications.show({
        title: 'Рассылка отправлена',
        message: `Доставлено ${res.recipientsCount} получателям.${res.telegramSummarySent ? ' Отчёт отправлен в Telegram.' : ''}`,
        color: 'green',
      });
      setBroadcastOpen(false);
      setBTitle('');
      setBSubject('');
      await onRefresh();
    } catch (err: any) {
      notifications.show({ title: 'Ошибка рассылки', message: err.message, color: 'red' });
    } finally {
      setSendingBroadcast(false);
    }
  }

  function renderPreview(text: string, vars?: Array<{ key: string; example: string }>) {
    let out = text;
    for (const v of vars || []) {
      out = out.split(v.key).join(v.example);
    }
    return out;
  }

  return (
    <Stack gap="lg">
      {/* Action Header */}
      <div className="restavo-surface p-4 sm:p-5 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="min-w-0 flex-1">
          <div className="text-base font-bold" style={{ color: 'var(--restavo-heading)' }}>
            Автоматические уведомления и рассылки
          </div>
          <div className="text-xs mt-1" style={{ color: 'var(--restavo-muted)' }}>
            Настраивайте шаблоны событий сайта, создавайте новые триггеры и запускайте персонализированные рассылки по сегментам пользователей.
          </div>
        </div>
        <div className="flex flex-wrap sm:flex-nowrap items-center gap-2 shrink-0">
          <Button
            size="sm"
            variant="default"
            leftSection={<AddCircleBoldDuotoneIcon size={16} />}
            onClick={() => setCreateOpen(true)}
          >
            Новое уведомление
          </Button>
          <Button
            size="sm"
            leftSection={<SendSquareBoldDuotoneIcon size={16} />}
            onClick={() => setBroadcastOpen(true)}
          >
            Создать рассылку
          </Button>
        </div>
      </div>

      {/* Templates List (Row + "Настроить" modal trigger) */}
      <div className="restavo-surface divide-y" style={{ borderColor: 'var(--restavo-border)' }}>
        {templates.map((tpl) => (
          <div
            key={tpl.event_code}
            className="p-4 sm:px-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 transition-colors"
            style={{ borderColor: 'var(--restavo-border)' }}
          >
            <div className="flex items-start gap-3 min-w-0 flex-1">
              <div
                className="w-9 h-9 rounded-xl flex items-center justify-center shrink-0 border mt-0.5"
                style={{
                  borderColor: 'var(--restavo-border)',
                  backgroundColor: 'var(--restavo-section-bg)',
                  color: tpl.is_enabled ? 'var(--restavo-primary)' : 'var(--restavo-muted)',
                }}
              >
                <BellBoldDuotoneIcon size={18} />
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-sm font-bold" style={{ color: 'var(--restavo-heading)' }}>
                    {tpl.title}
                  </span>
                  <span
                    className="text-[11px] font-medium px-2 py-0.5 rounded-md border"
                    style={{
                      borderColor: 'var(--restavo-border)',
                      backgroundColor: 'var(--restavo-section-bg)',
                      color: 'var(--restavo-muted)',
                    }}
                  >
                    {translateRecipientType(tpl.recipient_type)}
                  </span>
                </div>
                <div className="text-xs mt-1 truncate" style={{ color: 'var(--restavo-muted)' }}>
                  {tpl.subject}
                </div>
                <div className="flex flex-wrap items-center gap-1.5 mt-1.5 text-[11px]" style={{ color: 'var(--restavo-muted)' }}>
                  <span>Каналы:</span>
                  {(tpl.channels || []).map((ch) => (
                    <span key={ch} className="font-semibold" style={{ color: 'var(--restavo-body)' }}>
                      {translateChannel(ch)}
                    </span>
                  ))}
                  <span>·</span>
                  <span className="font-mono-num">{tpl.event_code}</span>
                </div>
              </div>
            </div>

            <div className="flex items-center justify-between sm:justify-end gap-3 shrink-0 pt-2 sm:pt-0 border-t sm:border-t-0" style={{ borderColor: 'var(--restavo-border)' }}>
              <Switch
                checked={tpl.is_enabled}
                disabled={togglingCode === tpl.event_code}
                onChange={(e) => toggleTemplate(tpl, e.target.checked)}
                color="brand"
                label={tpl.is_enabled ? 'Вкл' : 'Выкл'}
                size="xs"
              />
              <Button
                size="xs"
                variant="default"
                leftSection={<SettingsMinimalisticBoldDuotoneIcon size={14} />}
                onClick={() => openEdit(tpl)}
              >
                Настроить
              </Button>
            </div>
          </div>
        ))}
      </div>

      {/* Broadcast History */}
      {broadcasts.length > 0 && (
        <div className="restavo-surface p-4 sm:p-5 space-y-3">
          <div className="flex items-center justify-between">
            <div className="text-sm font-bold" style={{ color: 'var(--restavo-heading)' }}>
              История массовых рассылок ({broadcasts.length})
            </div>
          </div>
          <div className="space-y-2.5">
            {broadcasts.slice(0, 10).map((b) => (
              <div
                key={b.id}
                className="p-3.5 rounded-xl border flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                style={{ borderColor: 'var(--restavo-border)', backgroundColor: 'var(--restavo-section-bg)' }}
              >
                <div className="min-w-0">
                  <div className="text-sm font-bold" style={{ color: 'var(--restavo-heading)' }}>{b.title}</div>
                  <div className="text-xs mt-0.5 truncate" style={{ color: 'var(--restavo-muted)' }}>
                    {b.subject} · Каналы: {(b.channels || []).map(translateChannel).join(', ')}
                  </div>
                </div>
                <div className="flex items-center gap-3 shrink-0 text-xs">
                  <span className="font-mono-num font-bold" style={{ color: 'var(--restavo-primary)' }}>
                    {b.recipients_count} получ.
                  </span>
                  <span className="font-mono-num" style={{ color: 'var(--restavo-muted)' }}>
                    {formatRuDate(b.created_at)}
                  </span>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Modal 1: Configure Existing Template ("Настроить") */}
      <Modal
        opened={Boolean(editing)}
        onClose={() => setEditing(null)}
        title={editing ? `Настройка: ${editing.title}` : ''}
        size="xl"
        centered
      >
        {editing && (
          <Stack gap="md">
            <div className="flex flex-wrap items-center justify-between gap-3 p-3 rounded-xl border" style={{ borderColor: 'var(--restavo-border)', backgroundColor: 'var(--restavo-section-bg)' }}>
              <Switch
                label="Отправлять это уведомление автоматически"
                checked={editEnabled}
                onChange={(e) => setEditEnabled(e.target.checked)}
                color="brand"
              />
              <span className="text-xs font-mono-num" style={{ color: 'var(--restavo-muted)' }}>
                Событие: {editing.event_code} · {translateRecipientType(editing.recipient_type)}
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <MultiSelect
                label="Каналы доставки"
                value={editChannels}
                onChange={setEditChannels}
                data={[
                  { value: 'in_app', label: 'В личном кабинете' },
                  { value: 'telegram', label: 'Telegram-бот' },
                  { value: 'email', label: 'Электронная почта' },
                ]}
              />
              <TextInput
                label="Telegram Custom Emoji ID (необязательно)"
                placeholder="5372981976804366741"
                value={editEmoji}
                onChange={(e) => setEditEmoji(e.target.value)}
              />
            </div>

            <TextInput
              label="Заголовок сообщения"
              value={editSubject}
              onChange={(e) => setEditSubject(e.target.value)}
            />

            <div>
              <div className="text-xs font-semibold mb-1.5" style={{ color: 'var(--restavo-muted)' }}>
                Нажмите на тег, чтобы вставить его в текст:
              </div>
              <div className="flex flex-wrap gap-1.5 mb-2">
                {(editing.allowed_variables || []).map((v) => (
                  <button
                    key={v.key}
                    type="button"
                    onClick={() => setEditBody((prev) => `${prev}${prev.endsWith(' ') || !prev ? '' : ' '}${v.key}`)}
                    className="px-2.5 py-1 rounded-lg border text-xs font-mono-num cursor-pointer transition-colors"
                    style={{
                      borderColor: 'var(--restavo-border)',
                      backgroundColor: 'var(--restavo-section-bg)',
                      color: 'var(--restavo-primary)',
                    }}
                    title={`${v.desc} (пример: ${v.example})`}
                  >
                    {v.key}
                  </button>
                ))}
              </div>
              <Textarea
                label="Текст уведомления"
                minRows={5}
                value={editBody}
                onChange={(e) => setEditBody(e.target.value)}
              />
            </div>

            <div className="p-3.5 rounded-xl border space-y-1" style={{ borderColor: 'var(--restavo-border)', backgroundColor: 'var(--restavo-section-bg)' }}>
              <div className="text-[11px] font-bold uppercase tracking-wider" style={{ color: 'var(--restavo-muted)' }}>
                Предпросмотр сообщения
              </div>
              <div className="text-sm font-bold" style={{ color: 'var(--restavo-heading)' }}>
                {renderPreview(editSubject, editing.allowed_variables)}
              </div>
              <div className="text-xs whitespace-pre-wrap leading-relaxed" style={{ color: 'var(--restavo-body)' }}>
                {renderPreview(editBody, editing.allowed_variables)}
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t" style={{ borderColor: 'var(--restavo-border)' }}>
              <div className="flex flex-wrap gap-2">
                <Button
                  size="xs"
                  variant="subtle"
                  leftSection={<RefreshBoldDuotoneIcon size={14} />}
                  onClick={resetTemplateDefault}
                >
                  Сбросить текст
                </Button>
                <Button
                  size="xs"
                  variant="light"
                  loading={testingCode === editing.event_code}
                  leftSection={<SendSquareBoldDuotoneIcon size={14} />}
                  onClick={() => sendTest(editing.event_code)}
                >
                  Отправить тест
                </Button>
                <Button
                  size="xs"
                  variant="subtle"
                  color="red"
                  leftSection={<TrashBinMinimalisticBoldDuotoneIcon size={14} />}
                  onClick={() => deleteTemplate(editing)}
                >
                  Удалить
                </Button>
              </div>
              <div className="flex gap-2">
                <Button size="sm" variant="default" onClick={() => setEditing(null)}>Отмена</Button>
                <Button size="sm" loading={savingEdit} onClick={saveTemplateEdit}>Сохранить</Button>
              </div>
            </div>
          </Stack>
        )}
      </Modal>

      {/* Modal 2: Create New Event Notification */}
      <Modal
        opened={createOpen}
        onClose={() => setCreateOpen(false)}
        title="Создать уведомление по событию сайта"
        size="lg"
        centered
      >
        <Stack gap="md">
          <div>
            <div className="text-xs font-semibold mb-1.5" style={{ color: 'var(--restavo-muted)' }}>
              Быстрый выбор системного события:
            </div>
            <div className="flex flex-wrap gap-1.5">
              {SITE_EVENT_PRESETS.map((p) => (
                <button
                  key={p.code}
                  type="button"
                  onClick={() =>
                    setCreateForm((f) => ({
                      ...f,
                      event_code: p.code,
                      title: p.title,
                      subject: p.subject,
                    }))
                  }
                  className="px-2.5 py-1 rounded-lg border text-xs cursor-pointer"
                  style={{
                    borderColor: 'var(--restavo-border)',
                    backgroundColor: 'var(--restavo-section-bg)',
                    color: 'var(--restavo-body)',
                  }}
                >
                  {p.title}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <TextInput
              label="Название уведомления"
              placeholder="Например: Новая заявка с лендинга"
              required
              value={createForm.title}
              onChange={(e) => setCreateForm((f) => ({ ...f, title: e.target.value }))}
            />
            <TextInput
              label="Код события (латиница и _)"
              placeholder="custom_site_event"
              required
              value={createForm.event_code}
              onChange={(e) => setCreateForm((f) => ({ ...f, event_code: e.target.value }))}
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Select
              label="Получатель"
              value={createForm.recipient_type}
              onChange={(v) => v && setCreateForm((f) => ({ ...f, recipient_type: v as any }))}
              data={[
                { value: 'client', label: 'Клиент' },
                { value: 'admin_group', label: 'Команда администраторов' },
                { value: 'all', label: 'Все пользователи' },
              ]}
            />
            <MultiSelect
              label="Каналы"
              value={createForm.channels}
              onChange={(v) => setCreateForm((f) => ({ ...f, channels: v }))}
              data={[
                { value: 'in_app', label: 'В личном кабинете' },
                { value: 'telegram', label: 'Telegram-бот' },
                { value: 'email', label: 'Email' },
              ]}
            />
          </div>

          <TextInput
            label="Заголовок"
            required
            value={createForm.subject}
            onChange={(e) => setCreateForm((f) => ({ ...f, subject: e.target.value }))}
          />

          <div>
            <div className="flex flex-wrap gap-1.5 mb-2">
              {['{{first_name}}', '{{site_name}}', '{{plan_name}}', '{{amount}}', '{{domain}}'].map((tag) => (
                <button
                  key={tag}
                  type="button"
                  onClick={() => setCreateForm((f) => ({ ...f, body: `${f.body} ${tag}` }))}
                  className="px-2 py-0.5 rounded-md border text-xs font-mono-num cursor-pointer"
                  style={{ borderColor: 'var(--restavo-border)', backgroundColor: 'var(--restavo-section-bg)', color: 'var(--restavo-primary)' }}
                >
                  {tag}
                </button>
              ))}
            </div>
            <Textarea
              label="Текст шаблона"
              minRows={4}
              required
              value={createForm.body}
              onChange={(e) => setCreateForm((f) => ({ ...f, body: e.target.value }))}
            />
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <Button variant="default" onClick={() => setCreateOpen(false)}>Отмена</Button>
            <Button loading={creating} onClick={createTemplate}>Создать уведомление</Button>
          </div>
        </Stack>
      </Modal>

      {/* Modal 3: Segmented Broadcast ("Создать рассылку") */}
      <Modal
        opened={broadcastOpen}
        onClose={() => setBroadcastOpen(false)}
        title="Создать рассылку по сегменту пользователей"
        size="xl"
        centered
      >
        <Stack gap="md">
          {/* Audience Segmentation */}
          <div className="p-4 rounded-xl border space-y-3" style={{ borderColor: 'var(--restavo-border)', backgroundColor: 'var(--restavo-section-bg)' }}>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-sm font-bold" style={{ color: 'var(--restavo-heading)' }}>
                <UsersGroupTwoRoundedBoldDuotoneIcon size={18} color="var(--restavo-primary)" />
                Сегментация аудитории
              </div>
              <span className="font-mono-num text-xs font-bold px-2.5 py-1 rounded-md" style={{ backgroundColor: 'var(--restavo-card-bg)', color: 'var(--restavo-primary)' }}>
                Получателей: {previewInfo.count}
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <MultiSelect
                size="xs"
                label="Роли пользователей"
                value={bRoles}
                onChange={setBRoles}
                data={[
                  { value: 'customer', label: 'Клиенты' },
                  { value: 'manager', label: 'Менеджеры' },
                  { value: 'admin', label: 'Администраторы' },
                  { value: 'super_admin', label: 'Суперадмины' },
                ]}
              />
              <Select
                size="xs"
                label="Статус подписки"
                value={bSubStatus}
                onChange={(v) => setBSubStatus(v || 'all')}
                data={[
                  { value: 'all', label: 'Любой статус' },
                  { value: 'active', label: 'Активная подписка' },
                  { value: 'pending', label: 'Ожидает оплаты' },
                  { value: 'grace_period', label: 'Льготный период' },
                  { value: 'suspended', label: 'Приостановлена' },
                  { value: 'no_sites', label: 'Без проектов' },
                ]}
              />
              <TextInput
                size="xs"
                label="Фильтр по имени / компании"
                placeholder="Необязательно"
                value={bSearch}
                onChange={(e) => setBSearch(e.target.value)}
              />
            </div>

            {previewInfo.sample.length > 0 && (
              <div className="flex flex-wrap gap-1.5 pt-1">
                {previewInfo.sample.map((u) => (
                  <span
                    key={u.id}
                    className="text-[11px] px-2 py-0.5 rounded-md border"
                    style={{ borderColor: 'var(--restavo-border)', backgroundColor: 'var(--restavo-card-bg)' }}
                  >
                    {u.name} ({translateRole(u.role)})
                  </span>
                ))}
                {previewInfo.count > previewInfo.sample.length && (
                  <span className="text-[11px] px-2 py-0.5" style={{ color: 'var(--restavo-muted)' }}>
                    и ещё {previewInfo.count - previewInfo.sample.length}...
                  </span>
                )}
              </div>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <TextInput
              label="Внутреннее название кампании"
              placeholder="Обновление RESTAVO v1.5"
              required
              value={bTitle}
              onChange={(e) => setBTitle(e.target.value)}
            />
            <TextInput
              label="Заголовок сообщения (поддерживает теги)"
              placeholder="{{first_name}}, вышло обновление {{brand_name}}"
              required
              value={bSubject}
              onChange={(e) => setBSubject(e.target.value)}
            />
          </div>

          <div>
            <div className="text-xs font-semibold mb-1.5" style={{ color: 'var(--restavo-muted)' }}>
              Теги персонализации (нажмите для вставки):
            </div>
            <div className="flex flex-wrap gap-1.5 mb-2">
              {BROADCAST_TAGS.map((t) => (
                <button
                  key={t.key}
                  type="button"
                  onClick={() => setBBody((prev) => `${prev}${prev.endsWith(' ') || !prev ? '' : ' '}${t.key}`)}
                  className="px-2.5 py-1 rounded-lg border text-xs cursor-pointer"
                  style={{ borderColor: 'var(--restavo-border)', backgroundColor: 'var(--restavo-section-bg)', color: 'var(--restavo-primary)' }}
                >
                  <span className="font-mono-num">{t.key}</span>{' '}
                  <span style={{ color: 'var(--restavo-muted)' }}>({t.label})</span>
                </button>
              ))}
            </div>
            <Textarea
              label="Текст рассылки"
              minRows={5}
              required
              value={bBody}
              onChange={(e) => setBBody(e.target.value)}
            />
          </div>

          <div className="flex flex-wrap items-center gap-4">
            <span className="text-xs font-semibold">Каналы отправки:</span>
            {[
              { id: 'in_app', label: 'В личный кабинет' },
              { id: 'telegram', label: 'Telegram-бот' },
              { id: 'email', label: 'Email' },
            ].map((ch) => (
              <Checkbox
                key={ch.id}
                size="xs"
                label={ch.label}
                checked={bChannels.includes(ch.id)}
                onChange={(e) => {
                  const checked = e.target.checked;
                  setBChannels((prev) => (checked ? Array.from(new Set([...prev, ch.id])) : prev.filter((x) => x !== ch.id)));
                }}
              />
            ))}
          </div>

          <div className="flex justify-end gap-2 pt-2 border-t" style={{ borderColor: 'var(--restavo-border)' }}>
            <Button variant="default" onClick={() => setBroadcastOpen(false)}>Отмена</Button>
            <Button
              loading={sendingBroadcast}
              disabled={previewInfo.count === 0}
              leftSection={<SendSquareBoldDuotoneIcon size={15} />}
              onClick={sendBroadcast}
            >
              Отправить рассылку ({previewInfo.count})
            </Button>
          </div>
        </Stack>
      </Modal>
    </Stack>
  );
}
