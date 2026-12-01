import React, { useState } from 'react';
import {
  Alert,
  Button,
  Divider,
  Modal,
  PasswordInput,
  SegmentedControl,
  Stack,
  Text,
  TextInput,
} from '@mantine/core';
import {
  DangerTriangleBoldDuotoneIcon,
  Login2BoldDuotoneIcon,
  ShieldCheckBoldDuotoneIcon,
  ShieldUserBoldDuotoneIcon,
} from '@solar-icons/react';
import { apiRequest, setAuthToken } from '../api';
import { UserProfile } from '../types';

interface AuthModalProps {
  opened: boolean;
  onClose: () => void;
  initialTab?: 'login' | 'register' | 'admin';
  needsAdminSetup: boolean;
  envAdminConfigured: boolean;
  hideAdminTab?: boolean;
  onAuthenticated: (user: UserProfile, targetZone?: 'portal' | 'admin') => void;
}

export function AuthModal({
  opened,
  onClose,
  initialTab = 'login',
  needsAdminSetup,
  envAdminConfigured,
  hideAdminTab = false,
  onAuthenticated,
}: AuthModalProps) {
  const [mode, setMode] = useState<'login' | 'register' | 'admin'>(initialTab);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [phone, setPhone] = useState('');
  const [companyName, setCompanyName] = useState('');
  const [telegram, setTelegram] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  React.useEffect(() => {
    if (opened) {
      setMode(initialTab);
      setError('');
    }
  }, [opened, initialTab]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      if (mode === 'login') {
        const res = await apiRequest<{ token: string; user: UserProfile }>('/api/auth/login', {
          method: 'POST',
          body: { email, password },
        });
        setAuthToken(res.token);
        onAuthenticated(res.user, ['admin', 'super_admin', 'manager'].includes(res.user.role) ? 'admin' : 'portal');
        onClose();
      } else if (mode === 'register') {
        const res = await apiRequest<{ token: string; user: UserProfile }>('/api/auth/register', {
          method: 'POST',
          body: { email, password, firstName, lastName, phone, companyName, telegram },
        });
        setAuthToken(res.token);
        onAuthenticated(res.user, 'portal');
        onClose();
      } else {
        if (needsAdminSetup) {
          const res = await apiRequest<{ token: string; user: UserProfile }>('/api/auth/setup-admin', {
            method: 'POST',
            body: { email, password, firstName: firstName || 'Администратор' },
          });
          setAuthToken(res.token);
          onAuthenticated(res.user, 'admin');
          onClose();
        } else {
          const res = await apiRequest<{ token: string; user: UserProfile }>('/api/auth/admin-login', {
            method: 'POST',
            body: { email: email || undefined, password },
          });
          setAuthToken(res.token);
          onAuthenticated(res.user, 'admin');
          onClose();
        }
      }
    } catch (err: any) {
      setError(err.message || 'Ошибка авторизации');
    } finally {
      setLoading(false);
    }
  }

  function fillDemoOwner() {
    setMode('login');
    setEmail('owner@neapol-pizza.ru');
    setPassword('DemoClient2026!');
    setError('');
  }

  return (
    <Modal
      opened={opened}
      onClose={onClose}
      centered
      size="md"
      title={
        <div className="flex items-center gap-2 font-bold" style={{ color: 'var(--restavo-heading)' }}>
          {mode === 'admin' ? (
            <ShieldUserBoldDuotoneIcon size={20} color="var(--restavo-primary)" />
          ) : (
            <Login2BoldDuotoneIcon size={20} color="var(--restavo-primary)" />
          )}
          <span>
            {mode === 'login' && 'Вход в личный кабинет'}
            {mode === 'register' && 'Регистрация владельца заведения'}
            {mode === 'admin' && (needsAdminSetup ? 'Первичная настройка администратора' : 'Вход в админ-панель RESTAVO')}
          </span>
        </div>
      }
    >
      <Stack gap="md">
        <SegmentedControl
          fullWidth
          value={mode}
          onChange={(v) => {
            setMode(v as 'login' | 'register' | 'admin');
            setError('');
          }}
          data={
            hideAdminTab
              ? [
                  { label: 'Вход клиента', value: 'login' },
                  { label: 'Регистрация', value: 'register' },
                ]
              : [
                  { label: 'Вход клиента', value: 'login' },
                  { label: 'Регистрация', value: 'register' },
                  { label: 'Админ-панель', value: 'admin' },
                ]
          }
        />

        {error && (
          <Alert color="red" icon={<DangerTriangleBoldDuotoneIcon size={18} />}>
            {error}
          </Alert>
        )}

        {mode === 'admin' && needsAdminSetup && (
          <Alert color="violet" icon={<ShieldCheckBoldDuotoneIcon size={18} />}>
            Первый запуск платформы: задайте email и пароль главного администратора RESTAVO (минимум 8 символов). Форма автоматически заблокируется после активации.
          </Alert>
        )}

        <form onSubmit={handleSubmit}>
          <Stack gap="sm">
            {mode === 'register' && (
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

            {mode === 'admin' && needsAdminSetup && (
              <TextInput
                label="Имя администратора"
                placeholder="Руководитель RESTAVO"
                value={firstName}
                onChange={(e) => setFirstName(e.target.value)}
              />
            )}

            {!(mode === 'admin' && envAdminConfigured) && (
              <TextInput
                label="Электронная почта"
                type="email"
                placeholder={mode === 'admin' ? 'admin@restavo.ru' : 'owner@restaurant.ru'}
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />
            )}

            <PasswordInput
              label={mode === 'admin' && envAdminConfigured ? 'Пароль администратора (env)' : 'Пароль'}
              placeholder="Минимум 8 символов"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />

            {mode === 'register' && (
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

            <Button type="submit" loading={loading} fullWidth mt="xs">
              {mode === 'login' && 'Войти в кабинет'}
              {mode === 'register' && 'Создать аккаунт'}
              {mode === 'admin' && (needsAdminSetup ? 'Создать главного администратора' : 'Войти в панель управления')}
            </Button>
          </Stack>
        </form>

        {mode === 'login' && (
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
          Сессия защищена серверным токеном и проверяется на каждом запросе.
        </Text>
      </Stack>
    </Modal>
  );
}
