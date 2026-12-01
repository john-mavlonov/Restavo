import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Accordion,
  Button,
  Divider,
  Drawer,
  Modal,
  Skeleton,
  Stack,
  Text,
  Textarea,
  TextInput,
} from '@mantine/core';
import { notifications } from '@mantine/notifications';
import {
  ArrowLeftBoldDuotoneIcon,
  ArrowRightBoldDuotoneIcon,
  Book2BoldDuotoneIcon,
  ClockCircleBoldDuotoneIcon,
  CopyBoldDuotoneIcon,
  EyeBoldDuotoneIcon,
  LinkRoundBoldDuotoneIcon,
  Login2BoldDuotoneIcon,
  MagnifierBoldDuotoneIcon,
  MoonBoldDuotoneIcon,
  PinBoldDuotoneIcon,
  Rocket2BoldDuotoneIcon,
  ShareBoldDuotoneIcon,
  ShieldUserBoldDuotoneIcon,
  Shop2BoldDuotoneIcon,
  Sun2BoldDuotoneIcon,
  TagBoldDuotoneIcon,
} from '@solar-icons/react';
import { apiRequest } from '../api';
import { BlogCategory, BlogPost, PublicBootstrap, UserProfile } from '../types';
import {
  buildScopedBlogCss,
  formatRuBlogDate,
  sanitizeBlogHtmlAndExtractToc,
} from '../utils/blogSanitizer';
import { buildZoneUrl, getDomainConfig } from '../utils/domainRouting';
import { BrandMark, MenuBurgerIcon } from './BrandMark';

interface BlogPortalProps {
  bootstrap: PublicBootstrap;
  brandName: string;
  canToggleTheme: boolean;
  user: UserProfile | null;
  colorMode: 'light' | 'dark';
  initialSlug?: string | null;
  onToggleColorMode: () => void;
  onOpenAuth: (tab: 'login' | 'register' | 'admin') => void;
  onGoLanding: (hash?: string) => void;
  onGoPortal: () => void;
  onGoAdmin: () => void;
}

function CoverImage({
  src,
  alt,
  title,
  category,
  eager = false,
  className = '',
}: {
  src?: string;
  alt?: string;
  title: string;
  category: string;
  eager?: boolean;
  className?: string;
}) {
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [src]);

  if (!src || failed) {
    return (
      <div
        className={`relative w-full h-full flex flex-col justify-between p-5 overflow-hidden ${className}`}
        style={{
          background:
            'radial-gradient(circle at 80% 20%, color-mix(in srgb, var(--restavo-primary) 26%, transparent), transparent 62%), linear-gradient(145deg, var(--restavo-section-bg), var(--restavo-card-bg))',
        }}
      >
        <div className="text-xs font-semibold" style={{ color: 'var(--restavo-primary)' }}>
          {category}
        </div>
        <div
          className="text-base font-extrabold leading-snug line-clamp-3"
          style={{ color: 'var(--restavo-heading)' }}
        >
          {title}
        </div>
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt || title}
      loading={eager ? 'eager' : 'lazy'}
      decoding="async"
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={`w-full h-full object-cover ${className}`}
    />
  );
}

export function BlogPortal({
  bootstrap,
  brandName,
  canToggleTheme,
  user,
  colorMode,
  initialSlug = null,
  onToggleColorMode,
  onOpenAuth,
  onGoLanding,
  onGoPortal,
  onGoAdmin,
}: BlogPortalProps) {
  const domainConfig = useMemo(() => getDomainConfig(bootstrap.settings), [bootstrap.settings]);
  const hideAdminOnLanding = Boolean(domainConfig.hide_admin_link_on_landing);
  const isAdminUser = Boolean(user && ['admin', 'super_admin', 'manager'].includes(user.role));

  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [activeSlug, setActiveSlug] = useState<string | null>(initialSlug || null);
  const [categories, setCategories] = useState<BlogCategory[]>([]);
  const [posts, setPosts] = useState<BlogPost[]>([]);
  const [activeCategory, setActiveCategory] = useState<string>('');
  const [activeTag, setActiveTag] = useState<string>('');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [loadingList, setLoadingList] = useState(true);

  // Article view state
  const [article, setArticle] = useState<BlogPost | null>(null);
  const [relatedPosts, setRelatedPosts] = useState<BlogPost[]>([]);
  const [loadingArticle, setLoadingArticle] = useState(false);
  const [articleError, setArticleError] = useState('');
  const [activeHeadingId, setActiveHeadingId] = useState<string>('');
  const [readProgress, setReadProgress] = useState<number>(0);

  // Demo Request Modal state
  const [demoModalOpen, setDemoModalOpen] = useState(false);
  const [demoName, setDemoName] = useState('');
  const [demoPhone, setDemoPhone] = useState('');
  const [demoTelegram, setDemoTelegram] = useState('');
  const [demoVenue, setDemoVenue] = useState('');
  const [demoComment, setDemoComment] = useState('');
  const [demoBusy, setDemoBusy] = useState(false);

  const loadList = useCallback(async () => {
    setLoadingList(true);
    try {
      const qs = new URLSearchParams();
      if (activeCategory) qs.set('category', activeCategory);
      if (activeTag) qs.set('tag', activeTag);
      if (searchQuery.trim()) qs.set('q', searchQuery.trim());
      const res = await apiRequest<{ posts: BlogPost[]; categories: BlogCategory[] }>(
        `/api/blog/posts${qs.toString() ? `?${qs.toString()}` : ''}`
      );
      setPosts(res.posts || []);
      setCategories(res.categories || []);
    } catch (err: any) {
      notifications.show({ title: 'Ошибка загрузки блога', message: err.message, color: 'red' });
    } finally {
      setLoadingList(false);
    }
  }, [activeCategory, activeTag, searchQuery]);

  const loadArticle = useCallback(
    async (slug: string) => {
      setLoadingArticle(true);
      setArticleError('');
      try {
        const previewFlag = isAdminUser ? '?preview=1' : '';
        const res = await apiRequest<{
          post: BlogPost;
          relatedPosts: BlogPost[];
          categories: BlogCategory[];
        }>(`/api/blog/posts/${encodeURIComponent(slug)}${previewFlag}`);
        setArticle(res.post);
        setRelatedPosts(res.relatedPosts || []);
        if (res.categories?.length) setCategories(res.categories);
      } catch (err: any) {
        setArticle(null);
        setArticleError(err.message || 'Статья не найдена');
      } finally {
        setLoadingArticle(false);
      }
    },
    [isAdminUser]
  );

  useEffect(() => {
    if (!activeSlug) {
      loadList();
    } else {
      loadArticle(activeSlug);
    }
  }, [activeSlug, loadList, loadArticle]);

  // Keep browser URL in sync when navigating between index and articles
  const openArticle = useCallback(
    (slug: string) => {
      setActiveSlug(slug);
      setReadProgress(0);
      window.scrollTo({ top: 0, behavior: 'smooth' });
      try {
        const isBlogHost =
          bootstrap.hostContext?.isCustomDomainActive && bootstrap.hostContext.detectedZone === 'blog';
        const nextUrl = isBlogHost ? `/${encodeURIComponent(slug)}` : `/blog/${encodeURIComponent(slug)}`;
        window.history.pushState({ blogSlug: slug }, '', nextUrl);
      } catch {
        // ignore history error
      }
    },
    [bootstrap.hostContext]
  );

  const openIndex = useCallback(
    (catSlug = '', tag = '') => {
      setActiveSlug(null);
      setArticle(null);
      setArticleError('');
      setActiveCategory(catSlug);
      setActiveTag(tag);
      setReadProgress(0);
      window.scrollTo({ top: 0, behavior: 'smooth' });
      try {
        const isBlogHost =
          bootstrap.hostContext?.isCustomDomainActive && bootstrap.hostContext.detectedZone === 'blog';
        const nextUrl = isBlogHost ? '/' : '/blog';
        window.history.pushState({ blogSlug: null }, '', nextUrl);
      } catch {
        // ignore
      }
    },
    [bootstrap.hostContext]
  );

  useEffect(() => {
    const onPopState = () => {
      const path = window.location.pathname.replace(/\/+$/, '');
      if (path.startsWith('/blog/')) {
        const slug = decodeURIComponent(path.slice('/blog/'.length).split('/')[0] || '');
        setActiveSlug(slug || null);
      } else if (
        bootstrap.hostContext?.isCustomDomainActive &&
        bootstrap.hostContext.detectedZone === 'blog' &&
        path &&
        path !== '/'
      ) {
        setActiveSlug(decodeURIComponent(path.replace(/^\/+/, '').split('/')[0] || '') || null);
      } else {
        setActiveSlug(null);
      }
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, [bootstrap.hostContext]);

  // Sanitize HTML & extract Table of Contents
  const sanitized = useMemo(
    () => sanitizeBlogHtmlAndExtractToc(article?.content_html || ''),
    [article?.content_html]
  );

  const scopedCss = useMemo(
    () => buildScopedBlogCss(article?.custom_css || '', 'restavo-blog-article-scope'),
    [article?.custom_css]
  );

  const fullToc = useMemo(() => {
    const list = [...sanitized.toc];
    if (article?.faq_items && article.faq_items.length > 0) {
      list.push({ id: 'faq', text: 'Частые вопросы', level: 2 });
    }
    if (article?.sources && article.sources.length > 0) {
      list.push({ id: 'istochniki', text: 'Источники', level: 2 });
    }
    return list;
  }, [sanitized.toc, article?.faq_items, article?.sources]);

  // Sync SEO meta & Schema.org JSON-LD
  useEffect(() => {
    if (article) {
      document.title = `${article.seo_title || article.title} — Блог ${brandName}`;
      const descMeta = document.querySelector<HTMLMetaElement>('meta[name="description"]');
      if (descMeta) descMeta.content = article.seo_description || article.excerpt || '';
    } else {
      document.title = `Блог и база знаний — ${brandName}`;
    }

    const scriptId = 'restavo-blog-jsonld';
    let scriptEl = document.getElementById(scriptId) as HTMLScriptElement | null;
    if (article) {
      const articleUrl = buildZoneUrl(domainConfig, 'blog', `/${article.slug}`);
      const graph: any[] = [
        {
          '@type': 'Article',
          headline: article.title,
          description: article.seo_description || article.excerpt,
          datePublished: article.published_at,
          dateModified: article.updated_at || article.published_at,
          author: { '@type': 'Organization', name: article.author_name || brandName },
          articleSection: article.category_name,
          mainEntityOfPage: articleUrl,
        },
        {
          '@type': 'BreadcrumbList',
          itemListElement: [
            { '@type': 'ListItem', position: 1, name: 'Главная', item: buildZoneUrl(domainConfig, 'landing') },
            { '@type': 'ListItem', position: 2, name: 'Блог', item: buildZoneUrl(domainConfig, 'blog') },
            { '@type': 'ListItem', position: 3, name: article.title, item: articleUrl },
          ],
        },
      ];
      if (article.faq_items?.length > 0) {
        graph.push({
          '@type': 'FAQPage',
          mainEntity: article.faq_items.map((item) => ({
            '@type': 'Question',
            name: item.q,
            acceptedAnswer: { '@type': 'Answer', text: item.a },
          })),
        });
      }
      if (!scriptEl) {
        scriptEl = document.createElement('script');
        scriptEl.id = scriptId;
        scriptEl.type = 'application/ld+json';
        document.head.appendChild(scriptEl);
      }
      scriptEl.textContent = JSON.stringify({ '@context': 'https://schema.org', '@graph': graph });
    } else if (scriptEl) {
      scriptEl.remove();
    }

    return () => {
      const el = document.getElementById(scriptId);
      if (el) el.remove();
    };
  }, [article, brandName, domainConfig]);

  // Reading progress bar & active heading tracking on article page
  useEffect(() => {
    if (!article) return;
    const onScroll = () => {
      const scrollTop = window.scrollY;
      const docHeight = document.documentElement.scrollHeight - window.innerHeight;
      const pct = docHeight > 0 ? Math.min(100, Math.max(0, (scrollTop / docHeight) * 100)) : 0;
      setReadProgress(pct);

      const ids = fullToc.map((t) => t.id);
      let current = ids[0] || '';
      for (const id of ids) {
        const el = document.getElementById(id);
        if (el) {
          const rect = el.getBoundingClientRect();
          if (rect.top <= 140) current = id;
        }
      }
      setActiveHeadingId(current);
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    onScroll();
    return () => window.removeEventListener('scroll', onScroll);
  }, [article, fullToc]);

  function handleArticleContentClick(e: React.MouseEvent<HTMLDivElement>) {
    const target = e.target as HTMLElement | null;
    if (!target) return;
    const demoTrigger = target.closest('[data-demo]');
    if (demoTrigger) {
      e.preventDefault();
      setDemoModalOpen(true);
      return;
    }
    const anchor = target.closest('a');
    if (anchor) {
      const href = anchor.getAttribute('href') || '';
      if (href.startsWith('/blog/')) {
        e.preventDefault();
        const nextSlug = href.replace(/^\/blog\//, '').replace(/\/+$/, '');
        if (nextSlug) openArticle(nextSlug);
      } else if (href.startsWith('/#')) {
        e.preventDefault();
        onGoLanding(href.slice(1));
      }
    }
  }

  async function handleSubmitDemo(e: React.FormEvent) {
    e.preventDefault();
    if (!demoName.trim() || !demoPhone.trim()) {
      notifications.show({
        title: 'Заполните имя и телефон',
        message: 'Оставьте контакты, чтобы мы подготовили демо на вашем меню.',
        color: 'yellow',
      });
      return;
    }
    setDemoBusy(true);
    try {
      await apiRequest('/api/public/leads', {
        method: 'POST',
        body: {
          name: demoName.trim(),
          phone: demoPhone.trim(),
          telegram: demoTelegram.trim(),
          venueName: demoVenue.trim() || 'Заведение из блога',
          interestedProducts: 'Собственное приложение и сайт доставки',
          comment:
            demoComment.trim() ||
            (article ? `Заявка со статьи блога: «${article.title}»` : 'Заявка со страницы блога'),
          source: 'blog',
        },
      });
      setDemoModalOpen(false);
      setDemoName('');
      setDemoPhone('');
      setDemoTelegram('');
      setDemoVenue('');
      setDemoComment('');
      notifications.show({
        title: 'Заявка отправлена',
        message: `Менеджер ${brandName} свяжется с вами и покажет демо на вашем меню.`,
        color: 'green',
      });
    } catch (err: any) {
      notifications.show({ title: 'Ошибка отправки', message: err.message, color: 'red' });
    } finally {
      setDemoBusy(false);
    }
  }

  const shareUrl = article ? buildZoneUrl(domainConfig, 'blog', `/${article.slug}`) : buildZoneUrl(domainConfig, 'blog');
  const encodedShareUrl = encodeURIComponent(shareUrl);
  const encodedShareTitle = encodeURIComponent(article?.title || `Блог ${brandName}`);

  const featuredPost = !activeCategory && !activeTag && !searchQuery.trim() && posts.length > 0 ? posts[0] : null;
  const gridPosts = featuredPost ? posts.slice(1) : posts;

  return (
    <div
      className="min-h-screen flex flex-col"
      style={{ backgroundColor: 'var(--restavo-page-bg)', color: 'var(--restavo-body)' }}
    >
      {/* Reading Depth Progress Bar on Article Pages */}
      {article && (
        <div
          className="fixed top-0 left-0 right-0 h-[3px] z-50 pointer-events-none"
          style={{ backgroundColor: 'transparent' }}
        >
          <div
            className="h-full transition-transform duration-150 origin-left"
            style={{
              background: 'linear-gradient(90deg, var(--restavo-primary), var(--restavo-accent))',
              transform: `scaleX(${readProgress / 100})`,
            }}
          />
        </div>
      )}

      {/* =====================================================================
          CLEAN 3-ZONE TOP BAR CONTRACT (matching Restarapp Blog + Site Theme)
         ===================================================================== */}
      <header
        className="sticky top-0 z-40 h-16 sm:h-[72px] border-b backdrop-blur-xl"
        style={{
          backgroundColor: 'color-mix(in srgb, var(--restavo-header-bg) 86%, transparent)',
          borderColor: 'var(--restavo-border)',
        }}
      >
        <div className="max-w-[1220px] mx-auto h-full px-4 sm:px-6 flex items-center justify-between gap-6">
          <a
            href={buildZoneUrl(domainConfig, 'landing')}
            className="no-underline shrink-0"
            onClick={(e) => {
              e.preventDefault();
              onGoLanding();
            }}
          >
            <BrandMark name={brandName} />
          </a>

          <nav className="hidden lg:flex items-center gap-6" aria-label="Навигация блога">
            <button
              type="button"
              onClick={() => onGoLanding('#platform')}
              className="text-sm font-medium bg-transparent border-0 p-0 cursor-pointer whitespace-nowrap shrink-0 opacity-80 hover:opacity-100 transition-opacity"
              style={{ color: 'var(--restavo-heading)' }}
            >
              Платформа
            </button>
            <button
              type="button"
              onClick={() => onGoLanding('#features')}
              className="text-sm font-medium bg-transparent border-0 p-0 cursor-pointer whitespace-nowrap shrink-0 opacity-80 hover:opacity-100 transition-opacity"
              style={{ color: 'var(--restavo-heading)' }}
            >
              Возможности
            </button>
            <button
              type="button"
              onClick={() => onGoLanding('#pricing')}
              className="text-sm font-medium bg-transparent border-0 p-0 cursor-pointer whitespace-nowrap shrink-0 opacity-80 hover:opacity-100 transition-opacity"
              style={{ color: 'var(--restavo-heading)' }}
            >
              Тарифы
            </button>
            <button
              type="button"
              onClick={() => openIndex()}
              className="text-sm font-bold bg-transparent border-0 p-0 cursor-pointer whitespace-nowrap shrink-0"
              style={{ color: 'var(--restavo-primary)' }}
              aria-current="page"
            >
              Блог
            </button>
            <button
              type="button"
              onClick={() => (user ? onGoPortal() : onOpenAuth('login'))}
              className="text-sm font-medium bg-transparent border-0 p-0 cursor-pointer whitespace-nowrap shrink-0 opacity-80 hover:opacity-100 transition-opacity"
              style={{ color: 'var(--restavo-heading)' }}
            >
              Кабинет
            </button>
          </nav>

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

            {isAdminUser && (
              <Button
                variant="light"
                size="xs"
                className="hidden sm:inline-flex whitespace-nowrap"
                leftSection={<ShieldUserBoldDuotoneIcon size={15} />}
                onClick={onGoAdmin}
              >
                Админка
              </Button>
            )}

            <button
              type="button"
              onClick={() => setDemoModalOpen(true)}
              className="hidden sm:inline-flex rs-btn-glow px-4 py-2 text-xs items-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              <span>Получить демо</span>
            </button>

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

      {/* Mobile Drawer */}
      <Drawer
        opened={mobileMenuOpen}
        onClose={() => setMobileMenuOpen(false)}
        position="right"
        size="84%"
        title={<BrandMark name={brandName} />}
      >
        <div className="flex flex-col gap-5 pb-4">
          <nav className="space-y-1">
            {[
              { label: 'Блог и база знаний', action: () => openIndex(), active: true },
              { label: 'Главная страница', action: () => onGoLanding() },
              { label: 'Возможности платформы', action: () => onGoLanding('#features') },
              { label: 'Тарифы и запуск', action: () => onGoLanding('#pricing') },
            ].map((item) => (
              <button
                key={item.label}
                type="button"
                onClick={() => {
                  setMobileMenuOpen(false);
                  item.action();
                }}
                className="w-full text-left px-3.5 py-3 rounded-xl text-base font-semibold bg-transparent border-0 cursor-pointer"
                style={{ color: item.active ? 'var(--restavo-primary)' : 'var(--restavo-heading)' }}
              >
                {item.label}
              </button>
            ))}
          </nav>
          <Divider color="var(--restavo-border)" />
          <div className="space-y-2.5">
            <button
              type="button"
              onClick={() => {
                setMobileMenuOpen(false);
                setDemoModalOpen(true);
              }}
              className="rs-btn-glow w-full py-3.5 text-sm cursor-pointer"
            >
              Получить демо на вашем меню
            </button>
            <Button
              fullWidth
              variant="default"
              leftSection={user ? <Shop2BoldDuotoneIcon size={16} /> : <Login2BoldDuotoneIcon size={16} />}
              onClick={() => {
                setMobileMenuOpen(false);
                user ? onGoPortal() : onOpenAuth('login');
              }}
            >
              {user ? 'Личный кабинет' : 'Войти в кабинет'}
            </Button>
            {(!hideAdminOnLanding || isAdminUser) && (
              <Button
                fullWidth
                variant="light"
                leftSection={<ShieldUserBoldDuotoneIcon size={16} />}
                onClick={() => {
                  setMobileMenuOpen(false);
                  isAdminUser ? onGoAdmin() : onOpenAuth('admin');
                }}
              >
                Админ-панель
              </Button>
            )}
          </div>
        </div>
      </Drawer>

      {/* =====================================================================
          MAIN CONTENT: INDEX OR ARTICLE READER
         ===================================================================== */}
      <main id="content" className="flex-1">
        {!activeSlug ? (
          /* ================= BLOG INDEX VIEW (restarapp.com/blog/) ================= */
          <div className="max-w-[1220px] mx-auto px-4 sm:px-6 py-8 sm:py-12 space-y-8 sm:space-y-10">
            {/* Editorial Header + Search */}
            <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6">
              <div className="space-y-3 max-w-2xl">
                <div className="flex items-center gap-2 text-xs font-semibold" style={{ color: 'var(--restavo-primary)' }}>
                  <Book2BoldDuotoneIcon size={16} />
                  <span>{domainConfig.blog_domain}</span>
                </div>
                <h1
                  className="text-3xl sm:text-4xl lg:text-[44px] font-extrabold tracking-tight leading-[1.1] headline-balance m-0"
                  style={{ color: 'var(--restavo-heading)' }}
                >
                  Блог и база знаний для ресторанов и доставки
                </h1>
                <p className="text-sm sm:text-base leading-relaxed m-0" style={{ color: 'var(--restavo-muted)' }}>
                  Практические разборы налогов и юнит-экономики общепита, инструкции по запуску собственного сайта и Telegram Mini App, программы лояльности и реальный опыт заведений.
                </p>
              </div>

              <div className="w-full lg:w-[340px] shrink-0">
                <TextInput
                  size="md"
                  radius="md"
                  leftSection={<MagnifierBoldDuotoneIcon size={18} />}
                  placeholder="Поиск статей и инструкций..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                />
              </div>
            </div>

            {/* Interactive Category Filter Bar */}
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  setActiveCategory('');
                  setActiveTag('');
                }}
                className="px-4 py-2 rounded-xl text-xs sm:text-sm font-semibold border cursor-pointer transition-colors whitespace-nowrap shrink-0"
                style={{
                  borderColor: !activeCategory ? 'var(--restavo-primary)' : 'var(--restavo-border)',
                  backgroundColor: !activeCategory ? 'var(--restavo-primary)' : 'var(--restavo-card-bg)',
                  color: !activeCategory ? 'var(--restavo-btn-text)' : 'var(--restavo-heading)',
                }}
              >
                Все статьи
              </button>
              {categories.map((cat) => {
                const selected = activeCategory === cat.slug;
                return (
                  <button
                    key={cat.slug}
                    type="button"
                    onClick={() => {
                      setActiveCategory(selected ? '' : cat.slug);
                      setActiveTag('');
                    }}
                    className="px-4 py-2 rounded-xl text-xs sm:text-sm font-semibold border cursor-pointer transition-colors whitespace-nowrap shrink-0"
                    style={{
                      borderColor: selected ? 'var(--restavo-primary)' : 'var(--restavo-border)',
                      backgroundColor: selected ? 'var(--restavo-primary)' : 'var(--restavo-card-bg)',
                      color: selected ? 'var(--restavo-btn-text)' : 'var(--restavo-heading)',
                    }}
                  >
                    {cat.name}
                    <span className="ml-1.5 opacity-70 font-mono-num">{cat.posts_count}</span>
                  </button>
                );
              })}

              {activeTag && (
                <button
                  type="button"
                  onClick={() => setActiveTag('')}
                  className="px-3.5 py-2 rounded-xl text-xs font-semibold border cursor-pointer inline-flex items-center gap-1.5"
                  style={{
                    borderColor: 'var(--restavo-primary)',
                    backgroundColor: 'color-mix(in srgb, var(--restavo-primary) 12%, transparent)',
                    color: 'var(--restavo-primary)',
                  }}
                >
                  <TagBoldDuotoneIcon size={14} />
                  <span>Тег: {activeTag} ×</span>
                </button>
              )}
            </div>

            {loadingList ? (
              <div className="space-y-6">
                <Skeleton height={320} radius="lg" />
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                  <Skeleton height={340} radius="lg" />
                  <Skeleton height={340} radius="lg" />
                  <Skeleton height={340} radius="lg" />
                </div>
              </div>
            ) : posts.length === 0 ? (
              <div className="restavo-surface p-10 text-center space-y-3">
                <Book2BoldDuotoneIcon size={36} color="var(--restavo-muted)" className="mx-auto" />
                <div className="text-lg font-bold" style={{ color: 'var(--restavo-heading)' }}>
                  По вашему запросу статей не найдено
                </div>
                <p className="text-sm m-0" style={{ color: 'var(--restavo-muted)' }}>
                  Попробуйте сбросить фильтры или ввести другое ключевое слово.
                </p>
                <div className="pt-2">
                  <Button
                    variant="default"
                    onClick={() => {
                      setActiveCategory('');
                      setActiveTag('');
                      setSearchQuery('');
                    }}
                  >
                    Показать все статьи
                  </Button>
                </div>
              </div>
            ) : (
              <>
                {/* Lead / Featured Big Card (b-card--big from restarapp.com/blog/) */}
                {featuredPost && (
                  <article
                    onClick={() => openArticle(featuredPost.slug)}
                    className="restavo-surface overflow-hidden grid grid-cols-1 lg:grid-cols-12 cursor-pointer group transition-transform duration-200 hover:-translate-y-0.5"
                  >
                    <div className="lg:col-span-7 aspect-[16/10] lg:aspect-auto lg:min-h-[340px] overflow-hidden bg-black/5">
                      <CoverImage
                        src={featuredPost.cover_image}
                        alt={featuredPost.cover_alt || featuredPost.title}
                        title={featuredPost.title}
                        category={featuredPost.category_name}
                        eager
                        className="transition-transform duration-300 group-hover:scale-[1.03]"
                      />
                    </div>
                    <div className="lg:col-span-5 p-6 sm:p-8 flex flex-col justify-between gap-5">
                      <div className="space-y-3.5">
                        <div className="flex flex-wrap items-center gap-2 text-xs font-semibold">
                          <span style={{ color: 'var(--restavo-primary)' }}>{featuredPost.category_name}</span>
                          {featuredPost.is_pinned && (
                            <>
                              <span style={{ color: 'var(--restavo-muted)' }}>·</span>
                              <span className="inline-flex items-center gap-1" style={{ color: 'var(--restavo-muted)' }}>
                                <PinBoldDuotoneIcon size={13} />
                                Закреплено
                              </span>
                            </>
                          )}
                        </div>
                        <h2
                          className="text-xl sm:text-2xl font-extrabold leading-snug tracking-tight m-0 group-hover:underline decoration-2 underline-offset-4"
                          style={{ color: 'var(--restavo-heading)' }}
                        >
                          {featuredPost.title}
                        </h2>
                        <p
                          className="text-sm sm:text-[15px] leading-relaxed line-clamp-4 m-0"
                          style={{ color: 'var(--restavo-muted)' }}
                        >
                          {featuredPost.excerpt}
                        </p>
                      </div>
                      <div
                        className="flex items-center justify-between gap-3 pt-4 border-t text-xs font-medium"
                        style={{ borderColor: 'var(--restavo-border)', color: 'var(--restavo-muted)' }}
                      >
                        <div className="flex items-center gap-2 font-mono-num">
                          <time dateTime={featuredPost.published_at}>{formatRuBlogDate(featuredPost.published_at)}</time>
                          <span>·</span>
                          <span>{featuredPost.reading_time_min} мин</span>
                        </div>
                        <span className="font-bold inline-flex items-center gap-1" style={{ color: 'var(--restavo-primary)' }}>
                          Читать <ArrowRightBoldDuotoneIcon size={14} />
                        </span>
                      </div>
                    </div>
                  </article>
                )}

                {/* 3-Column Editorial Grid (b-grid) */}
                {gridPosts.length > 0 && (
                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                    {gridPosts.map((post) => (
                      <article
                        key={post.id}
                        onClick={() => openArticle(post.slug)}
                        className="restavo-surface overflow-hidden flex flex-col cursor-pointer group transition-transform duration-200 hover:-translate-y-0.5"
                      >
                        <div className="aspect-[16/9] overflow-hidden bg-black/5 shrink-0">
                          <CoverImage
                            src={post.cover_image}
                            alt={post.cover_alt || post.title}
                            title={post.title}
                            category={post.category_name}
                            className="transition-transform duration-300 group-hover:scale-[1.03]"
                          />
                        </div>
                        <div className="p-5 sm:p-6 flex flex-col justify-between flex-1 gap-4">
                          <div className="space-y-2.5">
                            <div className="flex flex-wrap items-center gap-2 text-xs font-semibold">
                              <span style={{ color: 'var(--restavo-primary)' }}>{post.category_name}</span>
                              {post.is_pinned && (
                                <>
                                  <span style={{ color: 'var(--restavo-muted)' }}>·</span>
                                  <span className="inline-flex items-center gap-1" style={{ color: 'var(--restavo-muted)' }}>
                                    <PinBoldDuotoneIcon size={12} />
                                    Закреплено
                                  </span>
                                </>
                              )}
                            </div>
                            <h3
                              className="text-base sm:text-[17px] font-bold leading-snug m-0 group-hover:underline decoration-2 underline-offset-4"
                              style={{ color: 'var(--restavo-heading)' }}
                            >
                              {post.title}
                            </h3>
                            <p
                              className="text-xs sm:text-sm leading-relaxed line-clamp-3 m-0"
                              style={{ color: 'var(--restavo-muted)' }}
                            >
                              {post.excerpt}
                            </p>
                          </div>
                          <div
                            className="flex items-center justify-between gap-2 pt-3 border-t text-xs font-mono-num"
                            style={{ borderColor: 'var(--restavo-border)', color: 'var(--restavo-muted)' }}
                          >
                            <span>
                              {formatRuBlogDate(post.published_at)} · {post.reading_time_min} мин
                            </span>
                            <span className="inline-flex items-center gap-1">
                              <EyeBoldDuotoneIcon size={13} />
                              {post.views_count}
                            </span>
                          </div>
                        </div>
                      </article>
                    ))}
                  </div>
                )}
              </>
            )}

            {/* Bottom Conversion Banner */}
            <section
              className="restavo-surface p-6 sm:p-10 flex flex-col md:flex-row md:items-center justify-between gap-6"
              style={{
                background:
                  'radial-gradient(ellipse 60% 70% at 90% 20%, color-mix(in srgb, var(--restavo-primary) 16%, transparent), transparent 68%), var(--restavo-card-bg)',
              }}
            >
              <div className="space-y-2 max-w-xl">
                <div className="text-xs font-bold" style={{ color: 'var(--restavo-primary)' }}>
                  {brandName} для ресторанов и доставки
                </div>
                <h2 className="text-2xl sm:text-3xl font-extrabold leading-tight m-0" style={{ color: 'var(--restavo-heading)' }}>
                  Запустите своё приложение и сайт доставки за 3–7 дней
                </h2>
                <p className="text-sm m-0 leading-relaxed" style={{ color: 'var(--restavo-muted)' }}>
                  Покажем живое демо на вашем меню, рассчитаем экономию на комиссиях агрегаторов и поможем с запуском под ключ.
                </p>
              </div>
              <div className="flex flex-wrap gap-3 shrink-0">
                <button
                  type="button"
                  onClick={() => setDemoModalOpen(true)}
                  className="rs-btn-glow px-6 py-3.5 text-sm inline-flex items-center gap-2 cursor-pointer whitespace-nowrap"
                >
                  <Rocket2BoldDuotoneIcon size={18} />
                  <span>Получить демо</span>
                </button>
                <button
                  type="button"
                  onClick={() => onGoLanding('#pricing')}
                  className="rs-btn-ghost px-5 py-3.5 text-sm cursor-pointer whitespace-nowrap"
                >
                  Смотреть тарифы
                </button>
              </div>
            </section>
          </div>
        ) : (
          /* ================= ARTICLE READER VIEW (restarapp.com/blog/:slug/) ================= */
          <div className="max-w-[1220px] mx-auto px-4 sm:px-6 py-6 sm:py-10 space-y-10">
            {loadingArticle ? (
              <div className="space-y-6">
                <Skeleton height={24} width={280} />
                <Skeleton height={52} />
                <Skeleton height={420} radius="lg" />
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
                  <Skeleton className="lg:col-span-3" height={280} radius="lg" />
                  <Skeleton className="lg:col-span-9" height={480} radius="lg" />
                </div>
              </div>
            ) : articleError || !article ? (
              <div className="restavo-surface p-10 text-center space-y-4">
                <div className="text-xl font-bold" style={{ color: 'var(--restavo-heading)' }}>
                  {articleError || 'Статья не найдена'}
                </div>
                <Button leftSection={<ArrowLeftBoldDuotoneIcon size={16} />} onClick={() => openIndex()}>
                  Вернуться ко всем статьям
                </Button>
              </div>
            ) : (
              <>
                {scopedCss && <style>{scopedCss}</style>}

                <article className="space-y-8">
                  {/* Breadcrumbs */}
                  <nav
                    aria-label="Хлебные крошки"
                    className="flex flex-wrap items-center gap-2 text-xs font-medium"
                    style={{ color: 'var(--restavo-muted)' }}
                  >
                    <button
                      type="button"
                      onClick={() => onGoLanding()}
                      className="bg-transparent border-0 p-0 cursor-pointer hover:underline"
                      style={{ color: 'var(--restavo-muted)' }}
                    >
                      Главная
                    </button>
                    <span>/</span>
                    <button
                      type="button"
                      onClick={() => openIndex()}
                      className="bg-transparent border-0 p-0 cursor-pointer hover:underline"
                      style={{ color: 'var(--restavo-muted)' }}
                    >
                      Блог
                    </button>
                    <span>/</span>
                    <button
                      type="button"
                      onClick={() => openIndex(article.category_slug)}
                      className="bg-transparent border-0 p-0 cursor-pointer hover:underline"
                      style={{ color: 'var(--restavo-muted)' }}
                    >
                      {article.category_name}
                    </button>
                    <span>/</span>
                    <span className="truncate max-w-[300px] sm:max-w-[460px]" style={{ color: 'var(--restavo-heading)' }}>
                      {article.title}
                    </span>
                  </nav>

                  {/* Article Header + Full-Width Cover */}
                  <header className="space-y-5 max-w-4xl">
                    <div className="flex flex-wrap items-center gap-2 text-xs font-semibold">
                      <button
                        type="button"
                        onClick={() => openIndex(article.category_slug)}
                        className="bg-transparent border-0 p-0 cursor-pointer hover:underline"
                        style={{ color: 'var(--restavo-primary)' }}
                      >
                        {article.category_name}
                      </button>
                      {article.status !== 'published' && (
                        <>
                          <span style={{ color: 'var(--restavo-muted)' }}>·</span>
                          <span style={{ color: '#F59E0B' }}>Режим предпросмотра ({article.status})</span>
                        </>
                      )}
                    </div>

                    <h1
                      className="text-2xl sm:text-4xl lg:text-[42px] font-extrabold leading-[1.12] tracking-tight headline-balance m-0"
                      style={{ color: 'var(--restavo-heading)' }}
                    >
                      {article.title}
                    </h1>

                    {article.excerpt && (
                      <p className="text-base sm:text-lg leading-relaxed m-0" style={{ color: 'var(--restavo-muted)' }}>
                        {article.excerpt}
                      </p>
                    )}

                    <div
                      className="flex flex-wrap items-center gap-x-3 gap-y-1.5 text-xs sm:text-sm font-medium"
                      style={{ color: 'var(--restavo-muted)' }}
                    >
                      <span className="font-semibold" style={{ color: 'var(--restavo-heading)' }}>
                        {article.author_name}
                      </span>
                      {article.author_role && <span>({article.author_role})</span>}
                      <span>·</span>
                      <time dateTime={article.published_at} className="font-mono-num">
                        {formatRuBlogDate(article.published_at)}
                      </time>
                      <span>·</span>
                      <span className="inline-flex items-center gap-1 font-mono-num">
                        <ClockCircleBoldDuotoneIcon size={14} />
                        {article.reading_time_min} мин чтения
                      </span>
                      <span>·</span>
                      <span className="inline-flex items-center gap-1 font-mono-num">
                        <EyeBoldDuotoneIcon size={14} />
                        {article.views_count}
                      </span>
                    </div>
                  </header>

                  {/* Cover Image */}
                  {article.cover_image && (
                    <figure className="m-0">
                      <div className="aspect-[16/9] max-h-[520px] w-full rounded-2xl overflow-hidden border" style={{ borderColor: 'var(--restavo-border)' }}>
                        <CoverImage
                          src={article.cover_image}
                          alt={article.cover_alt || article.title}
                          title={article.title}
                          category={article.category_name}
                          eager
                        />
                      </div>
                      {article.cover_alt && (
                        <figcaption className="text-xs mt-2.5 text-center" style={{ color: 'var(--restavo-muted)' }}>
                          {article.cover_alt}
                        </figcaption>
                      )}
                    </figure>
                  )}

                  {/* 2-Column Reading Layout: Sticky Aside (TOC + CTA) + Editorial Body */}
                  <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-start">
                    {/* Sticky TOC & CTA Sidebar */}
                    <aside className="lg:col-span-4 xl:col-span-3 lg:sticky lg:top-24 space-y-5 order-1">
                      {fullToc.length > 0 && (
                        <nav
                          aria-label="Содержание статьи"
                          className="restavo-surface p-4 sm:p-5"
                        >
                          <details open className="group">
                            <summary
                              className="text-sm font-extrabold cursor-pointer list-none flex items-center justify-between"
                              style={{ color: 'var(--restavo-heading)' }}
                            >
                              <span>Содержание</span>
                              <span className="text-xs font-mono-num" style={{ color: 'var(--restavo-muted)' }}>
                                {fullToc.length}
                              </span>
                            </summary>
                            <ol className="mt-3.5 pl-4 space-y-2 text-xs sm:text-[13px] leading-snug mb-0">
                              {fullToc.map((item) => {
                                const isActive = activeHeadingId === item.id;
                                return (
                                  <li
                                    key={item.id}
                                    className={item.level === 3 ? 'ml-3 list-none' : ''}
                                  >
                                    <a
                                      href={`#${item.id}`}
                                      onClick={(e) => {
                                        e.preventDefault();
                                        const el = document.getElementById(item.id);
                                        if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
                                      }}
                                      className="no-underline hover:underline transition-colors block py-0.5"
                                      style={{
                                        color: isActive ? 'var(--restavo-primary)' : 'var(--restavo-muted)',
                                        fontWeight: isActive ? 700 : 500,
                                      }}
                                    >
                                      {item.text}
                                    </a>
                                  </li>
                                );
                              })}
                            </ol>
                          </details>
                        </nav>
                      )}

                      {/* Sticky Promo CTA Card (matching b-aside__cta) */}
                      <div
                        className="restavo-surface p-5 space-y-3"
                        style={{
                          background:
                            'radial-gradient(circle at 90% 10%, color-mix(in srgb, var(--restavo-primary) 18%, transparent), transparent 65%), var(--restavo-card-bg)',
                        }}
                      >
                        <div className="text-base font-extrabold leading-snug" style={{ color: 'var(--restavo-heading)' }}>
                          Своё приложение за 3–7 дней
                        </div>
                        <p className="text-xs leading-relaxed m-0" style={{ color: 'var(--restavo-muted)' }}>
                          Покажем живое демо сайта и Telegram Mini App на вашем меню и рассчитаем экономию на агрегаторах.
                        </p>
                        <button
                          type="button"
                          onClick={() => setDemoModalOpen(true)}
                          className="rs-btn-glow w-full py-2.5 px-4 text-xs cursor-pointer"
                        >
                          Получить демо
                        </button>
                      </div>
                    </aside>

                    {/* Main Editorial Reading Column */}
                    <div className="lg:col-span-8 xl:col-span-9 order-2 space-y-10 min-w-0">
                      <div
                        className="restavo-blog-article-scope"
                        onClick={handleArticleContentClick}
                        dangerouslySetInnerHTML={{ __html: sanitized.html }}
                      />

                      {/* FAQ Accordion Section */}
                      {article.faq_items && article.faq_items.length > 0 && (
                        <section id="faq" className="space-y-4 pt-6 border-t scroll-mt-24" style={{ borderColor: 'var(--restavo-border)' }}>
                          <h2 className="text-2xl font-extrabold m-0" style={{ color: 'var(--restavo-heading)' }}>
                            Частые вопросы
                          </h2>
                          <Accordion variant="separated" radius="md">
                            {article.faq_items.map((item, idx) => (
                              <Accordion.Item
                                key={idx}
                                value={`faq-${idx}`}
                                style={{
                                  backgroundColor: 'var(--restavo-card-bg)',
                                  border: '1px solid var(--restavo-border)',
                                }}
                              >
                                <Accordion.Control>
                                  <span className="font-bold text-sm sm:text-base" style={{ color: 'var(--restavo-heading)' }}>
                                    {item.q}
                                  </span>
                                </Accordion.Control>
                                <Accordion.Panel>
                                  <p className="text-sm leading-relaxed m-0" style={{ color: 'var(--restavo-body)' }}>
                                    {item.a}
                                  </p>
                                </Accordion.Panel>
                              </Accordion.Item>
                            ))}
                          </Accordion>
                        </section>
                      )}

                      {/* Sources Section */}
                      {article.sources && article.sources.length > 0 && (
                        <section id="istochniki" className="space-y-3 pt-6 border-t scroll-mt-24" style={{ borderColor: 'var(--restavo-border)' }}>
                          <h2 className="text-xl font-extrabold m-0" style={{ color: 'var(--restavo-heading)' }}>
                            Источники и полезные ссылки
                          </h2>
                          <ul className="space-y-2 pl-5 m-0 text-sm">
                            {article.sources.map((src, idx) => (
                              <li key={idx}>
                                {src.url.startsWith('/#') ? (
                                  <button
                                    type="button"
                                    onClick={() => onGoLanding(src.url.slice(1))}
                                    className="bg-transparent border-0 p-0 cursor-pointer underline text-left"
                                    style={{ color: 'var(--restavo-primary)' }}
                                  >
                                    {src.label}
                                  </button>
                                ) : (
                                  <a
                                    href={src.url}
                                    target={src.url.startsWith('http') ? '_blank' : undefined}
                                    rel={src.url.startsWith('http') ? 'noopener noreferrer' : undefined}
                                    style={{ color: 'var(--restavo-primary)' }}
                                  >
                                    {src.label}
                                  </a>
                                )}
                              </li>
                            ))}
                          </ul>
                        </section>
                      )}

                      {/* Tags + Share Bar */}
                      <div
                        className="pt-6 border-t flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                        style={{ borderColor: 'var(--restavo-border)' }}
                      >
                        <div className="flex flex-wrap items-center gap-2 text-xs">
                          {article.tags.map((t) => (
                            <button
                              key={t}
                              type="button"
                              onClick={() => openIndex('', t)}
                              className="px-2.5 py-1 rounded-lg border bg-transparent cursor-pointer hover:opacity-80 transition-opacity"
                              style={{ borderColor: 'var(--restavo-border)', color: 'var(--restavo-muted)' }}
                            >
                              #{t}
                            </button>
                          ))}
                        </div>

                        <div className="flex flex-wrap items-center gap-2 text-xs">
                          <span className="inline-flex items-center gap-1 font-semibold mr-1" style={{ color: 'var(--restavo-muted)' }}>
                            <ShareBoldDuotoneIcon size={14} />
                            Поделиться:
                          </span>
                          <a
                            href={`https://t.me/share/url?url=${encodedShareUrl}&text=${encodedShareTitle}`}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="px-3 py-1.5 rounded-lg border no-underline font-semibold"
                            style={{ borderColor: 'var(--restavo-border)', color: 'var(--restavo-heading)', backgroundColor: 'var(--restavo-card-bg)' }}
                          >
                            Telegram
                          </a>
                          <a
                            href={`https://vk.com/share.php?url=${encodedShareUrl}`}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="px-3 py-1.5 rounded-lg border no-underline font-semibold"
                            style={{ borderColor: 'var(--restavo-border)', color: 'var(--restavo-heading)', backgroundColor: 'var(--restavo-card-bg)' }}
                          >
                            VK
                          </a>
                          <a
                            href={`https://api.whatsapp.com/send?text=${encodedShareTitle}%20${encodedShareUrl}`}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="px-3 py-1.5 rounded-lg border no-underline font-semibold"
                            style={{ borderColor: 'var(--restavo-border)', color: 'var(--restavo-heading)', backgroundColor: 'var(--restavo-card-bg)' }}
                          >
                            WhatsApp
                          </a>
                          <button
                            type="button"
                            onClick={() => {
                              navigator.clipboard?.writeText(shareUrl).then(() => {
                                notifications.show({
                                  title: 'Ссылка скопирована',
                                  message: shareUrl,
                                  color: 'green',
                                  autoClose: 2500,
                                });
                              });
                            }}
                            className="px-3 py-1.5 rounded-lg border font-semibold inline-flex items-center gap-1 cursor-pointer"
                            style={{ borderColor: 'var(--restavo-border)', color: 'var(--restavo-heading)', backgroundColor: 'var(--restavo-card-bg)' }}
                          >
                            <CopyBoldDuotoneIcon size={13} />
                            Копировать
                          </button>
                        </div>
                      </div>
                    </div>
                  </div>
                </article>

                {/* Related Articles («Читайте также») */}
                {relatedPosts.length > 0 && (
                  <section className="pt-10 border-t space-y-6" style={{ borderColor: 'var(--restavo-border)' }}>
                    <div className="flex items-center justify-between gap-4">
                      <h2 className="text-2xl font-extrabold m-0" style={{ color: 'var(--restavo-heading)' }}>
                        Читайте также
                      </h2>
                      <button
                        type="button"
                        onClick={() => openIndex()}
                        className="text-sm font-semibold bg-transparent border-0 p-0 cursor-pointer hover:underline"
                        style={{ color: 'var(--restavo-primary)' }}
                      >
                        Все статьи →
                      </button>
                    </div>
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                      {relatedPosts.map((rel) => (
                        <article
                          key={rel.id}
                          onClick={() => openArticle(rel.slug)}
                          className="restavo-surface overflow-hidden flex flex-col cursor-pointer group transition-transform duration-200 hover:-translate-y-0.5"
                        >
                          <div className="aspect-[16/9] overflow-hidden bg-black/5">
                            <CoverImage
                              src={rel.cover_image}
                              alt={rel.cover_alt || rel.title}
                              title={rel.title}
                              category={rel.category_name}
                              className="transition-transform duration-300 group-hover:scale-[1.03]"
                            />
                          </div>
                          <div className="p-5 flex flex-col justify-between flex-1 gap-3">
                            <div className="space-y-2">
                              <div className="text-xs font-semibold" style={{ color: 'var(--restavo-primary)' }}>
                                {rel.category_name}
                              </div>
                              <h3
                                className="text-base font-bold leading-snug m-0 group-hover:underline"
                                style={{ color: 'var(--restavo-heading)' }}
                              >
                                {rel.title}
                              </h3>
                              <p className="text-xs leading-relaxed line-clamp-3 m-0" style={{ color: 'var(--restavo-muted)' }}>
                                {rel.excerpt}
                              </p>
                            </div>
                            <div className="text-xs font-mono-num pt-2" style={{ color: 'var(--restavo-muted)' }}>
                              {formatRuBlogDate(rel.published_at)} · {rel.reading_time_min} мин
                            </div>
                          </div>
                        </article>
                      ))}
                    </div>
                  </section>
                )}
              </>
            )}
          </div>
        )}
      </main>

      {/* Quiet Blog Footer */}
      <footer
        className="border-t py-10 mt-12"
        style={{
          backgroundColor: 'var(--restavo-footer-bg)',
          borderColor: 'var(--restavo-border)',
          color: '#E7E2F7',
        }}
      >
        <div className="max-w-[1220px] mx-auto px-4 sm:px-6 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-6">
          <div className="space-y-2">
            <BrandMark name={brandName} />
            <div className="text-xs text-white/60">
              Блог и база знаний для ресторанов, кафе и служб доставки · {domainConfig.blog_domain}
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-5 text-xs">
            <button
              type="button"
              onClick={() => onGoLanding()}
              className="bg-transparent border-0 p-0 cursor-pointer text-white/75 hover:text-white"
            >
              На главный сайт
            </button>
            <button
              type="button"
              onClick={() => openIndex()}
              className="bg-transparent border-0 p-0 cursor-pointer text-white/75 hover:text-white"
            >
              Все статьи
            </button>
            <button
              type="button"
              onClick={() => (user ? onGoPortal() : onOpenAuth('login'))}
              className="bg-transparent border-0 p-0 cursor-pointer text-white/75 hover:text-white"
            >
              Личный кабинет
            </button>
            <button
              type="button"
              onClick={() => setDemoModalOpen(true)}
              className="bg-transparent border-0 p-0 cursor-pointer text-white font-semibold hover:underline"
            >
              Получить демо
            </button>
          </div>
        </div>
      </footer>

      {/* Quick Demo Request Modal */}
      <Modal
        opened={demoModalOpen}
        onClose={() => setDemoModalOpen(false)}
        centered
        size="md"
        title={`Получить демо ${brandName}`}
      >
        <form onSubmit={handleSubmitDemo}>
          <Stack gap="sm">
            <Text size="xs" c="dimmed">
              Оставьте контакты — соберём демо-витрину на вашем меню и покажем, как работать без комиссий агрегаторов.
            </Text>
            <TextInput
              label="Ваше имя"
              placeholder="Александр"
              required
              value={demoName}
              onChange={(e) => setDemoName(e.target.value)}
            />
            <TextInput
              label="Телефон"
              placeholder="+7 (999) 123-45-67"
              required
              value={demoPhone}
              onChange={(e) => setDemoPhone(e.target.value)}
            />
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <TextInput
                label="Telegram (опционально)"
                placeholder="@username"
                value={demoTelegram}
                onChange={(e) => setDemoTelegram(e.target.value)}
              />
              <TextInput
                label="Название заведения"
                placeholder="Пиццерия / Кофейня"
                value={demoVenue}
                onChange={(e) => setDemoVenue(e.target.value)}
              />
            </div>
            <Textarea
              label="Комментарий"
              placeholder="Расскажите о формате заведения и задачах..."
              autosize
              minRows={3}
              value={demoComment}
              onChange={(e) => setDemoComment(e.target.value)}
            />
            <div className="flex justify-end gap-2 pt-2">
              <Button variant="default" type="button" onClick={() => setDemoModalOpen(false)}>
                Отмена
              </Button>
              <Button type="submit" loading={demoBusy} leftSection={<LinkRoundBoldDuotoneIcon size={15} />}>
                Отправить заявку
              </Button>
            </div>
          </Stack>
        </form>
      </Modal>
    </div>
  );
}
