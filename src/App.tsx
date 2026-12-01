import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Button, Center, Loader, MantineProvider, Stack, Text } from '@mantine/core';
import { Notifications, notifications } from '@mantine/notifications';
import { apiRequest, reportClientError, setAuthToken } from './api';
import { AdminConsole } from './components/AdminConsole';
import { AuthModal } from './components/AuthModal';
import { BlogPortal } from './components/BlogPortal';
import { ClientPortal } from './components/ClientPortal';
import { LandingPage } from './components/LandingPage';
import { SubdomainAuthGate } from './components/SubdomainAuthGate';
import { buildMantineTheme, resolveCascadeTokens, tokensToCssVars } from './theme/themeEngine';
import { PublicBootstrap, ThemeStore, UserProfile } from './types';
import {
  AppZone,
  buildZoneUrl,
  extractBlogSlugFromLocation,
  getDomainConfig,
  resolveInitialZone,
  shouldCrossSubdomainNavigate,
  syncCanonicalMeta,
} from './utils/domainRouting';

export default function App() {
  const [bootstrap, setBootstrap] = useState<PublicBootstrap | null>(null);
  const [liveThemeOverride, setLiveThemeOverride] = useState<ThemeStore | null>(null);
  const [user, setUser] = useState<UserProfile | null>(null);
  const [needsAdminSetup, setNeedsAdminSetup] = useState(false);
  const [envAdminConfigured, setEnvAdminConfigured] = useState(false);
  const [zone, setZone] = useState<AppZone>('landing');
  const [blogInitialSlug, setBlogInitialSlug] = useState<string | null>(null);
  const [previewDraft, setPreviewDraft] = useState(false);
  const [colorMode, setColorMode] = useState<'light' | 'dark'>('dark');
  const initializedThemeRef = useRef(false);
  const initializedZoneRef = useRef(false);
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [authInitialTab, setAuthInitialTab] = useState<'login' | 'register' | 'admin'>('login');
  const [bootError, setBootError] = useState('');

  const loadBootstrap = useCallback(async () => {
    try {
      const [pub, auth] = await Promise.all([
        apiRequest<PublicBootstrap>('/api/public/bootstrap'),
        apiRequest<{ needsAdminSetup: boolean; envAdminConfigured: boolean; user: UserProfile | null }>('/api/auth/status'),
      ]);
      setBootstrap(pub);
      setLiveThemeOverride(null);
      setNeedsAdminSetup(auth.needsAdminSetup);
      setEnvAdminConfigured(auth.envAdminConfigured);
      if (auth.user) setUser(auth.user);
      setBootError('');

      // Resolve initial zone from Host subdomain (example.com / blog.example.com / app.example.com / admin.example.com)
      if (!initializedZoneRef.current) {
        initializedZoneRef.current = true;
        const initialZone = resolveInitialZone(pub.hostContext);
        setZone(initialZone);
        if (initialZone === 'blog') {
          setBlogInitialSlug(extractBlogSlugFromLocation(pub.hostContext));
        }
        try {
          const qs = new URLSearchParams(window.location.search);
          if (qs.get('preview') === 'draft') {
            setPreviewDraft(true);
          }
        } catch {
          // ignore
        }
      }

      // Apply system default theme mode on first visit & enforce allowed modes
      const allowDark = pub.settings?.allow_dark_theme !== false;
      const allowLight = pub.settings?.allow_light_theme !== false;
      const defaultMode: 'dark' | 'light' =
        pub.settings?.default_theme_mode === 'light' ? 'light' : 'dark';

      if (!initializedThemeRef.current) {
        initializedThemeRef.current = true;
        if (defaultMode === 'light' && allowLight) {
          setColorMode('light');
        } else if (defaultMode === 'dark' && allowDark) {
          setColorMode('dark');
        } else {
          setColorMode(allowDark ? 'dark' : 'light');
        }
      } else {
        setColorMode((curr) => {
          if (curr === 'dark' && !allowDark) return 'light';
          if (curr === 'light' && !allowLight) return 'dark';
          return curr;
        });
      }
    } catch (err: any) {
      setBootError(err.message || 'Не удалось загрузить данные платформы');
    }
  }, []);

  useEffect(() => {
    loadBootstrap();
  }, [loadBootstrap]);

  // Global browser error & promise rejection capture -> Detailed Admin Error Logs
  useEffect(() => {
    const onWindowError = (event: ErrorEvent) => {
      reportClientError({
        level: 'error',
        source: 'frontend',
        path: window.location.pathname + window.location.hash,
        message: event.message || 'Необработанная ошибка интерфейса',
        stackTrace: event.error?.stack || `${event.filename}:${event.lineno}:${event.colno}`,
        context: { filename: event.filename, lineno: event.lineno, colno: event.colno },
      });
    };
    const onUnhandledRejection = (event: PromiseRejectionEvent) => {
      const reason = event.reason;
      reportClientError({
        level: 'error',
        source: 'frontend',
        path: window.location.pathname + window.location.hash,
        message: reason?.message || String(reason || 'Unhandled Promise Rejection'),
        stackTrace: reason?.stack || '',
      });
    };
    window.addEventListener('error', onWindowError);
    window.addEventListener('unhandledrejection', onUnhandledRejection);
    return () => {
      window.removeEventListener('error', onWindowError);
      window.removeEventListener('unhandledrejection', onUnhandledRejection);
    };
  }, []);

  const brandName = String(bootstrap?.settings?.brand_name || 'RESTAVO');
  const domainConfig = useMemo(() => getDomainConfig(bootstrap?.settings), [bootstrap?.settings]);
  const allowDarkTheme = bootstrap?.settings?.allow_dark_theme !== false;
  const allowLightTheme = bootstrap?.settings?.allow_light_theme !== false;
  const allowPublicReg = bootstrap?.settings?.registration?.allowPublicRegistration !== false;
  const canToggleTheme = allowDarkTheme && allowLightTheme;

  // Enforce allowed theme mode on landing & client portal whenever settings change
  useEffect(() => {
    if (zone === 'admin') return;
    if (!allowDarkTheme && colorMode === 'dark') setColorMode('light');
    if (!allowLightTheme && colorMode === 'light') setColorMode('dark');
  }, [allowDarkTheme, allowLightTheme, colorMode, zone]);

  // Sync page <title>, canonical link & og:url with custom brand name and active subdomain
  useEffect(() => {
    if (!brandName) return;
    if (zone === 'admin') {
      document.title = `Админ-панель — ${brandName}`;
    } else if (zone === 'portal') {
      document.title = `Личный кабинет — ${brandName}`;
    } else if (zone === 'blog') {
      document.title = `Блог и база знаний — ${brandName}`;
    } else {
      document.title = `${brandName} — Приложение и сайт для ресторана и доставки еды под ключ`;
    }
    syncCanonicalMeta(domainConfig, zone, bootstrap?.hostContext);
  }, [brandName, zone, domainConfig, bootstrap?.hostContext]);

  // Sync .dark class on <html> for Tailwind v4 custom-variant dark
  useEffect(() => {
    const el = document.documentElement;
    if (colorMode === 'dark') {
      el.classList.add('dark');
    } else {
      el.classList.remove('dark');
    }
  }, [colorMode]);

  const activeThemeStore = liveThemeOverride || bootstrap?.themes || {};
  const resolvedTokens = useMemo(
    () => resolveCascadeTokens(activeThemeStore, colorMode, zone),
    [activeThemeStore, colorMode, zone]
  );
  const mantineTheme = useMemo(() => buildMantineTheme(resolvedTokens), [resolvedTokens]);
  const cssVars = useMemo(() => tokensToCssVars(resolvedTokens), [resolvedTokens]);

  // Apply resolved CSS custom properties onto :root so all Mantine modals/overlays inherit managed colors
  useEffect(() => {
    const root = document.documentElement;
    for (const [k, v] of Object.entries(cssVars)) {
      root.style.setProperty(k, v);
    }
  }, [cssVars]);

  function navigateToZone(
    targetZone: AppZone,
    options?: { previewDraft?: boolean; hash?: string; blogSlug?: string }
  ) {
    if (shouldCrossSubdomainNavigate(targetZone, bootstrap?.hostContext, domainConfig)) {
      let suffix = options?.hash || (options?.previewDraft ? '?preview=draft' : '');
      if (targetZone === 'blog' && options?.blogSlug) {
        suffix = `/${encodeURIComponent(options.blogSlug)}`;
      }
      window.location.assign(buildZoneUrl(domainConfig, targetZone, suffix));
      return;
    }
    setPreviewDraft(Boolean(options?.previewDraft));
    if (targetZone === 'blog') {
      setBlogInitialSlug(options?.blogSlug || null);
    }
    setZone(targetZone);
    if (targetZone === 'landing' && options?.hash) {
      const targetId = options.hash.replace(/^#/, '');
      setTimeout(() => {
        document.getElementById(targetId)?.scrollIntoView({ behavior: 'smooth' });
      }, 80);
    } else {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  }

  function handleToggleColorMode() {
    if (!canToggleTheme && zone !== 'admin') return;
    setColorMode((m) => {
      const next = m === 'light' ? 'dark' : 'light';
      notifications.show({
        title: next === 'dark' ? 'Включена тёмная тема' : 'Включена светлая тема',
        message: 'Оформление интерфейса обновлено.',
        autoClose: 2200,
      });
      return next;
    });
  }

  async function handleLogout() {
    try {
      await apiRequest('/api/auth/logout', { method: 'POST' });
    } catch {
      // ignore
    }
    setAuthToken(null);
    setUser(null);
    // Stay on current dedicated subdomain auth screen if accessed on app.* or admin.*, else return to landing
    if (!bootstrap?.hostContext?.isCustomDomainActive) {
      setZone('landing');
    }
    notifications.show({ title: 'Вы вышли из аккаунта', message: 'Сессия на сервере завершена.' });
  }

  function openAuth(tab: 'login' | 'register' | 'admin') {
    if (tab === 'admin' && shouldCrossSubdomainNavigate('admin', bootstrap?.hostContext, domainConfig)) {
      window.location.assign(buildZoneUrl(domainConfig, 'admin'));
      return;
    }
    if ((tab === 'login' || tab === 'register') && shouldCrossSubdomainNavigate('portal', bootstrap?.hostContext, domainConfig)) {
      window.location.assign(buildZoneUrl(domainConfig, 'portal'));
      return;
    }
    setAuthInitialTab(tab);
    setAuthModalOpen(true);
  }

  if (bootError) {
    return (
      <MantineProvider theme={mantineTheme} forceColorScheme={colorMode}>
        <Center h="100vh" p="md">
          <Stack align="center" gap="sm">
            <Text fw={700} size="lg">Не удалось подключиться к серверу {brandName}</Text>
            <Text size="sm" c="dimmed">{bootError}</Text>
            <Button onClick={loadBootstrap}>Повторить</Button>
          </Stack>
        </Center>
      </MantineProvider>
    );
  }

  if (!bootstrap) {
    return (
      <MantineProvider theme={mantineTheme} forceColorScheme={colorMode}>
        <Center h="100vh">
          <Stack align="center" gap="sm">
            <Loader color="brand" />
            <Text size="sm" c="dimmed">Загрузка платформы...</Text>
          </Stack>
        </Center>
      </MantineProvider>
    );
  }

  const isAdminUser = Boolean(user && ['admin', 'super_admin', 'manager'].includes(user.role));

  return (
    <MantineProvider theme={mantineTheme} forceColorScheme={colorMode}>
      <Notifications position="top-right" zIndex={9999} autoClose={4200} />

      {zone === 'landing' && (
        <>
          {previewDraft && isAdminUser && (
            <div className="px-4 py-2 text-xs flex items-center justify-between gap-2 bg-violet-700 text-white">
              <span className="truncate">Режим предпросмотра черновика CMS (не опубликовано)</span>
              <Button
                size="compact-xs"
                variant="white"
                color="dark"
                className="shrink-0"
                onClick={() => navigateToZone('admin')}
              >
                Вернуться в редактор
              </Button>
            </div>
          )}
          <LandingPage
            bootstrap={{ ...bootstrap, themes: activeThemeStore }}
            brandName={brandName}
            canToggleTheme={canToggleTheme}
            user={user}
            colorMode={colorMode}
            onToggleColorMode={handleToggleColorMode}
            onOpenAuth={openAuth}
            onGoBlog={() => navigateToZone('blog')}
            onGoPortal={() => navigateToZone('portal')}
            onGoAdmin={() => navigateToZone('admin')}
            previewDraft={previewDraft}
          />
        </>
      )}

      {zone === 'blog' && (
        <BlogPortal
          bootstrap={{ ...bootstrap, themes: activeThemeStore }}
          brandName={brandName}
          canToggleTheme={canToggleTheme}
          user={user}
          colorMode={colorMode}
          initialSlug={blogInitialSlug}
          onToggleColorMode={handleToggleColorMode}
          onOpenAuth={openAuth}
          onGoLanding={(hash) => navigateToZone('landing', hash ? { hash } : undefined)}
          onGoPortal={() => navigateToZone('portal')}
          onGoAdmin={() => navigateToZone('admin')}
        />
      )}

      {zone === 'portal' && user && (
        <ClientPortal
          bootstrap={bootstrap}
          brandName={brandName}
          canToggleTheme={canToggleTheme}
          user={user}
          colorMode={colorMode}
          onToggleColorMode={handleToggleColorMode}
          onBackLanding={() => navigateToZone('landing')}
          onGoBlog={() => navigateToZone('blog')}
          onUserUpdated={setUser}
          onLogout={handleLogout}
        />
      )}

      {zone === 'portal' && !user && (
        <SubdomainAuthGate
          mode="portal"
          brandName={brandName}
          domainConfig={domainConfig}
          colorMode={colorMode}
          canToggleTheme={canToggleTheme}
          onToggleColorMode={handleToggleColorMode}
          needsAdminSetup={needsAdminSetup}
          envAdminConfigured={envAdminConfigured}
          allowPublicRegistration={allowPublicReg}
          currentUser={user}
          onBackLanding={() => navigateToZone('landing')}
          onLogout={handleLogout}
          onAuthenticated={(authedUser) => {
            setUser(authedUser);
            setZone('portal');
            loadBootstrap();
          }}
        />
      )}

      {zone === 'admin' && user && isAdminUser && (
        <AdminConsole
          bootstrap={{ ...bootstrap, themes: activeThemeStore }}
          brandName={brandName}
          user={user}
          colorMode={colorMode}
          onToggleColorMode={() => setColorMode((m) => (m === 'light' ? 'dark' : 'light'))}
          onBackLanding={(draft = false) => navigateToZone('landing', { previewDraft: draft })}
          onSwitchZone={(target) => navigateToZone(target)}
          onOpenPublicBlog={(slug) => navigateToZone('blog', { blogSlug: slug })}
          onRefreshBootstrap={loadBootstrap}
          onLiveThemePreview={setLiveThemeOverride}
          onLogout={handleLogout}
        />
      )}

      {zone === 'admin' && (!user || !isAdminUser) && (
        <SubdomainAuthGate
          mode="admin"
          brandName={brandName}
          domainConfig={domainConfig}
          colorMode={colorMode}
          canToggleTheme
          onToggleColorMode={() => setColorMode((m) => (m === 'light' ? 'dark' : 'light'))}
          needsAdminSetup={needsAdminSetup}
          envAdminConfigured={envAdminConfigured}
          allowPublicRegistration={false}
          currentUser={user}
          onBackLanding={() => navigateToZone('landing')}
          onLogout={handleLogout}
          onAuthenticated={(authedUser) => {
            setUser(authedUser);
            setNeedsAdminSetup(false);
            setZone('admin');
            loadBootstrap();
          }}
        />
      )}

      <AuthModal
        opened={authModalOpen}
        onClose={() => setAuthModalOpen(false)}
        initialTab={authInitialTab}
        needsAdminSetup={needsAdminSetup}
        envAdminConfigured={envAdminConfigured}
        hideAdminTab={domainConfig.hide_admin_link_on_landing}
        onAuthenticated={(authedUser, target) => {
          setUser(authedUser);
          setNeedsAdminSetup(false);
          if (target === 'admin' && ['admin', 'super_admin', 'manager'].includes(authedUser.role)) {
            navigateToZone('admin');
          } else {
            navigateToZone('portal');
          }
          loadBootstrap();
        }}
      />
    </MantineProvider>
  );
}
