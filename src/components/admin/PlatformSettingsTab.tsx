import React, { useEffect, useState } from 'react';
import { Button, Stack, Switch, TextInput } from '@mantine/core';
import { notifications } from '@mantine/notifications';
import {
  Palette2BoldDuotoneIcon,
  SettingsMinimalisticBoldDuotoneIcon,
  ShieldCheckBoldDuotoneIcon,
} from '@solar-icons/react';
import { apiRequest } from '../../api';
import { HostContext } from '../../types';
import { DomainSettingsCard } from './DomainSettingsCard';

interface PlatformSettingsTabProps {
  settings: Record<string, any>;
  hostContext?: HostContext;
  onRefresh: () => Promise<void>;
  onNavigateIntegrations: () => void;
  onNavigateThemes: () => void;
  onNavigateAudit: () => void;
  onPreviewZone?: (zone: 'landing' | 'blog' | 'portal' | 'admin') => void;
}

export function PlatformSettingsTab({
  settings,
  hostContext,
  onRefresh,
  onNavigateIntegrations,
  onNavigateThemes,
  onNavigateAudit,
  onPreviewZone,
}: PlatformSettingsTabProps) {
  const [brandName, setBrandName] = useState<string>(settings?.brand_name || 'RESTAVO');
  const [brandTagline, setBrandTagline] = useState<string>(
    settings?.brand_tagline || 'Платформа для ресторанного бизнеса'
  );
  const [savingBrand, setSavingBrand] = useState(false);

  useEffect(() => {
    setBrandName(settings?.brand_name || 'RESTAVO');
    setBrandTagline(settings?.brand_tagline || 'Платформа для ресторанного бизнеса');
  }, [settings?.brand_name, settings?.brand_tagline]);

  const allowLandingPurchase = settings?.allow_landing_purchase !== false;
  const allowPublicReg = settings?.registration?.allowPublicRegistration !== false;
  const requirePhone = Boolean(settings?.registration?.requirePhone);

  async function saveBrand() {
    if (!brandName.trim()) {
      notifications.show({
        title: 'Укажите название бренда',
        message: 'Название платформы не может быть пустым.',
        color: 'yellow',
      });
      return;
    }
    setSavingBrand(true);
    try {
      await apiRequest('/api/admin/settings/brand_name', { method: 'PUT', body: { value: brandName.trim() } });
      await apiRequest('/api/admin/settings/brand_tagline', { method: 'PUT', body: { value: brandTagline.trim() } });
      notifications.show({
        title: 'Брендинг обновлён',
        message: `Название сайта изменено на «${brandName.trim()}».`,
        color: 'green',
      });
      await onRefresh();
    } catch (err: any) {
      notifications.show({ title: 'Ошибка сохранения', message: err.message, color: 'red' });
    } finally {
      setSavingBrand(false);
    }
  }

  async function updateRegistration(next: { allowPublicRegistration: boolean; requirePhone: boolean }) {
    try {
      await apiRequest('/api/admin/settings/registration', { method: 'PUT', body: next });
      notifications.show({
        title: 'Правила регистрации обновлены',
        message: 'Изменения применены сразу.',
        color: 'green',
      });
      await onRefresh();
    } catch (err: any) {
      notifications.show({ title: 'Ошибка', message: err.message, color: 'red' });
    }
  }

  async function updateLandingPurchase(nextVal: boolean) {
    try {
      await apiRequest('/api/admin/settings/allow_landing_purchase', { method: 'PUT', body: { value: nextVal } });
      notifications.show({
        title: nextVal ? 'Онлайн-покупка на лендинге включена' : 'Продажи переведены в режим согласования',
        message: nextVal
          ? 'Клиенты могут оформлять подписку напрямую с лендинга.'
          : 'Кнопки на лендинге открывают заявку. После согласования менеджер назначает подписку в кабинете.',
        color: nextVal ? 'green' : 'blue',
      });
      await onRefresh();
    } catch (err: any) {
      notifications.show({ title: 'Ошибка', message: err.message, color: 'red' });
    }
  }

  return (
    <Stack gap="lg">
      {/* Structured 2-column platform settings row */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-4 sm:gap-5 items-stretch">
        {/* Card 1: Brand & Platform Identity */}
        <div className="restavo-surface p-5 flex flex-col justify-between gap-4">
          <div className="space-y-3.5">
            <div className="flex items-start gap-2.5">
              <div
                className="w-9 h-9 rounded-xl flex items-center justify-center shrink-0 border"
                style={{ borderColor: 'var(--restavo-border)', backgroundColor: 'var(--restavo-section-bg)' }}
              >
                <SettingsMinimalisticBoldDuotoneIcon size={18} color="var(--restavo-primary)" />
              </div>
              <div className="min-w-0 flex-1">
                <div className="text-sm font-bold" style={{ color: 'var(--restavo-heading)' }}>
                  Основные параметры платформы
                </div>
                <div className="text-xs mt-0.5 leading-relaxed" style={{ color: 'var(--restavo-muted)' }}>
                  Название бренда и подзаголовок применяются на лендинге, в кабинете клиентов и в заголовке браузера.
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3">
              <TextInput
                label="Название сайта / бренда"
                value={brandName}
                onChange={(e) => setBrandName(e.target.value)}
              />
              <TextInput
                label="Подзаголовок (SEO / описание)"
                value={brandTagline}
                onChange={(e) => setBrandTagline(e.target.value)}
              />
            </div>
          </div>

          <div
            className="flex flex-wrap items-center justify-between gap-2.5 pt-3.5 border-t"
            style={{ borderColor: 'var(--restavo-border)' }}
          >
            <div className="flex flex-wrap items-center gap-1.5">
              <Button
                size="xs"
                variant="subtle"
                leftSection={<Palette2BoldDuotoneIcon size={14} />}
                onClick={onNavigateThemes}
              >
                Дизайн и темы
              </Button>
              <Button size="xs" variant="subtle" onClick={onNavigateIntegrations}>
                Интеграции
              </Button>
              <Button
                size="xs"
                variant="subtle"
                leftSection={<ShieldCheckBoldDuotoneIcon size={14} />}
                onClick={onNavigateAudit}
              >
                Аудит сайта
              </Button>
            </div>
            <Button size="xs" loading={savingBrand} onClick={saveBrand} className="shrink-0">
              Сохранить бренд
            </Button>
          </div>
        </div>

        {/* Card 2: Access & Sales Policy */}
        <div className="restavo-surface p-5 flex flex-col justify-between gap-4">
          <div className="space-y-3.5">
            <div>
              <div className="text-sm font-bold" style={{ color: 'var(--restavo-heading)' }}>
                Доступ, регистрация и модель продаж
              </div>
              <div className="text-xs mt-0.5 leading-relaxed" style={{ color: 'var(--restavo-muted)' }}>
                Управление открытой регистрацией и возможностью прямой онлайн-покупки через лендинг.
              </div>
            </div>

            <div className="space-y-3">
              <div
                className="p-3.5 rounded-xl border"
                style={{ borderColor: 'var(--restavo-border)', backgroundColor: 'var(--restavo-section-bg)' }}
              >
                <Switch
                  label="Прямая покупка подписок с лендинга"
                  description="Если отключено — на лендинге работает только заявка, а оплату клиент проводит в ЛК по персональному счёту."
                  checked={allowLandingPurchase}
                  onChange={(e) => updateLandingPurchase(e.target.checked)}
                  color="brand"
                />
              </div>

              <div
                className="p-3.5 rounded-xl border space-y-3"
                style={{ borderColor: 'var(--restavo-border)', backgroundColor: 'var(--restavo-section-bg)' }}
              >
                <Switch
                  label="Самостоятельная регистрация новых клиентов"
                  description="Разрешить гостям создавать аккаунты без приглашения менеджера."
                  checked={allowPublicReg}
                  onChange={(e) => updateRegistration({ allowPublicRegistration: e.target.checked, requirePhone })}
                  color="brand"
                />
                <Switch
                  label="Обязательно запрашивать телефон при регистрации"
                  checked={requirePhone}
                  onChange={(e) =>
                    updateRegistration({ allowPublicRegistration: allowPublicReg, requirePhone: e.target.checked })
                  }
                  color="brand"
                />
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Subdomain & Custom Domain Routing Manager */}
      <DomainSettingsCard
        settings={settings}
        hostContext={hostContext}
        onRefresh={onRefresh}
        onPreviewZone={onPreviewZone}
      />
    </Stack>
  );
}
