import React, { useState } from 'react';
import {
  Alert,
  Button,
  Divider,
  PasswordInput,
  SegmentedControl,
  Stack,
  Text,
  TextInput,
} from '@mantine/core';
import {
  DangerTriangleBoldDuotoneIcon,
  GlobeBoldDuotoneIcon,
  Home2BoldDuotoneIcon,
  Login2BoldDuotoneIcon,
  MoonBoldDuotoneIcon,
  ShieldCheckBoldDuotoneIcon,
  ShieldUserBoldDuotoneIcon,
  Sun2BoldDuotoneIcon,
} from '@solar-icons/react';
import { apiRequest, setAuthToken } from '../api';
import { DomainRoutingConfig, UserProfile } from '../types';
import { BrandMark } from './BrandMark';

interface SubdomainAuthGateProps {
  mode: 'portal' | 'admin';
  brandName: string;
  domainConfig: DomainRoutingConfig;
  colorMode: 'light' | 'dark';
  canToggleTheme: boolean;
  onToggleColorMode: () => void;
  needsAdminSetup: boolean;
  envAdminConfigured: boolean;
  allowPublicRegistration: boolean;
  currentUser: UserProfile | null;
  onBackLanding: () => void;
  onLogout: () => void;
  onAuthenticated: (user: UserProfile, targetZone: 'portal' | 'admin') => void;
}

export function SubdomainAuthGate({
  mode,
  brandName,
  domainConfig,
  colorMode,
  canToggleTheme,
  onToggleColorMode,
  needsAdminSetup,
  envAdminConfigured,
  allowPublicRegistration,
  currentUser,
  onBackLanding,
  onLogout,
  onAuthenticated,
}: SubdomainAuthGateProps) {
  const [portalTab, setPortalTab] = useState<'login' | 'register'>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [phone, setPhone] = useState('');
  const [companyName, setCompanyName] = useState('');
  const [telegram, setTelegram] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const isAdminGate = mode === 'admin';
  const activeHostLabel = isAdminGate ? domainConfig.admin_domain : domainConfig.portal_domain;

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      if (isAdminGate) {
        if (needsAdminSetup) {
          const res = await apiRequest<{ token: string; user: UserProfile }>('/api/auth/setup-admin', {
            method: 'POST',
            body: { email, password, firstName: firstName || 'Администратор' },
          });
          setAuthToken(res.token);
          onAuthenticated(res.user, 'admin');
        } else {
          const res = await apiRequest<{ token: string; user: UserProfile }>('/api/auth/admin-login', {
            method: 'POST',
            body: { email: email || undefined, password },
          });
          setAuthToken(res.token);
          onAuthenticated(res.user, 'admin');
        }
      } else if (portalTab === 'login') {
        const res = await apiRequest<{ token: string; user: UserProfile }>('/api/auth/login', {
          method: 'POST',
          body: { email, password },
        });
        setAuthToken(res.token);
        onAuthenticated(res.user, 'portal');
      } else {
        const res = await apiRequest<{ token: string; user: UserProfile }>('/api/auth/register', {
          method: 'POST',
          body: { email, password, firstName, lastName, phone, companyName, telegram },
        });
        setAuthToken(res.token);
        onAuthenticated(res.user, 'portal');
      }
    } catch (err: any) {
      setError(err.message || 'Ошибка авторизации');
    } finally {
      setLoading(false);
    }
  }

  function fillDemoOwner() {
    setPortalTab('login');
    setEmail('owner@neapol-pizza.ru');
    setPassword('DemoClient2026!');
    setError('');
  }

  return (
    <div
      className="min-h-screen flex flex-col"
      style={{ backgroundColor: 'var(--restavo-page-bg)', color: 'var(--restavo-body)' }}
    >
      {/* Clean top bar */}
      <header
        className="h-16 px-4 sm:px-6 border-b flex items-center justify-between gap-3 backdrop-blur-md"
        style={{ backgroundColor: 'var(--restavo-header-bg)', borderColor: 'var(--restavo-border)' }}
      >
        <div className="flex items-center gap-3 min-w-0">
          <BrandMark name={brandName} />
          <span
            className="hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-[11px] font-mono-num"
            style={{
              borderColor: 'var(--restavo-border)',
              backgroundColor: 'var(--restavo-section-bg)',
              color: 'var(--restavo-muted)',
            }}
          >
            <GlobeBoldDuotoneIcon size={13} color="var(--restavo-primary)" />
            {activeHostLabel}
          </span>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {canToggleTheme && (
            <button
              type="button"
              onClick={onToggleColorMode}
              className="w-9 h-9 rounded-xl border flex items-center justify-center cursor-pointer"
              style={{
                borderColor: 'var(--restavo-border)',
                backgroundColor: 'var(--restavo-card-bg)',
                color: 'var(--restavo-heading)',
              }}
              aria-label="Переключить тему"
            >
              {colorMode === 'dark' ? <Sun2BoldDuotoneIcon size={17} /> : <MoonBoldDuotoneIcon size={17} />}
            </button>
          )}
          <Button
            size="xs"
            variant="default"
            leftSection={<Home2BoldDuotoneIcon size={15} />}
            onClick={onBackLanding}
          >
            На сайт
          </Button>
        </div>
      </header>

      {/* Centered isolated zone card */}
      <main className="flex-1 flex items-center justify-center p-4 sm:p-6">
        <div className="w-full max-w-[460px] restavo-surface p-5 sm:p-7 space-y-5">
          <div className="space-y-1.5">
            <div className="flex items-center gap-2.5">
              <div
                className="w-10 h-10 rounded-xl flex items-center justify-center shrink-0"
                style={{ backgroundColor: 'color-mix(in srgb, var(--restavo-primary) 16%, transparent)' }}
              >
                {isAdminGate ? (
                  <ShieldUserBoldDuotoneIcon size={22} color="var(--restavo-primary)" />
                ) : (
                  <Login2BoldDuotoneIcon size={22} color="var(--restavo-primary)" />
                )}
              </div>
              <div className="min-w-0">
                <h1 className="text-lg font-extrabold leading-tight m-0" style={{ color: 'var(--restavo-heading)' }}>
                  {isAdminGate
                    ? needsAdminSetup
                      ? 'Первичная настройка администратора'
                      : `Вход в админ-панель ${brandName}`
                    : portalTab === 'login'
                    ? 'Вход в личный кабинет'
                    : 'Регистрация владельца заведения'}
                </h1>
                <div className="text-xs font-mono-num truncate mt-0.5" style={{ color: 'var(--restavo-muted)' }}>
                  {domainConfig.protocol}://{activeHostLabel}
                </div>
              </div>
            </div>
          </div>

          {!isAdminGate && allowPublicRegistration && (
            <SegmentedControl
              fullWidth
              value={portalTab}
              onChange={(v) => {
                setPortalTab(v as 'login' | 'register');
                setError('');
              }}
              data={[
                { label: 'Вход клиента', value: 'login' },
                { label: 'Регистрация', value: 'register' },
              ]}
            />
          )}

          {isAdminGate && currentUser && !['admin', 'super_admin', 'manager'].includes(currentUser.role) && (
            <Alert color="yellow" icon={<DangerTriangleBoldDuotoneIcon size={18} />}>
              Вы авторизованы как клиент ({currentUser.email}). Для доступа к центральной админ-панели войдите под учётной записью администратора или выйдите из текущего профиля.
              <div className="mt-2">
                <Button size="xs" variant="default" onClick={onLogout}>
                  Выйти из клиентского профиля
                </Button>
              </div>
            </Alert>
          )}

          {error && (
            <Alert color="red" icon={<DangerTriangleBoldDuotoneIcon size={18} />}>
              {error}
            </Alert>
          )}

          {isAdminGate && needsAdminSetup && (
            <Alert color="violet" icon={<ShieldCheckBoldDuotoneIcon size={18} />}>
              Первый запуск платформы: задайте email и пароль главного администратора (минимум 8 символов).
            </Alert>
          )}

          <form onSubmit={handleSubmit}>
            <Stack gap="sm">
              {!isAdminGate && portalTab === 'register' && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <TextInput
                    label="Имя"
                    placeholder="Андрей"
                    required
                    value={firstName}
                    onChange={(e) => setFirstName(e.target.value)}
                  />
                  <TextInput
                    label="Фамилия"
                    placeholder="Соколов"
                    value={lastName}
                    onChange={(e) => setLastName(e.target.value)}
                  />
                </div>
              )}

              {isAdminGate && needsAdminSetup && (
                <TextInput
                  label="Имя администратора"
                  placeholder={`Руководитель ${brandName}`}
                  value={firstName}
                  onChange={(e) => setFirstName(e.target.value)}
                />
              )}

              {!(isAdminGate && envAdminConfigured) && (
                <TextInput
                  label="Электронная почта"
                  type="email"
                  placeholder={isAdminGate ? `admin@${domainConfig.landing_domain}` : 'owner@restaurant.ru'}
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                />
              )}

              <PasswordInput
                label={isAdminGate && envAdminConfigured ? 'Пароль администратора (env)' : 'Пароль'}
                placeholder="Минимум 8 символов"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
              />

              {!isAdminGate && portalTab === 'register' && (
                <>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <TextInput
                      label="Телефон"
                      placeholder="+7 (999) 123-45-67"
                      required
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                    />
                    <TextInput
                      label="Telegram"
                      placeholder="@username"
                      value={telegram}
                      onChange={(e) => setTelegram(e.target.value)}
                    />
                  </div>
                  <TextInput
                    label="Название организации или заведения"
                    placeholder="ИП Соколов / Пиццерия Неаполь"
                    value={companyName}
                    onChange={(e) => setCompanyName(e.target.value)}
                  />
                </>
              )}

              <Button type="submit" loading={loading} fullWidth mt="xs" size="md">
                {isAdminGate
                  ? needsAdminSetup
                    ? 'Создать главного администратора'
                    : 'Войти в панель управления'
                  : portalTab === 'login'
                  ? 'Войти в личный кабинет'
                  : 'Создать аккаунт'}
              </Button>
            </Stack>
          </form>

          {!isAdminGate && portalTab === 'login' && (
            <>
              <Divider label="Тестовый клиентский профиль" labelPosition="center" />
              <div className="flex items-center justify-between gap-3 text-xs" style={{ color: 'var(--restavo-muted)' }}>
                <span>Владелец 2 заведений («Неаполь Пицца» и «Паста Бар»)</span>
                <Button size="xs" variant="light" onClick={fillDemoOwner} className="shrink-0">
                  Подставить
                </Button>
              </div>
            </>
          )}

          <Text size="xs" c="dimmed" ta="center">
            Изолированный доступ по поддомену · Сессия проверяется сервером на каждом запросе.
          </Text>
        </div>
      </main>
    </div>
  );
}
