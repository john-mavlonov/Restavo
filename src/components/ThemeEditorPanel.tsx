import React, { useMemo, useState } from 'react';
import {
  Alert,
  Button,
  ColorInput,
  Divider,
  NumberInput,
  SegmentedControl,
  Select,
  Stack,
  Switch,
  Text,
  Textarea,
} from '@mantine/core';
import { notifications } from '@mantine/notifications';
import {
  DangerTriangleBoldDuotoneIcon,
  DownloadBoldDuotoneIcon,
  HistoryBoldDuotoneIcon,
  MonitorBoldDuotoneIcon,
  Palette2BoldDuotoneIcon,
  RefreshBoldDuotoneIcon,
  ShieldCheckBoldDuotoneIcon,
  Smartphone2BoldDuotoneIcon,
} from '@solar-icons/react';
import { apiRequest, formatRuDate } from '../api';
import {
  DEFAULT_DARK_TOKENS,
  DEFAULT_LIGHT_TOKENS,
  getContrastRatio,
  resolveCascadeTokens,
  THEME_PRESETS,
} from '../theme/themeEngine';
import { ThemeStore, ThemeTokens } from '../types';
import {
  LandingBlockConfig,
  LandingBlocksManager,
  LandingPartnersManager,
  PartnerLogoItem,
} from './admin/LandingDesignExtras';

interface ThemeEditorPanelProps {
  themes: ThemeStore;
  themeHistory: Array<{ id: number; label: string; created_at: string }>;
  allowDarkTheme?: boolean;
  allowLightTheme?: boolean;
  defaultThemeMode?: 'dark' | 'light';
  landingPartners?: PartnerLogoItem[];
  landingBlocks?: LandingBlockConfig[];
  onSaveThemePolicy?: (policy: {
    allow_dark_theme: boolean;
    allow_light_theme: boolean;
    default_theme_mode: 'dark' | 'light';
  }) => Promise<void>;
  onLivePreviewChange: (nextStore: ThemeStore) => void;
  onSaved: () => Promise<void>;
}

const COLOR_FIELDS: Array<{ key: keyof ThemeTokens; label: string }> = [
  { key: 'primary', label: 'Основной цвет (Primary)' },
  { key: 'accent', label: 'Акцентный цвет (Accent)' },
  { key: 'pageBg', label: 'Фон страницы' },
  { key: 'sectionBg', label: 'Фон секций' },
  { key: 'cardBg', label: 'Фон карточек' },
  { key: 'headingText', label: 'Цвет заголовков' },
  { key: 'bodyText', label: 'Основной текст' },
  { key: 'mutedText', label: 'Второстепенный текст' },
  { key: 'borderColor', label: 'Цвет границ' },
  { key: 'buttonBg', label: 'Фон кнопок' },
  { key: 'buttonText', label: 'Текст кнопок' },
  { key: 'headerBg', label: 'Фон шапки' },
  { key: 'footerBg', label: 'Фон подвала' },
];

export function ThemeEditorPanel({
  themes,
  themeHistory,
  allowDarkTheme = true,
  allowLightTheme = true,
  defaultThemeMode = 'dark',
  landingPartners = [],
  landingBlocks = [],
  onSaveThemePolicy,
  onLivePreviewChange,
  onSaved,
}: ThemeEditorPanelProps) {
  const [designSubTab, setDesignSubTab] = useState<'theme' | 'partners' | 'blocks'>('theme');
  const [scope, setScope] = useState<string>('global');
  const [editMode, setEditMode] = useState<'light' | 'dark'>('dark');
  const [previewWidth, setPreviewWidth] = useState<'desktop' | 'tablet' | 'mobile'>('desktop');
  const [draftStore, setDraftStore] = useState<ThemeStore>(themes);
  const [saving, setSaving] = useState(false);
  const [policySaving, setPolicySaving] = useState(false);
  const [importJson, setImportJson] = useState('');
  const [showImport, setShowImport] = useState(false);

  const [policyDark, setPolicyDark] = useState(allowDarkTheme);
  const [policyLight, setPolicyLight] = useState(allowLightTheme);
  const [policyDefault, setPolicyDefault] = useState<'dark' | 'light'>(defaultThemeMode);

  React.useEffect(() => {
    setDraftStore(themes);
  }, [themes]);

  React.useEffect(() => {
    setPolicyDark(allowDarkTheme);
    setPolicyLight(allowLightTheme);
    setPolicyDefault(defaultThemeMode);
  }, [allowDarkTheme, allowLightTheme, defaultThemeMode]);

  async function updatePolicy(nextDark: boolean, nextLight: boolean, nextDefault: 'dark' | 'light') {
    if (!nextDark && !nextLight) {
      notifications.show({
        title: 'Нельзя отключить обе темы',
        message: 'Хотя бы один режим оформления (тёмный или светлый) должен оставаться активным.',
        color: 'yellow',
      });
      return;
    }
    const enforcedDefault: 'dark' | 'light' =
      nextDefault === 'dark' && !nextDark
        ? 'light'
        : nextDefault === 'light' && !nextLight
        ? 'dark'
        : nextDefault;

    setPolicyDark(nextDark);
    setPolicyLight(nextLight);
    setPolicyDefault(enforcedDefault);
    if (!onSaveThemePolicy) return;
    setPolicySaving(true);
    try {
      await onSaveThemePolicy({
        allow_dark_theme: nextDark,
        allow_light_theme: nextLight,
        default_theme_mode: enforcedDefault,
      });
    } finally {
      setPolicySaving(false);
    }
  }

  const scopeTokens: ThemeTokens = draftStore[scope]?.[editMode] || {};
  const inheritedZone = scope.startsWith('section:') ? 'landing' : (scope === 'portal' || scope === 'admin' ? scope : 'landing');
  const resolved = useMemo(
    () =>
      resolveCascadeTokens(
        draftStore,
        editMode,
        inheritedZone as 'landing' | 'portal' | 'admin',
        scope.startsWith('section:') ? scope.replace('section:', '') : undefined
      ),
    [draftStore, editMode, inheritedZone, scope]
  );

  const btnContrast = getContrastRatio(resolved.buttonText, resolved.buttonBg);
  const bodyContrast = getContrastRatio(resolved.bodyText, resolved.cardBg);
  const headingContrast = getContrastRatio(resolved.headingText, resolved.pageBg);

  function updateToken(key: keyof ThemeTokens, val: any) {
    const next: ThemeStore = {
      ...draftStore,
      [scope]: {
        light: { ...(draftStore[scope]?.light || {}) },
        dark: { ...(draftStore[scope]?.dark || {}) },
        [editMode]: {
          ...(draftStore[scope]?.[editMode] || {}),
          [key]: val,
        },
      },
    };
    setDraftStore(next);
    onLivePreviewChange(next);
  }

  function resetTokenToInherit(key: keyof ThemeTokens) {
    if (scope === 'global') {
      const def = editMode === 'dark' ? DEFAULT_DARK_TOKENS : DEFAULT_LIGHT_TOKENS;
      updateToken(key, def[key]);
      return;
    }
    const current = { ...(draftStore[scope]?.[editMode] || {}) };
    delete current[key];
    const next: ThemeStore = {
      ...draftStore,
      [scope]: {
        light: { ...(draftStore[scope]?.light || {}) },
        dark: { ...(draftStore[scope]?.dark || {}) },
        [editMode]: current,
      },
    };
    setDraftStore(next);
    onLivePreviewChange(next);
  }

  async function saveScope(label?: string) {
    setSaving(true);
    try {
      await apiRequest(`/api/admin/theme/${encodeURIComponent(scope)}`, {
        method: 'PUT',
        body: {
          light: draftStore[scope]?.light || {},
          dark: draftStore[scope]?.dark || {},
          label: label || `Обновление оформления (${scope})`,
        },
      });
      notifications.show({
        title: 'Оформление сохранено',
        message: `Изменения для области «${scope}» применены ко всей платформе.`,
        color: 'green',
      });
      await onSaved();
    } catch (err: any) {
      notifications.show({ title: 'Ошибка сохранения темы', message: err.message, color: 'red' });
    } finally {
      setSaving(false);
    }
  }

  async function applyPreset(preset: typeof THEME_PRESETS[number]) {
    const next: ThemeStore = {
      ...draftStore,
      global: { light: { ...preset.light }, dark: { ...preset.dark } },
    };
    setDraftStore(next);
    onLivePreviewChange(next);
    setSaving(true);
    try {
      await apiRequest('/api/admin/theme/global', {
        method: 'PUT',
        body: { light: preset.light, dark: preset.dark, label: `Пресет «${preset.name}»` },
      });
      notifications.show({ title: `Применён пресет «${preset.name}»`, message: 'Глобальные токены обновлены.', color: 'green' });
      await onSaved();
    } finally {
      setSaving(false);
    }
  }

  async function handleRollback(id: number) {
    setSaving(true);
    try {
      await apiRequest(`/api/admin/theme/rollback/${id}`, { method: 'POST' });
      notifications.show({ title: 'Тема восстановлена', message: 'Предыдущая версия оформления возвращена.', color: 'green' });
      await onSaved();
    } finally {
      setSaving(false);
    }
  }

  function handleExportJson() {
    const blob = new Blob([JSON.stringify(draftStore, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'restavo-theme-config.json';
    a.click();
    URL.revokeObjectURL(url);
  }

  async function handleImportJson() {
    try {
      const parsed = JSON.parse(importJson) as ThemeStore;
      if (!parsed.global) throw new Error('В JSON отсутствует секция global');
      setDraftStore(parsed);
      onLivePreviewChange(parsed);
      await apiRequest('/api/admin/theme/global', {
        method: 'PUT',
        body: { light: parsed.global.light, dark: parsed.global.dark, label: 'Импорт темы из JSON' },
      });
      setShowImport(false);
      setImportJson('');
      notifications.show({ title: 'Тема импортирована', message: 'Конфигурация применена и сохранена.', color: 'green' });
      await onSaved();
    } catch (err: any) {
      notifications.show({ title: 'Ошибка импорта JSON', message: err.message, color: 'red' });
    }
  }

  return (
    <Stack gap="lg">
      {/* Design Sub-Navigation */}
      <div className="restavo-surface p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <SegmentedControl
          size="sm"
          value={designSubTab}
          onChange={(v) => setDesignSubTab(v as any)}
          data={[
            { label: 'Цвета и темы', value: 'theme' },
            { label: `Партнёры (SVG · ${landingPartners.length})`, value: 'partners' },
            { label: `Блоки лендинга (${landingBlocks.length})`, value: 'blocks' },
          ]}
        />
        <div className="text-xs px-1" style={{ color: 'var(--restavo-muted)' }}>
          Управление внешним видом, SVG-лентой партнёров и порядком секций главной страницы
        </div>
      </div>

      {designSubTab === 'partners' && (
        <LandingPartnersManager partners={landingPartners} onSaved={onSaved} />
      )}

      {designSubTab === 'blocks' && (
        <LandingBlocksManager blocks={landingBlocks} onSaved={onSaved} />
      )}

      {designSubTab === 'theme' && (
      <>
      {/* Landing Theme Availability & Default Mode Policy */}
      {onSaveThemePolicy && (
        <div className="restavo-surface p-4 sm:p-5 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <div className="text-sm font-bold" style={{ color: 'var(--restavo-heading)' }}>
                Режимы оформления лендинга и тема по умолчанию
              </div>
              <div className="text-xs mt-0.5" style={{ color: 'var(--restavo-muted)' }}>
                Если отключить светлую или тёмную тему, кнопка переключения автоматически скроется с сайта.
              </div>
            </div>
            {policySaving && (
              <span className="text-xs font-semibold" style={{ color: 'var(--restavo-accent)' }}>
                Сохранение...
              </span>
            )}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 items-center">
            <Switch
              label="Тёмная тема доступна"
              description="Показывать тёмный фон лендинга"
              checked={policyDark}
              onChange={(e) => updatePolicy(e.currentTarget.checked, policyLight, policyDefault)}
              color="brand"
            />
            <Switch
              label="Светлая тема доступна"
              description="Показывать светлый фон лендинга"
              checked={policyLight}
              onChange={(e) => updatePolicy(policyDark, e.currentTarget.checked, policyDefault)}
              color="brand"
            />
            <div>
              <div className="text-xs font-semibold mb-1.5" style={{ color: 'var(--restavo-heading)' }}>
                Тема при первом заходе по умолчанию
              </div>
              <SegmentedControl
                fullWidth
                size="xs"
                value={policyDefault}
                onChange={(v) => updatePolicy(policyDark, policyLight, v as 'dark' | 'light')}
                data={[
                  { label: 'Тёмная', value: 'dark', disabled: !policyDark },
                  { label: 'Светлая', value: 'light', disabled: !policyLight },
                ]}
              />
            </div>
          </div>
        </div>
      )}

      {/* Scope & Mode Bar (Fully mobile-adaptive) */}
      <div className="restavo-surface p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex flex-col sm:flex-row sm:flex-wrap sm:items-center gap-3 w-full lg:w-auto">
          <div className="flex items-center gap-2.5 w-full sm:w-auto">
            <Palette2BoldDuotoneIcon size={22} color="var(--restavo-primary)" className="shrink-0" />
            <Select
              size="sm"
              className="flex-1 sm:w-[270px]"
              value={scope}
              onChange={(v) => v && setScope(v)}
              data={[
                { value: 'global', label: 'Уровень 1: Вся платформа (Global)' },
                { value: 'landing', label: 'Уровень 2: Корпоративный лендинг' },
                { value: 'portal', label: 'Уровень 2: Личный кабинет клиента' },
                { value: 'admin', label: 'Уровень 2: Административная панель' },
                { value: 'section:hero', label: 'Уровень 3: Секция «Первый экран»' },
                { value: 'section:pricing', label: 'Уровень 3: Секция «Тарифы»' },
              ]}
            />
          </div>
          <SegmentedControl
            size="sm"
            className="w-full sm:w-auto"
            value={editMode}
            onChange={(v) => setEditMode(v as 'light' | 'dark')}
            data={[
              { label: 'Светлая тема', value: 'light' },
              { label: 'Тёмная тема', value: 'dark' },
            ]}
          />
        </div>
        <div className="grid grid-cols-2 sm:flex sm:flex-wrap gap-2 w-full lg:w-auto">
          <Button size="xs" variant="default" leftSection={<DownloadBoldDuotoneIcon size={15} />} onClick={handleExportJson}>
            Экспорт JSON
          </Button>
          <Button size="xs" variant="default" onClick={() => setShowImport((v) => !v)}>
            Импорт JSON
          </Button>
          <Button size="xs" loading={saving} onClick={() => saveScope()}>
            Сохранить и применить
          </Button>
        </div>
      </div>

      {showImport && (
        <div className="restavo-surface p-4 space-y-3">
          <Textarea
            label="Вставьте JSON конфигурации темы RESTAVO"
            minRows={4}
            value={importJson}
            onChange={(e) => setImportJson(e.currentTarget.value)}
          />
          <Button size="xs" onClick={handleImportJson}>Импортировать и применить</Button>
        </div>
      )}

      {/* Contrast Audit */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {[
          { label: 'Контраст кнопок (Текст / Фон)', ratio: btnContrast },
          { label: 'Контраст карточек (Текст / Карточка)', ratio: bodyContrast },
          { label: 'Контраст заголовков (Заголовок / Фон)', ratio: headingContrast },
        ].map((c) => {
          const ok = c.ratio >= 4.5;
          return (
            <div key={c.label} className="restavo-surface p-4 flex items-center justify-between gap-3">
              <div>
                <div className="text-xs" style={{ color: 'var(--restavo-muted)' }}>{c.label}</div>
                <div className="font-mono-num text-base font-bold" style={{ color: ok ? '#16A34A' : '#DC2626' }}>
                  {c.ratio}:1 · {ok ? 'WCAG AA OK' : 'Низкий контраст'}
                </div>
              </div>
              {ok ? <ShieldCheckBoldDuotoneIcon size={22} color="#16A34A" /> : <DangerTriangleBoldDuotoneIcon size={22} color="#DC2626" />}
            </div>
          );
        })}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left: Color & Typography Controls */}
        <div className="lg:col-span-7 restavo-surface p-5 space-y-5">
          <div className="flex items-center justify-between">
            <Text fw={700} size="sm">Цветовая система ({scope} · {editMode})</Text>
            {scope !== 'global' && (
              <Text size="xs" c="dimmed">Пустые значения наследуются от Global</Text>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {COLOR_FIELDS.map((field) => {
              const isOverridden = scope !== 'global' && Boolean(scopeTokens[field.key]);
              const currentVal = String(scopeTokens[field.key] ?? resolved[field.key] ?? '');
              return (
                <div key={field.key} className="space-y-1">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-medium">{field.label}</span>
                    <button
                      type="button"
                      onClick={() => resetTokenToInherit(field.key)}
                      className="text-[11px] hover:underline cursor-pointer bg-transparent border-0"
                      style={{ color: isOverridden ? 'var(--restavo-primary)' : 'var(--restavo-muted)' }}
                    >
                      {scope === 'global' ? 'Сброс' : isOverridden ? 'Вернуть наследование' : 'Наследуется'}
                    </button>
                  </div>
                  <ColorInput
                    size="xs"
                    format="hex"
                    value={currentVal}
                    onChange={(val) => updateToken(field.key, val)}
                  />
                </div>
              );
            })}
          </div>

          <Divider label="Типографика, скругления и анимации" labelPosition="left" />

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Select
              size="xs"
              label="Скругление элементов"
              value={String(resolved.radiusMd)}
              onChange={(v) => v && updateToken('radiusMd', v)}
              data={[
                { value: '4px', label: 'Строгое (4px)' },
                { value: '8px', label: 'Сбалансированное (8px)' },
                { value: '10px', label: 'Фирменное RESTAVO (10px)' },
                { value: '16px', label: 'Мягкое (16px)' },
              ]}
            />
            <NumberInput
              size="xs"
              label="Длительность анимаций (мс)"
              min={0}
              max={600}
              step={20}
              value={Number(resolved.animationDurationMs ?? 180)}
              onChange={(v) => updateToken('animationDurationMs', Number(v))}
            />
          </div>

          <div className="flex flex-wrap gap-6">
            <Switch
              size="xs"
              label="Включить плавные анимации"
              checked={Boolean(resolved.animationsEnabled)}
              onChange={(e) => updateToken('animationsEnabled', e.currentTarget.checked)}
            />
            <Switch
              size="xs"
              label="Управляемая автокоррекция контраста кнопок"
              checked={Boolean(resolved.autoContrastGuard)}
              onChange={(e) => updateToken('autoContrastGuard', e.currentTarget.checked)}
            />
          </div>
        </div>

        {/* Right: Live Viewport Preview + Presets + History */}
        <div className="lg:col-span-5 space-y-6">
          <div className="restavo-surface p-5 space-y-4">
            <div className="flex items-center justify-between">
              <Text fw={700} size="sm">Live-предпросмотр</Text>
              <SegmentedControl
                size="xs"
                value={previewWidth}
                onChange={(v) => setPreviewWidth(v as any)}
                data={[
                  { label: <MonitorBoldDuotoneIcon size={14} />, value: 'desktop' },
                  { label: 'Планшет', value: 'tablet' },
                  { label: <Smartphone2BoldDuotoneIcon size={14} />, value: 'mobile' },
                ]}
              />
            </div>

            <div className="flex justify-center p-3 rounded-lg border overflow-hidden" style={{ borderColor: 'var(--restavo-border)', backgroundColor: resolved.sectionBg }}>
              <div
                className="transition-all p-5 border"
                style={{
                  width: previewWidth === 'desktop' ? '100%' : previewWidth === 'tablet' ? '82%' : '260px',
                  backgroundColor: resolved.cardBg,
                  borderColor: resolved.borderColor,
                  borderRadius: resolved.radiusMd,
                  color: resolved.bodyText,
                }}
              >
                <div className="text-[11px] font-semibold mb-1" style={{ color: resolved.primary }}>
                  RESTAVO Site · Предпросмотр токенов
                </div>
                <div className="text-base font-bold mb-1.5" style={{ color: resolved.headingText }}>
                  Собственный сайт доставки еды
                </div>
                <p className="text-xs mb-4" style={{ color: resolved.mutedText }}>
                  Проверка читаемости текста, границ, скруглений и контраста кнопок в выбранной области.
                </p>
                <div className="flex items-center gap-2">
                  <span
                    className="px-3.5 py-2 text-xs font-semibold inline-block"
                    style={{
                      backgroundColor: resolved.buttonBg,
                      color: resolved.buttonText,
                      borderRadius: resolved.radiusMd,
                    }}
                  >
                    Выбрать тариф
                  </span>
                  <span className="text-xs font-mono-num" style={{ color: resolved.accent }}>
                    9 900 ₽/мес
                  </span>
                </div>
              </div>
            </div>
          </div>

          {/* Presets */}
          <div className="restavo-surface p-5 space-y-3">
            <Text fw={700} size="sm">Готовые цветовые схемы</Text>
            <Stack gap="xs">
              {THEME_PRESETS.map((p) => (
                <div key={p.id} className="p-3 rounded-lg border flex items-center justify-between gap-3" style={{ borderColor: 'var(--restavo-border)' }}>
                  <div className="flex items-center gap-3 min-w-0">
                    <span
                      className="w-6 h-6 rounded-md shrink-0 border"
                      style={{ backgroundColor: p.light.primary, borderColor: 'var(--restavo-border)' }}
                    />
                    <div className="min-w-0">
                      <div className="text-xs font-bold truncate">{p.name}</div>
                      <div className="text-[11px] truncate" style={{ color: 'var(--restavo-muted)' }}>{p.description}</div>
                    </div>
                  </div>
                  <Button size="compact-xs" variant="light" loading={saving} onClick={() => applyPreset(p)}>
                    Применить
                  </Button>
                </div>
              ))}
            </Stack>
          </div>

          {/* Theme History */}
          <div className="restavo-surface p-5 space-y-3">
            <div className="flex items-center gap-2">
              <HistoryBoldDuotoneIcon size={17} color="var(--restavo-primary)" />
              <Text fw={700} size="sm">История оформления и откат</Text>
            </div>
            <Stack gap="xs">
              {themeHistory.slice(0, 6).map((h) => (
                <div key={h.id} className="flex items-center justify-between gap-2 text-xs pb-2 border-b last:border-0" style={{ borderColor: 'var(--restavo-border)' }}>
                  <div className="min-w-0">
                    <div className="font-medium truncate">{h.label}</div>
                    <div className="font-mono-num text-[11px]" style={{ color: 'var(--restavo-muted)' }}>{formatRuDate(h.created_at)}</div>
                  </div>
                  <Button size="compact-xs" variant="subtle" leftSection={<RefreshBoldDuotoneIcon size={13} />} onClick={() => handleRollback(h.id)}>
                    Откатить
                  </Button>
                </div>
              ))}
            </Stack>
          </div>
        </div>
      </div>
      </>
      )}
    </Stack>
  );
}
