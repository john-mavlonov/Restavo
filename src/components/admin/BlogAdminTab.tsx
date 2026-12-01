import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Button,
  Divider,
  Modal,
  NumberInput,
  SegmentedControl,
  Select,
  Skeleton,
  Stack,
  Switch,
  Text,
  Textarea,
  TextInput,
} from '@mantine/core';
import { notifications } from '@mantine/notifications';
import {
  AddCircleBoldDuotoneIcon,
  ArrowLeftBoldDuotoneIcon,
  Book2BoldDuotoneIcon,
  CheckCircleBoldDuotoneIcon,
  CodeSquareBoldDuotoneIcon,
  CopyBoldDuotoneIcon,
  EyeBoldDuotoneIcon,
  FolderWithFilesBoldDuotoneIcon,
  GalleryAddBoldDuotoneIcon,
  GlobeBoldDuotoneIcon,
  LinkRoundBoldDuotoneIcon,
  MagnifierBoldDuotoneIcon,
  PenNewSquareBoldDuotoneIcon,
  PinBoldDuotoneIcon,
  PlayCircleBoldDuotoneIcon,
  TrashBinTrashBoldDuotoneIcon,
  UploadBoldDuotoneIcon,
} from '@solar-icons/react';
import { apiRequest } from '../../api';
import { BlogCategory, BlogFaqItem, BlogPost, BlogSourceItem } from '../../types';
import {
  buildScopedBlogCss,
  buildVideoEmbedHtml,
  formatRuBlogDate,
  sanitizeBlogHtmlAndExtractToc,
  slugifyHeading,
} from '../../utils/blogSanitizer';

interface BlogAdminTabProps {
  blogDomain: string;
  onOpenPublicBlog: (slug?: string) => void;
}

type EditorMode = 'visual' | 'split' | 'code' | 'preview';
type SidePanelTab = 'publish' | 'media' | 'faq' | 'seo';

const FONT_FAMILIES = [
  { label: 'Шрифт сайта (по умолчанию)', value: '' },
  { label: 'Onest (Современный)', value: "'Onest', sans-serif" },
  { label: 'Plus Jakarta Sans', value: "'Plus Jakarta Sans', sans-serif" },
  { label: 'Manrope', value: "'Manrope', sans-serif" },
  { label: 'Playfair Display (Редакционный)', value: "'Playfair Display', Georgia, serif" },
  { label: 'Lora (Книжный)', value: "'Lora', Georgia, serif" },
  { label: 'Georgia (Классика)', value: "Georgia, 'Times New Roman', serif" },
  { label: 'JetBrains Mono (Код)', value: "'JetBrains Mono', ui-monospace, monospace" },
];

const FONT_SIZES = [
  { label: '13 px', value: '13px' },
  { label: '15 px', value: '15px' },
  { label: '16.5 px (Стандарт)', value: '16.5px' },
  { label: '18 px', value: '18px' },
  { label: '20 px', value: '20px' },
  { label: '24 px', value: '24px' },
  { label: '28 px', value: '28px' },
  { label: '34 px', value: '34px' },
];

const LINE_HEIGHTS = [
  { label: 'Интервал 1.4', value: '1.4' },
  { label: 'Интервал 1.6', value: '1.6' },
  { label: 'Интервал 1.75', value: '1.75' },
  { label: 'Интервал 2.0', value: '2.0' },
];

const BUILTIN_COVERS = [
  { label: 'Налоги и финансы кафе', url: '/blog-covers/restaurant-taxes.jpg' },
  { label: 'Касса и приложение кафе', url: '/blog-covers/cafe-app.jpg' },
  { label: 'Собственная доставка еды', url: '/blog-covers/food-delivery.jpg' },
  { label: 'Лояльность и гости кофейни', url: '/blog-covers/loyalty-crm.jpg' },
];

const CSS_PRESETS: Array<{ label: string; css: string }> = [
  {
    label: 'Сетка из 2 колонок',
    css: `.custom-grid-2 {\n  display: grid;\n  grid-template-columns: repeat(auto-fit, minmax(240px, 1fr));\n  gap: 16px;\n  margin: 24px 0;\n}\n.custom-grid-2 > div {\n  padding: 18px;\n  border-radius: 14px;\n  border: 1px solid var(--restavo-border);\n  background: var(--restavo-section-bg);\n}`,
  },
  {
    label: 'Акцентная цифра',
    css: `.metric-box {\n  padding: 20px 24px;\n  border-radius: 16px;\n  background: color-mix(in srgb, var(--restavo-primary) 10%, var(--restavo-card-bg));\n  border: 1px solid color-mix(in srgb, var(--restavo-primary) 35%, transparent);\n  margin: 20px 0;\n}\n.metric-box__num {\n  font-size: 32px;\n  font-weight: 800;\n  color: var(--restavo-primary);\n}`,
  },
];

function fileToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Не удалось прочитать файл'));
    reader.readAsDataURL(file);
  });
}

export function BlogAdminTab({ blogDomain, onOpenPublicBlog }: BlogAdminTabProps) {
  const [loading, setLoading] = useState(true);
  const [posts, setPosts] = useState<BlogPost[]>([]);
  const [categories, setCategories] = useState<BlogCategory[]>([]);
  const [stats, setStats] = useState({ total: 0, published: 0, draft: 0, pinned: 0, totalViews: 0 });

  // Filters in list view
  const [search, setSearch] = useState('');
  const [filterCat, setFilterCat] = useState<string>('');
  const [filterStatus, setFilterStatus] = useState<'all' | 'published' | 'draft' | 'pinned'>('all');

  // Category Manager Modal
  const [catModalOpen, setCatModalOpen] = useState(false);
  const [newCatName, setNewCatName] = useState('');
  const [newCatSlug, setNewCatSlug] = useState('');
  const [newCatDesc, setNewCatDesc] = useState('');
  const [savingCat, setSavingCat] = useState(false);

  // Active Article Editor State (null = list view)
  const [editingId, setEditingId] = useState<number | 'new' | null>(null);
  const [editorMode, setEditorMode] = useState<EditorMode>('visual');
  const [sideTab, setSideTab] = useState<SidePanelTab>('publish');
  const [savingPost, setSavingPost] = useState(false);
  const [uploadingMedia, setUploadingMedia] = useState(false);

  // Form fields
  const [title, setTitle] = useState('');
  const [slug, setSlug] = useState('');
  const [slugTouched, setSlugTouched] = useState(false);
  const [excerpt, setExcerpt] = useState('');
  const [contentHtml, setContentHtml] = useState('');
  const [customCss, setCustomCss] = useState('');
  const [coverImage, setCoverImage] = useState('');
  const [coverAlt, setCoverAlt] = useState('');
  const [categorySlug, setCategorySlug] = useState('prilozhenie-i-sajt');
  const [tagsText, setTagsText] = useState('');
  const [authorName, setAuthorName] = useState('Команда RESTAVO');
  const [authorRole, setAuthorRole] = useState('Редакция');
  const [readingTime, setReadingTime] = useState<number | string>(5);
  const [status, setStatus] = useState<'published' | 'draft' | 'archived'>('draft');
  const [isPinned, setIsPinned] = useState(false);
  const [publishedAt, setPublishedAt] = useState('');
  const [seoTitle, setSeoTitle] = useState('');
  const [seoDescription, setSeoDescription] = useState('');
  const [seoKeywords, setSeoKeywords] = useState('');
  const [faqItems, setFaqItems] = useState<BlogFaqItem[]>([]);
  const [sources, setSources] = useState<BlogSourceItem[]>([]);

  // WYSIWYG refs & saved selection range
  const editorRef = useRef<HTMLDivElement | null>(null);
  const savedRangeRef = useRef<Range | null>(null);

  // Insert Modals inside Editor
  const [imgModalOpen, setImgModalOpen] = useState(false);
  const [imgUrl, setImgUrl] = useState('');
  const [imgAlt, setImgAlt] = useState('');
  const [imgCaption, setImgCaption] = useState('');
  const [imgWidth, setImgWidth] = useState('100%');
  const [imgRadius, setImgRadius] = useState('16px');
  const [imgAlign, setImgAlign] = useState<'center' | 'left' | 'right'>('center');

  const [videoModalOpen, setVideoModalOpen] = useState(false);
  const [videoUrl, setVideoUrl] = useState('');
  const [videoCaption, setVideoCaption] = useState('');

  const [linkModalOpen, setLinkModalOpen] = useState(false);
  const [linkUrl, setLinkUrl] = useState('');
  const [linkText, setLinkText] = useState('');
  const [linkBlank, setLinkBlank] = useState(true);

  const [tableModalOpen, setTableModalOpen] = useState(false);
  const [tableRows, setTableRows] = useState<number | string>(3);
  const [tableCols, setTableCols] = useState<number | string>(3);

  const [spacingModalOpen, setSpacingModalOpen] = useState(false);
  const [boxPadY, setBoxPadY] = useState<number | string>(20);
  const [boxPadX, setBoxPadX] = useState<number | string>(24);
  const [boxMarginY, setBoxMarginY] = useState<number | string>(24);
  const [boxRadius, setBoxRadius] = useState<number | string>(16);
  const [boxBg, setBoxBg] = useState<'surface' | 'accent' | 'transparent'>('surface');
  const [boxContent, setBoxContent] = useState('Текст внутри блока с настраиваемыми отступами и фоном.');

  const [htmlSnippetModalOpen, setHtmlSnippetModalOpen] = useState(false);
  const [htmlSnippet, setHtmlSnippet] = useState('<div class="custom-grid-2">\n  <div><strong>Колонка 1</strong><p>Описание первого блока</p></div>\n  <div><strong>Колонка 2</strong><p>Описание второго блока</p></div>\n</div>');

  const loadBlogOverview = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiRequest<{
        posts: BlogPost[];
        categories: BlogCategory[];
        stats: { total: number; published: number; draft: number; pinned: number; totalViews: number };
      }>('/api/admin/blog/overview');
      setPosts(res.posts || []);
      setCategories(res.categories || []);
      setStats(res.stats || { total: 0, published: 0, draft: 0, pinned: 0, totalViews: 0 });
    } catch (err: any) {
      notifications.show({ title: 'Ошибка загрузки блога', message: err.message, color: 'red' });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadBlogOverview();
  }, [loadBlogOverview]);

  // Sync visual contentEditable DOM whenever opening editor or switching back to visual mode
  useEffect(() => {
    if (editingId !== null && editorMode === 'visual' && editorRef.current) {
      if (editorRef.current.innerHTML !== contentHtml) {
        editorRef.current.innerHTML = contentHtml || '<p><br></p>';
      }
    }
  }, [editingId, editorMode]);

  function openNewPostEditor() {
    setEditingId('new');
    setEditorMode('visual');
    setSideTab('publish');
    setTitle('');
    setSlug('');
    setSlugTouched(false);
    setExcerpt('');
    setContentHtml('<p>Начните писать статью или вставьте готовые блоки с панели инструментов выше...</p>');
    setCustomCss('');
    setCoverImage('/blog-covers/cafe-app.jpg');
    setCoverAlt('');
    setCategorySlug(categories[0]?.slug || 'prilozhenie-i-sajt');
    setTagsText('ресторан, доставка, автоматизация');
    setAuthorName('Команда RESTAVO');
    setAuthorRole('Редакция');
    setReadingTime(5);
    setStatus('draft');
    setIsPinned(false);
    setPublishedAt(new Date().toISOString().slice(0, 10));
    setSeoTitle('');
    setSeoDescription('');
    setSeoKeywords('');
    setFaqItems([]);
    setSources([]);
  }

  function openPostEditor(post: BlogPost) {
    setEditingId(post.id);
    setEditorMode('visual');
    setSideTab('publish');
    setTitle(post.title);
    setSlug(post.slug);
    setSlugTouched(true);
    setExcerpt(post.excerpt);
    setContentHtml(post.content_html);
    setCustomCss(post.custom_css || '');
    setCoverImage(post.cover_image || '');
    setCoverAlt(post.cover_alt || '');
    setCategorySlug(post.category_slug || categories[0]?.slug || 'prilozhenie-i-sajt');
    setTagsText((post.tags || []).join(', '));
    setAuthorName(post.author_name || 'Команда RESTAVO');
    setAuthorRole(post.author_role || '');
    setReadingTime(post.reading_time_min || 5);
    setStatus(post.status);
    setIsPinned(Boolean(post.is_pinned));
    setPublishedAt((post.published_at || new Date().toISOString()).slice(0, 10));
    setSeoTitle(post.seo_title || '');
    setSeoDescription(post.seo_description || '');
    setSeoKeywords(post.seo_keywords || '');
    setFaqItems(Array.isArray(post.faq_items) ? post.faq_items : []);
    setSources(Array.isArray(post.sources) ? post.sources : []);
  }

  function saveSelection() {
    const sel = window.getSelection();
    if (sel && sel.rangeCount > 0 && editorRef.current?.contains(sel.anchorNode)) {
      savedRangeRef.current = sel.getRangeAt(0).cloneRange();
    }
  }

  function restoreSelection() {
    const sel = window.getSelection();
    if (savedRangeRef.current && sel && editorRef.current) {
      editorRef.current.focus();
      sel.removeAllRanges();
      sel.addRange(savedRangeRef.current);
    } else if (editorRef.current) {
      editorRef.current.focus();
    }
  }

  function syncVisualToState() {
    if (editorRef.current) {
      setContentHtml(editorRef.current.innerHTML);
    }
  }

  function execCmd(command: string, value?: string) {
    if (editorMode !== 'visual') return;
    restoreSelection();
    document.execCommand(command, false, value);
    syncVisualToState();
    saveSelection();
  }

  function applyInlineStyleToSelection(styleProp: 'fontFamily' | 'fontSize' | 'lineHeight', value: string) {
    if (editorMode !== 'visual') return;
    restoreSelection();
    const sel = window.getSelection();
    if (!sel || sel.rangeCount === 0) return;

    if (styleProp === 'lineHeight') {
      // Apply line-height to the closest block element
      let node: Node | null = sel.anchorNode;
      while (node && node !== editorRef.current) {
        if (node instanceof HTMLElement && /^(P|DIV|LI|BLOCKQUOTE|H[1-6]|ASIDE)$/.test(node.tagName)) {
          node.style.lineHeight = value;
          syncVisualToState();
          return;
        }
        node = node.parentNode;
      }
      if (editorRef.current) {
        editorRef.current.style.lineHeight = value;
      }
      return;
    }

    const range = sel.getRangeAt(0);
    if (range.collapsed) {
      // Apply to enclosing paragraph if no text selected
      let node: Node | null = range.startContainer;
      while (node && node !== editorRef.current) {
        if (node instanceof HTMLElement && /^(P|DIV|LI|H[1-6]|BLOCKQUOTE)$/.test(node.tagName)) {
          node.style[styleProp] = value;
          syncVisualToState();
          return;
        }
        node = node.parentNode;
      }
      return;
    }

    const span = document.createElement('span');
    span.style[styleProp] = value;
    try {
      span.appendChild(range.extractContents());
      range.insertNode(span);
      sel.removeAllRanges();
      const newRange = document.createRange();
      newRange.selectNodeContents(span);
      sel.addRange(newRange);
      savedRangeRef.current = newRange.cloneRange();
    } catch {
      // fallback
    }
    syncVisualToState();
  }

  function insertHtmlAtCursor(htmlSnippetToInsert: string) {
    if (editorMode === 'visual' && editorRef.current) {
      restoreSelection();
      document.execCommand('insertHTML', false, htmlSnippetToInsert);
      syncVisualToState();
      saveSelection();
    } else {
      setContentHtml((prev) => `${prev}\n${htmlSnippetToInsert}\n`);
    }
  }

  async function uploadMediaFile(file: File, kind: 'image' | 'video'): Promise<string | null> {
    setUploadingMedia(true);
    try {
      const dataUrl = await fileToDataUrl(file);
      const res = await apiRequest<{ ok: boolean; url: string }>('/api/admin/blog/upload', {
        method: 'POST',
        body: { dataUrl, kind },
      });
      notifications.show({
        title: kind === 'video' ? 'Видео загружено' : 'Изображение загружено',
        message: 'Файл сохранён на сервере и готов к вставке в статью.',
        color: 'green',
        autoClose: 2500,
      });
      return res.url;
    } catch (err: any) {
      notifications.show({ title: 'Ошибка загрузки файла', message: err.message, color: 'red' });
      return null;
    } finally {
      setUploadingMedia(false);
    }
  }

  function handleInsertImage() {
    if (!imgUrl.trim()) {
      notifications.show({ title: 'Укажите фото', message: 'Загрузите файл или вставьте ссылку на изображение.', color: 'yellow' });
      return;
    }
    const safeUrl = imgUrl.trim().replace(/"/g, '&quot;');
    const safeAlt = imgAlt.trim().replace(/"/g, '&quot;');
    const marginStyle =
      imgAlign === 'center' ? 'margin: 0 auto;' : imgAlign === 'right' ? 'margin-left: auto;' : '';
    const figCap = imgCaption.trim()
      ? `<figcaption>${imgCaption.trim().replace(/</g, '&lt;').replace(/>/g, '&gt;')}</figcaption>`
      : '';
    const snippet = `<figure class="b-figure"><img src="${safeUrl}" alt="${safeAlt}" style="width:${imgWidth}; border-radius:${imgRadius}; ${marginStyle}" />${figCap}</figure><p><br></p>`;
    insertHtmlAtCursor(snippet);
    setImgModalOpen(false);
    setImgUrl('');
    setImgAlt('');
    setImgCaption('');
  }

  function handleInsertVideo() {
    const built = buildVideoEmbedHtml(videoUrl, videoCaption);
    if (built.error || !built.html) {
      notifications.show({ title: 'Ошибка ссылки на видео', message: built.error || 'Проверьте URL видео', color: 'red' });
      return;
    }
    insertHtmlAtCursor(`${built.html}<p><br></p>`);
    setVideoModalOpen(false);
    setVideoUrl('');
    setVideoCaption('');
  }

  function handleInsertLink() {
    if (!linkUrl.trim()) return;
    const safeHref = linkUrl.trim().replace(/"/g, '&quot;');
    const safeLabel = (linkText.trim() || linkUrl.trim()).replace(/</g, '&lt;').replace(/>/g, '&gt;');
    const targetAttr = linkBlank ? ' target="_blank" rel="noopener noreferrer"' : '';
    insertHtmlAtCursor(`<a href="${safeHref}"${targetAttr}>${safeLabel}</a>`);
    setLinkModalOpen(false);
    setLinkUrl('');
    setLinkText('');
  }

  function handleInsertTable() {
    const r = Math.max(1, Math.min(20, Number(tableRows) || 3));
    const c = Math.max(2, Math.min(8, Number(tableCols) || 3));
    const headers = Array.from({ length: c }, (_, i) => `<th>Колонка ${i + 1}</th>`).join('');
    const bodyRows = Array.from({ length: r }, (_, ri) => {
      const cells = Array.from({ length: c }, (_, ci) => `<td>Значение ${ri + 1}.${ci + 1}</td>`).join('');
      return `<tr>${cells}</tr>`;
    }).join('');
    insertHtmlAtCursor(`<div class="b-table"><table><thead><tr>${headers}</tr></thead><tbody>${bodyRows}</tbody></table></div><p><br></p>`);
    setTableModalOpen(false);
  }

  function handleInsertSpacingBox() {
    const py = Number(boxPadY) || 20;
    const px = Number(boxPadX) || 24;
    const my = Number(boxMarginY) || 24;
    const rad = Number(boxRadius) || 16;
    const bgStyle =
      boxBg === 'accent'
        ? 'background: color-mix(in srgb, var(--restavo-primary) 10%, var(--restavo-card-bg)); border: 1px solid color-mix(in srgb, var(--restavo-primary) 32%, var(--restavo-border));'
        : boxBg === 'surface'
        ? 'background: var(--restavo-section-bg); border: 1px solid var(--restavo-border);'
        : 'background: transparent;';
    const safeText = boxContent.trim().replace(/</g, '&lt;').replace(/>/g, '&gt;');
    insertHtmlAtCursor(
      `<div style="padding:${py}px ${px}px; margin:${my}px 0; border-radius:${rad}px; ${bgStyle}"><p style="margin:0;">${safeText}</p></div><p><br></p>`
    );
    setSpacingModalOpen(false);
  }

  function insertEditorialPreset(kind: 'summary' | 'warning' | 'tip' | 'info' | 'steps' | 'cta') {
    if (kind === 'summary') {
      insertHtmlAtCursor(
        `<aside class="b-summary"><p class="b-summary__title">Коротко</p><ul><li>Ключевой тезис №1 с конкретной цифрой или выводом.</li><li>Ключевой тезис №2 для быстрого сканирования статьи.</li><li>Практическая рекомендация для владельца заведения.</li></ul></aside><p><br></p>`
      );
    } else if (kind === 'warning') {
      insertHtmlAtCursor(
        `<aside class="b-callout b-callout--warning"><p class="b-callout__title">Важное предупреждение</p><p>Обратите внимание на ограничения и подтвердите детали перед внедрением.</p></aside><p><br></p>`
      );
    } else if (kind === 'tip') {
      insertHtmlAtCursor(
        `<aside class="b-callout b-callout--tip"><p class="b-callout__title">Практический совет</p><p>Используйте этот приём, чтобы увеличить конверсию и повторные заказы гостей.</p></aside><p><br></p>`
      );
    } else if (kind === 'info') {
      insertHtmlAtCursor(
        `<aside class="b-callout b-callout--info"><p class="b-callout__title">На заметку</p><p>Дополнительное пояснение или полезный контекст по теме раздела.</p></aside><p><br></p>`
      );
    } else if (kind === 'steps') {
      insertHtmlAtCursor(
        `<ol class="b-steps"><li class="b-step"><span class="b-step__n">1</span><div><strong class="b-step__title">Первый шаг</strong><p>Опишите конкретное действие и ожидаемый результат.</p></div></li><li class="b-step"><span class="b-step__n">2</span><div><strong class="b-step__title">Второй шаг</strong><p>Продолжение инструкции по порядку.</p></div></li><li class="b-step"><span class="b-step__n">3</span><div><strong class="b-step__title">Третий шаг</strong><p>Проверка результата и запуск в работу.</p></div></li></ol><p><br></p>`
      );
    } else if (kind === 'cta') {
      insertHtmlAtCursor(
        `<div class="b-inline-cta"><div><strong style="display:block; font-size:17px; color:var(--restavo-heading); margin-bottom:4px;">Своё приложение и сайт доставки за 3–7 дней</strong><span style="font-size:14px; color:var(--restavo-muted);">Покажем демо на вашем меню и посчитаем экономию на агрегаторах</span></div><button type="button" data-demo class="rs-btn-glow" style="padding:11px 22px; font-size:14px; cursor:pointer;">Получить демо</button></div><p><br></p>`
      );
    }
  }

  async function handleSavePost(overrideStatus?: 'published' | 'draft' | 'archived') {
    const currentHtml = editorMode === 'visual' && editorRef.current ? editorRef.current.innerHTML : contentHtml;
    if (!title.trim()) {
      notifications.show({ title: 'Укажите заголовок статьи', message: 'Поле заголовка обязательно.', color: 'yellow' });
      return;
    }

    const finalStatus = overrideStatus || status;
    const tags = tagsText
      .split(',')
      .map((t) => t.trim())
      .filter(Boolean);

    const payload = {
      title: title.trim(),
      slug: slug.trim(),
      excerpt: excerpt.trim(),
      content_html: currentHtml,
      custom_css: customCss,
      cover_image: coverImage.trim(),
      cover_alt: coverAlt.trim(),
      category_slug: categorySlug,
      tags,
      author_name: authorName.trim() || 'Команда RESTAVO',
      author_role: authorRole.trim(),
      reading_time_min: Number(readingTime) || 0,
      status: finalStatus,
      is_pinned: isPinned,
      seo_title: seoTitle.trim(),
      seo_description: seoDescription.trim(),
      seo_keywords: seoKeywords.trim(),
      faq_items: faqItems.filter((f) => f.q.trim() && f.a.trim()),
      sources: sources.filter((s) => s.label.trim() && s.url.trim()),
      published_at: publishedAt ? new Date(`${publishedAt}T10:00:00Z`).toISOString() : new Date().toISOString(),
    };

    setSavingPost(true);
    try {
      if (editingId === 'new') {
        const res = await apiRequest<{ ok: boolean; post: BlogPost }>('/api/admin/blog/posts', {
          method: 'POST',
          body: payload,
        });
        setEditingId(res.post.id);
        setSlug(res.post.slug);
        setStatus(res.post.status);
        setReadingTime(res.post.reading_time_min);
        notifications.show({
          title: finalStatus === 'published' ? 'Статья опубликована' : 'Черновик создан',
          message: `«${res.post.title}» сохранена в блоге.`,
          color: 'green',
        });
      } else {
        const res = await apiRequest<{ ok: boolean; post: BlogPost }>(`/api/admin/blog/posts/${editingId}`, {
          method: 'PATCH',
          body: payload,
        });
        setSlug(res.post.slug);
        setStatus(res.post.status);
        setReadingTime(res.post.reading_time_min);
        notifications.show({
          title: 'Статья сохранена',
          message: `Изменения в «${res.post.title}» применены.`,
          color: 'green',
        });
      }
      await loadBlogOverview();
    } catch (err: any) {
      notifications.show({ title: 'Ошибка сохранения статьи', message: err.message, color: 'red' });
    } finally {
      setSavingPost(false);
    }
  }

  async function handleQuickTogglePublish(post: BlogPost) {
    const nextStatus = post.status === 'published' ? 'draft' : 'published';
    try {
      await apiRequest(`/api/admin/blog/posts/${post.id}`, {
        method: 'PATCH',
        body: { status: nextStatus },
      });
      notifications.show({
        title: nextStatus === 'published' ? 'Статья опубликована' : 'Переведена в черновик',
        message: post.title,
        color: 'green',
      });
      loadBlogOverview();
    } catch (err: any) {
      notifications.show({ title: 'Ошибка', message: err.message, color: 'red' });
    }
  }

  async function handleQuickTogglePin(post: BlogPost) {
    try {
      await apiRequest(`/api/admin/blog/posts/${post.id}`, {
        method: 'PATCH',
        body: { is_pinned: !post.is_pinned },
      });
      notifications.show({
        title: !post.is_pinned ? 'Статья закреплена наверху' : 'Статья откреплена',
        message: post.title,
      });
      loadBlogOverview();
    } catch (err: any) {
      notifications.show({ title: 'Ошибка', message: err.message, color: 'red' });
    }
  }

  async function handleDuplicatePost(post: BlogPost) {
    try {
      await apiRequest(`/api/admin/blog/posts/${post.id}/duplicate`, { method: 'POST' });
      notifications.show({ title: 'Копия создана', message: 'Черновик добавлен в список статей.', color: 'green' });
      loadBlogOverview();
    } catch (err: any) {
      notifications.show({ title: 'Ошибка копирования', message: err.message, color: 'red' });
    }
  }

  async function handleDeletePost(post: BlogPost) {
    try {
      await apiRequest(`/api/admin/blog/posts/${post.id}`, { method: 'DELETE' });
      notifications.show({ title: 'Статья удалена', message: post.title });
      if (editingId === post.id) setEditingId(null);
      loadBlogOverview();
    } catch (err: any) {
      notifications.show({ title: 'Ошибка удаления', message: err.message, color: 'red' });
    }
  }

  async function handleAddCategory(e: React.FormEvent) {
    e.preventDefault();
    if (!newCatName.trim()) return;
    setSavingCat(true);
    try {
      const res = await apiRequest<{ ok: boolean; categories: BlogCategory[] }>('/api/admin/blog/categories', {
        method: 'POST',
        body: {
          name: newCatName.trim(),
          slug: newCatSlug.trim(),
          description: newCatDesc.trim(),
          sort_order: categories.length + 1,
        },
      });
      setCategories(res.categories || []);
      setNewCatName('');
      setNewCatSlug('');
      setNewCatDesc('');
      notifications.show({ title: 'Рубрика добавлена', message: newCatName.trim(), color: 'green' });
    } catch (err: any) {
      notifications.show({ title: 'Ошибка создания рубрики', message: err.message, color: 'red' });
    } finally {
      setSavingCat(false);
    }
  }

  async function handleDeleteCategory(cat: BlogCategory) {
    try {
      const res = await apiRequest<{ ok: boolean; categories: BlogCategory[] }>(
        `/api/admin/blog/categories/${cat.id}`,
        { method: 'DELETE' }
      );
      setCategories(res.categories || []);
      notifications.show({ title: 'Рубрика удалена', message: `Статьи перенесены в основную рубрику.` });
      loadBlogOverview();
    } catch (err: any) {
      notifications.show({ title: 'Невозможно удалить рубрику', message: err.message, color: 'red' });
    }
  }

  const filteredPosts = useMemo(() => {
    return posts.filter((p) => {
      if (filterCat && p.category_slug !== filterCat) return false;
      if (filterStatus === 'published' && p.status !== 'published') return false;
      if (filterStatus === 'draft' && p.status !== 'draft') return false;
      if (filterStatus === 'pinned' && !p.is_pinned) return false;
      if (search.trim()) {
        const q = search.trim().toLowerCase();
        return (
          p.title.toLowerCase().includes(q) ||
          p.slug.toLowerCase().includes(q) ||
          p.excerpt.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [posts, filterCat, filterStatus, search]);

  const previewSanitized = useMemo(
    () => sanitizeBlogHtmlAndExtractToc(contentHtml),
    [contentHtml]
  );
  const previewCss = useMemo(
    () => buildScopedBlogCss(customCss, 'restavo-blog-article-scope'),
    [customCss]
  );

  /* =========================================================================
     VIEW 2: FULL-WORKSPACE MODERN BLOG EDITOR
     ========================================================================= */
  if (editingId !== null) {
    return (
      <div className="space-y-5">
        {previewCss && <style>{previewCss}</style>}

        {/* Top Sticky Editor Bar */}
        <div
          className="restavo-surface p-3.5 sm:p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3 sticky top-16 z-20"
        >
          <div className="flex flex-wrap items-center gap-2.5 min-w-0">
            <Button
              size="xs"
              variant="default"
              leftSection={<ArrowLeftBoldDuotoneIcon size={15} />}
              onClick={() => setEditingId(null)}
            >
              К списку статей
            </Button>
            <SegmentedControl
              size="xs"
              value={editorMode}
              onChange={(v) => {
                if (editorMode === 'visual' && editorRef.current) {
                  setContentHtml(editorRef.current.innerHTML);
                }
                setEditorMode(v as EditorMode);
              }}
              data={[
                { label: 'Визуальный', value: 'visual' },
                { label: 'Код + Превью', value: 'split' },
                { label: 'HTML / CSS', value: 'code' },
                { label: 'Предпросмотр', value: 'preview' },
              ]}
            />
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <Switch
              size="xs"
              label="Закрепить"
              checked={isPinned}
              onChange={(e) => setIsPinned(e.target.checked)}
              color="brand"
            />
            {editingId !== 'new' && slug && (
              <Button
                size="xs"
                variant="default"
                leftSection={<GlobeBoldDuotoneIcon size={14} />}
                onClick={() => onOpenPublicBlog(slug)}
              >
                Открыть в блоге
              </Button>
            )}
            <Button
              size="xs"
              variant="default"
              loading={savingPost}
              onClick={() => handleSavePost('draft')}
            >
              В черновик
            </Button>
            <Button
              size="xs"
              loading={savingPost}
              leftSection={<CheckCircleBoldDuotoneIcon size={15} />}
              onClick={() => handleSavePost(status === 'archived' ? 'archived' : 'published')}
            >
              {status === 'published' ? 'Сохранить' : 'Опубликовать'}
            </Button>
          </div>
        </div>

        {/* Main Editor Grid */}
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
          {/* Left 8 Columns: Title, Lead, Toolbar & Editor Canvas */}
          <div className="xl:col-span-8 space-y-4 min-w-0">
            <div className="restavo-surface p-4 sm:p-5 space-y-4">
              <TextInput
                size="md"
                label="Заголовок статьи (H1)"
                placeholder="Например: Налогообложение для общепита в 2026 году..."
                required
                value={title}
                onChange={(e) => {
                  const val = e.target.value;
                  setTitle(val);
                  if (!slugTouched) setSlug(slugifyHeading(val));
                }}
              />

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <TextInput
                  size="sm"
                  label={`URL-адрес (${blogDomain}/...)`}
                  placeholder="nalogooblozhenie-obshchepita"
                  value={slug}
                  onChange={(e) => {
                    setSlugTouched(true);
                    setSlug(e.target.value);
                  }}
                  styles={{ input: { fontFamily: 'ui-monospace, monospace', fontSize: '13px' } }}
                />
                <Select
                  size="sm"
                  label="Рубрика блога"
                  value={categorySlug}
                  onChange={(v) => v && setCategorySlug(v)}
                  data={categories.map((c) => ({ value: c.slug, label: c.name }))}
                />
              </div>

              <Textarea
                label="Краткий анонс / лид (отображается в карточке и под заголовком статьи)"
                placeholder="2–3 предложения о том, что читатель узнает из этой статьи..."
                autosize
                minRows={3}
                maxRows={8}
                value={excerpt}
                onChange={(e) => setExcerpt(e.target.value)}
              />
            </div>

            {/* Rich Formatting & Block Insertion Toolbar */}
            {editorMode !== 'preview' && (
              <div className="restavo-surface p-3 space-y-2.5">
                {/* Row 1: Typography, Fonts, Size, Spacing, Colors, Align, Lists */}
                <div className="flex flex-wrap items-center gap-1.5">
                  <select
                    aria-label="Стиль блока"
                    defaultValue=""
                    onChange={(e) => {
                      const v = e.target.value;
                      if (v) execCmd('formatBlock', v);
                      e.target.value = '';
                    }}
                    className="h-8 px-2.5 rounded-lg border text-xs font-semibold cursor-pointer"
                    style={{
                      borderColor: 'var(--restavo-border)',
                      backgroundColor: 'var(--restavo-section-bg)',
                      color: 'var(--restavo-heading)',
                    }}
                  >
                    <option value="">Заголовок / Текст</option>
                    <option value="P">Обычный абзац</option>
                    <option value="H2">Заголовок H2 (в содержание)</option>
                    <option value="H3">Подзаголовок H3 (в содержание)</option>
                    <option value="H4">Подзаголовок H4</option>
                    <option value="BLOCKQUOTE">Цитата</option>
                    <option value="PRE">Блок кода</option>
                  </select>

                  <select
                    aria-label="Выбор шрифта"
                    defaultValue=""
                    onChange={(e) => {
                      if (e.target.value) applyInlineStyleToSelection('fontFamily', e.target.value);
                      e.target.value = '';
                    }}
                    className="h-8 px-2.5 rounded-lg border text-xs font-medium cursor-pointer max-w-[165px]"
                    style={{
                      borderColor: 'var(--restavo-border)',
                      backgroundColor: 'var(--restavo-section-bg)',
                      color: 'var(--restavo-heading)',
                    }}
                  >
                    <option value="">Шрифт</option>
                    {FONT_FAMILIES.filter((f) => f.value).map((f) => (
                      <option key={f.value} value={f.value}>
                        {f.label}
                      </option>
                    ))}
                  </select>

                  <select
                    aria-label="Размер шрифта"
                    defaultValue=""
                    onChange={(e) => {
                      if (e.target.value) applyInlineStyleToSelection('fontSize', e.target.value);
                      e.target.value = '';
                    }}
                    className="h-8 px-2 rounded-lg border text-xs font-medium cursor-pointer"
                    style={{
                      borderColor: 'var(--restavo-border)',
                      backgroundColor: 'var(--restavo-section-bg)',
                      color: 'var(--restavo-heading)',
                    }}
                  >
                    <option value="">Размер</option>
                    {FONT_SIZES.map((s) => (
                      <option key={s.value} value={s.value}>
                        {s.label}
                      </option>
                    ))}
                  </select>

                  <select
                    aria-label="Межстрочный интервал"
                    defaultValue=""
                    onChange={(e) => {
                      if (e.target.value) applyInlineStyleToSelection('lineHeight', e.target.value);
                      e.target.value = '';
                    }}
                    className="h-8 px-2 rounded-lg border text-xs font-medium cursor-pointer"
                    style={{
                      borderColor: 'var(--restavo-border)',
                      backgroundColor: 'var(--restavo-section-bg)',
                      color: 'var(--restavo-heading)',
                    }}
                  >
                    <option value="">Интервал</option>
                    {LINE_HEIGHTS.map((l) => (
                      <option key={l.value} value={l.value}>
                        {l.label}
                      </option>
                    ))}
                  </select>

                  <div className="h-5 w-px mx-0.5" style={{ backgroundColor: 'var(--restavo-border)' }} />

                  {[
                    { label: 'B', title: 'Жирный', cmd: 'bold', cls: 'font-extrabold' },
                    { label: 'I', title: 'Курсив', cmd: 'italic', cls: 'italic' },
                    { label: 'U', title: 'Подчёркнутый', cmd: 'underline', cls: 'underline' },
                    { label: 'S', title: 'Зачёркнутый', cmd: 'strikeThrough', cls: 'line-through' },
                  ].map((btn) => (
                    <button
                      key={btn.cmd}
                      type="button"
                      title={btn.title}
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={() => execCmd(btn.cmd)}
                      className={`h-8 min-w-8 px-2 rounded-lg border text-xs cursor-pointer ${btn.cls}`}
                      style={{
                        borderColor: 'var(--restavo-border)',
                        backgroundColor: 'var(--restavo-card-bg)',
                        color: 'var(--restavo-heading)',
                      }}
                    >
                      {btn.label}
                    </button>
                  ))}

                  <label
                    title="Цвет текста"
                    className="h-8 px-2 rounded-lg border text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
                    style={{
                      borderColor: 'var(--restavo-border)',
                      backgroundColor: 'var(--restavo-card-bg)',
                      color: 'var(--restavo-heading)',
                    }}
                  >
                    <span>A</span>
                    <input
                      type="color"
                      defaultValue="#7C56F1"
                      onChange={(e) => execCmd('foreColor', e.target.value)}
                      className="w-4 h-4 p-0 border-0 bg-transparent cursor-pointer"
                    />
                  </label>

                  <label
                    title="Выделение цветом"
                    className="h-8 px-2 rounded-lg border text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
                    style={{
                      borderColor: 'var(--restavo-border)',
                      backgroundColor: 'var(--restavo-card-bg)',
                      color: 'var(--restavo-heading)',
                    }}
                  >
                    <span>Фон</span>
                    <input
                      type="color"
                      defaultValue="#FEF08A"
                      onChange={(e) => execCmd('hiliteColor', e.target.value)}
                      className="w-4 h-4 p-0 border-0 bg-transparent cursor-pointer"
                    />
                  </label>

                  <div className="h-5 w-px mx-0.5" style={{ backgroundColor: 'var(--restavo-border)' }} />

                  {[
                    { label: '≡←', title: 'По левому краю', cmd: 'justifyLeft' },
                    { label: '≡↔', title: 'По центру', cmd: 'justifyCenter' },
                    { label: '≡→', title: 'По правому краю', cmd: 'justifyRight' },
                    { label: '• Список', title: 'Маркированный список', cmd: 'insertUnorderedList' },
                    { label: '1. Список', title: 'Нумерованный список', cmd: 'insertOrderedList' },
                    { label: 'Очистить', title: 'Сбросить форматирование', cmd: 'removeFormat' },
                  ].map((btn) => (
                    <button
                      key={btn.cmd}
                      type="button"
                      title={btn.title}
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={() => execCmd(btn.cmd)}
                      className="h-8 px-2 rounded-lg border text-xs font-medium cursor-pointer"
                      style={{
                        borderColor: 'var(--restavo-border)',
                        backgroundColor: 'var(--restavo-card-bg)',
                        color: 'var(--restavo-heading)',
                      }}
                    >
                      {btn.label}
                    </button>
                  ))}
                </div>

                {/* Row 2: Media (Photo/Video/Link), Spacing Container, Restarapp Editorial Blocks, HTML */}
                <div
                  className="flex flex-wrap items-center gap-1.5 pt-2 border-t"
                  style={{ borderColor: 'var(--restavo-border)' }}
                >
                  <Button
                    size="compact-xs"
                    variant="light"
                    leftSection={<GalleryAddBoldDuotoneIcon size={14} />}
                    onClick={() => {
                      saveSelection();
                      setImgModalOpen(true);
                    }}
                  >
                    Фото
                  </Button>
                  <Button
                    size="compact-xs"
                    variant="light"
                    leftSection={<PlayCircleBoldDuotoneIcon size={14} />}
                    onClick={() => {
                      saveSelection();
                      setVideoModalOpen(true);
                    }}
                  >
                    Видео
                  </Button>
                  <Button
                    size="compact-xs"
                    variant="default"
                    leftSection={<LinkRoundBoldDuotoneIcon size={14} />}
                    onClick={() => {
                      saveSelection();
                      const selText = window.getSelection()?.toString() || '';
                      setLinkText(selText);
                      setLinkModalOpen(true);
                    }}
                  >
                    Ссылка
                  </Button>
                  <Button
                    size="compact-xs"
                    variant="default"
                    onClick={() => {
                      saveSelection();
                      setTableModalOpen(true);
                    }}
                  >
                    Таблица
                  </Button>
                  <Button
                    size="compact-xs"
                    variant="default"
                    onClick={() => {
                      saveSelection();
                      setSpacingModalOpen(true);
                    }}
                  >
                    Блок / Отступы
                  </Button>
                  <Button
                    size="compact-xs"
                    variant="default"
                    onClick={() => insertEditorialPreset('summary')}
                  >
                    + Коротко
                  </Button>
                  <Button
                    size="compact-xs"
                    variant="default"
                    onClick={() => insertEditorialPreset('steps')}
                  >
                    + Шаги 1-2-3
                  </Button>
                  <Button
                    size="compact-xs"
                    variant="default"
                    onClick={() => insertEditorialPreset('tip')}
                  >
                    + Совет
                  </Button>
                  <Button
                    size="compact-xs"
                    variant="default"
                    onClick={() => insertEditorialPreset('warning')}
                  >
                    + Внимание
                  </Button>
                  <Button
                    size="compact-xs"
                    variant="default"
                    onClick={() => insertEditorialPreset('cta')}
                  >
                    + CTA-баннер
                  </Button>
                  <Button
                    size="compact-xs"
                    variant="default"
                    leftSection={<CodeSquareBoldDuotoneIcon size={14} />}
                    onClick={() => {
                      saveSelection();
                      setHtmlSnippetModalOpen(true);
                    }}
                  >
                    HTML-блок
                  </Button>
                  <Button
                    size="compact-xs"
                    variant="default"
                    onClick={() => insertHtmlAtCursor('<hr /><p><br></p>')}
                  >
                    Разделитель
                  </Button>
                </div>
              </div>
            )}

            {/* Editor Workspace Modes */}
            {editorMode === 'visual' && (
              <div className="space-y-4">
                <div
                  ref={editorRef}
                  contentEditable
                  suppressContentEditableWarning
                  onInput={syncVisualToState}
                  onMouseUp={saveSelection}
                  onKeyUp={saveSelection}
                  className="restavo-wysiwyg restavo-blog-article-scope"
                />

                {/* Collapsible Custom CSS drawer right below visual editor */}
                <details className="restavo-surface p-4">
                  <summary
                    className="text-xs sm:text-sm font-bold cursor-pointer flex items-center justify-between"
                    style={{ color: 'var(--restavo-heading)' }}
                  >
                    <span>Пользовательский CSS статьи (изолирован внутри статьи)</span>
                    <span className="text-[11px] font-normal" style={{ color: 'var(--restavo-muted)' }}>
                      {customCss.trim() ? 'Активен' : 'Опционально'}
                    </span>
                  </summary>
                  <div className="mt-3 space-y-2.5">
                    <div className="flex flex-wrap gap-2">
                      {CSS_PRESETS.map((p) => (
                        <Button
                          key={p.label}
                          size="compact-xs"
                          variant="default"
                          onClick={() => setCustomCss((prev) => (prev ? `${prev}\n\n${p.css}` : p.css))}
                        >
                          + {p.label}
                        </Button>
                      ))}
                    </div>
                    <Textarea
                      autosize
                      minRows={5}
                      maxRows={14}
                      placeholder="/* Например: h2 { letter-spacing: -0.03em; } .my-box { padding: 24px; } */"
                      value={customCss}
                      onChange={(e) => setCustomCss(e.target.value)}
                      styles={{ input: { fontFamily: 'ui-monospace, monospace', fontSize: '12.5px' } }}
                    />
                  </div>
                </details>
              </div>
            )}

            {editorMode === 'code' && (
              <div className="space-y-4">
                <div className="restavo-surface p-4 space-y-2">
                  <div className="text-xs font-bold" style={{ color: 'var(--restavo-heading)' }}>
                    HTML-код статьи
                  </div>
                  <Textarea
                    autosize
                    minRows={16}
                    maxRows={32}
                    value={contentHtml}
                    onChange={(e) => setContentHtml(e.target.value)}
                    styles={{ input: { fontFamily: 'ui-monospace, monospace', fontSize: '13px', lineHeight: 1.55 } }}
                  />
                </div>
                <div className="restavo-surface p-4 space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="text-xs font-bold" style={{ color: 'var(--restavo-heading)' }}>
                      CSS-стили статьи (автоматически применяются только к этой статье)
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {CSS_PRESETS.map((p) => (
                        <Button
                          key={p.label}
                          size="compact-xs"
                          variant="default"
                          onClick={() => setCustomCss((prev) => (prev ? `${prev}\n\n${p.css}` : p.css))}
                        >
                          + {p.label}
                        </Button>
                      ))}
                    </div>
                  </div>
                  <Textarea
                    autosize
                    minRows={7}
                    maxRows={18}
                    placeholder="/* Ваши CSS-правила для блоков, отступов, шрифтов и сеток */"
                    value={customCss}
                    onChange={(e) => setCustomCss(e.target.value)}
                    styles={{ input: { fontFamily: 'ui-monospace, monospace', fontSize: '13px', lineHeight: 1.55 } }}
                  />
                </div>
              </div>
            )}

            {editorMode === 'split' && (
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                <div className="space-y-3">
                  <div className="restavo-surface p-3.5 space-y-2">
                    <div className="text-xs font-bold" style={{ color: 'var(--restavo-heading)' }}>
                      HTML статьи
                    </div>
                    <Textarea
                      autosize
                      minRows={14}
                      maxRows={24}
                      value={contentHtml}
                      onChange={(e) => setContentHtml(e.target.value)}
                      styles={{ input: { fontFamily: 'ui-monospace, monospace', fontSize: '12.5px' } }}
                    />
                  </div>
                  <div className="restavo-surface p-3.5 space-y-2">
                    <div className="text-xs font-bold" style={{ color: 'var(--restavo-heading)' }}>
                      CSS статьи
                    </div>
                    <Textarea
                      autosize
                      minRows={5}
                      maxRows={12}
                      value={customCss}
                      onChange={(e) => setCustomCss(e.target.value)}
                      styles={{ input: { fontFamily: 'ui-monospace, monospace', fontSize: '12.5px' } }}
                    />
                  </div>
                </div>
                <div className="restavo-surface p-5 overflow-y-auto max-h-[760px]">
                  <div className="text-[11px] font-bold mb-3 pb-2 border-b" style={{ borderColor: 'var(--restavo-border)', color: 'var(--restavo-muted)' }}>
                    Живой предпросмотр (содержание: {previewSanitized.toc.length} разд.)
                  </div>
                  <div
                    className="restavo-blog-article-scope"
                    dangerouslySetInnerHTML={{ __html: previewSanitized.html }}
                  />
                </div>
              </div>
            )}

            {editorMode === 'preview' && (
              <div className="restavo-surface p-6 sm:p-8 space-y-6">
                <div className="space-y-3">
                  <div className="text-xs font-bold" style={{ color: 'var(--restavo-primary)' }}>
                    {categories.find((c) => c.slug === categorySlug)?.name || categorySlug}
                  </div>
                  <h1 className="text-2xl sm:text-3xl font-extrabold m-0" style={{ color: 'var(--restavo-heading)' }}>
                    {title || 'Без заголовка'}
                  </h1>
                  {excerpt && (
                    <p className="text-sm sm:text-base m-0" style={{ color: 'var(--restavo-muted)' }}>
                      {excerpt}
                    </p>
                  )}
                  <div className="text-xs font-mono-num" style={{ color: 'var(--restavo-muted)' }}>
                    {authorName} · {publishedAt} · {readingTime || 5} мин чтения
                  </div>
                </div>
                {coverImage && (
                  <img
                    src={coverImage}
                    alt={coverAlt || title}
                    referrerPolicy="no-referrer"
                    className="w-full max-h-[380px] object-cover rounded-2xl border"
                    style={{ borderColor: 'var(--restavo-border)' }}
                  />
                )}
                <div
                  className="restavo-blog-article-scope"
                  dangerouslySetInnerHTML={{ __html: previewSanitized.html }}
                />
              </div>
            )}
          </div>

          {/* Right 4 Columns: Settings Sidebar */}
          <div className="xl:col-span-4 space-y-4">
            <div className="restavo-surface p-4 space-y-4">
              <SegmentedControl
                fullWidth
                size="xs"
                value={sideTab}
                onChange={(v) => setSideTab(v as SidePanelTab)}
                data={[
                  { label: 'Публикация', value: 'publish' },
                  { label: 'Обложка', value: 'media' },
                  { label: 'FAQ', value: 'faq' },
                  { label: 'SEO', value: 'seo' },
                ]}
              />

              {sideTab === 'publish' && (
                <Stack gap="sm">
                  <Select
                    label="Статус публикации"
                    value={status}
                    onChange={(v) => v && setStatus(v as any)}
                    data={[
                      { value: 'published', label: 'Опубликовано (видно в блоге)' },
                      { value: 'draft', label: 'Черновик (только админам)' },
                      { value: 'archived', label: 'В архиве' },
                    ]}
                  />
                  <TextInput
                    label="Автор"
                    value={authorName}
                    onChange={(e) => setAuthorName(e.target.value)}
                  />
                  <TextInput
                    label="Подпись автора / отдел"
                    placeholder="Редакция и инженеры запуска"
                    value={authorRole}
                    onChange={(e) => setAuthorRole(e.target.value)}
                  />
                  <div className="grid grid-cols-2 gap-3">
                    <TextInput
                      label="Дата публикации"
                      type="date"
                      value={publishedAt}
                      onChange={(e) => setPublishedAt(e.target.value)}
                    />
                    <NumberInput
                      label="Время чтения (мин)"
                      min={0}
                      max={180}
                      placeholder="Авто"
                      value={readingTime}
                      onChange={setReadingTime}
                    />
                  </div>
                  <TextInput
                    label="Теги (через запятую)"
                    placeholder="налоги, патент, УСН, доставка"
                    value={tagsText}
                    onChange={(e) => setTagsText(e.target.value)}
                  />

                  <Divider label={`Оглавление (${previewSanitized.toc.length} заголовков H2/H3)`} labelPosition="left" />
                  {previewSanitized.toc.length === 0 ? (
                    <Text size="xs" c="dimmed">
                      Добавьте заголовки H2 или H3 в тексте — содержание сформируется автоматически.
                    </Text>
                  ) : (
                    <ol className="pl-4 m-0 space-y-1 text-xs" style={{ color: 'var(--restavo-muted)' }}>
                      {previewSanitized.toc.map((t) => (
                        <li key={t.id} className={t.level === 3 ? 'ml-3 list-none' : ''}>
                          {t.text}
                        </li>
                      ))}
                    </ol>
                  )}
                </Stack>
              )}

              {sideTab === 'media' && (
                <Stack gap="sm">
                  {coverImage && (
                    <div className="aspect-[16/9] rounded-xl overflow-hidden border" style={{ borderColor: 'var(--restavo-border)' }}>
                      <img
                        src={coverImage}
                        alt={coverAlt || title}
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover"
                      />
                    </div>
                  )}

                  <label className="w-full">
                    <input
                      type="file"
                      accept="image/jpeg,image/png,image/webp,image/gif"
                      className="hidden"
                      onChange={async (e) => {
                        const file = e.target.files?.[0];
                        if (!file) return;
                        const url = await uploadMediaFile(file, 'image');
                        if (url) setCoverImage(url);
                        e.target.value = '';
                      }}
                    />
                    <Button
                      component="span"
                      fullWidth
                      size="xs"
                      variant="light"
                      loading={uploadingMedia}
                      leftSection={<UploadBoldDuotoneIcon size={15} />}
                    >
                      Загрузить обложку с устройства
                    </Button>
                  </label>

                  <TextInput
                    label="URL обложки"
                    placeholder="/blog-covers/cafe-app.jpg или https://..."
                    value={coverImage}
                    onChange={(e) => setCoverImage(e.target.value)}
                  />
                  <TextInput
                    label="Подпись и Alt-текст обложки"
                    placeholder="Описание изображения для SEO"
                    value={coverAlt}
                    onChange={(e) => setCoverAlt(e.target.value)}
                  />

                  <div className="space-y-1.5">
                    <div className="text-xs font-semibold" style={{ color: 'var(--restavo-muted)' }}>
                      Готовые обложки платформы:
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      {BUILTIN_COVERS.map((c) => (
                        <button
                          key={c.url}
                          type="button"
                          onClick={() => setCoverImage(c.url)}
                          className="rounded-lg overflow-hidden border p-0 cursor-pointer text-left"
                          style={{
                            borderColor: coverImage === c.url ? 'var(--restavo-primary)' : 'var(--restavo-border)',
                          }}
                        >
                          <img src={c.url} alt={c.label} className="w-full h-14 object-cover block" />
                          <div className="px-2 py-1 text-[10px] truncate" style={{ color: 'var(--restavo-body)' }}>
                            {c.label}
                          </div>
                        </button>
                      ))}
                    </div>
                  </div>
                </Stack>
              )}

              {sideTab === 'faq' && (
                <Stack gap="sm">
                  <div className="flex items-center justify-between">
                    <div className="text-xs font-bold" style={{ color: 'var(--restavo-heading)' }}>
                      Частые вопросы (FAQ + Schema.org)
                    </div>
                    <Button
                      size="compact-xs"
                      variant="light"
                      onClick={() => setFaqItems((prev) => [...prev, { q: '', a: '' }])}
                    >
                      + Вопрос
                    </Button>
                  </div>
                  {faqItems.length === 0 ? (
                    <Text size="xs" c="dimmed">
                      Вопросов пока нет. Блок FAQ повышает видимость статьи в поиске.
                    </Text>
                  ) : (
                    faqItems.map((item, idx) => (
                      <div
                        key={idx}
                        className="p-3 rounded-xl border space-y-2"
                        style={{ borderColor: 'var(--restavo-border)', backgroundColor: 'var(--restavo-section-bg)' }}
                      >
                        <div className="flex items-center justify-between">
                          <span className="text-[11px] font-bold" style={{ color: 'var(--restavo-muted)' }}>
                            Вопрос #{idx + 1}
                          </span>
                          <button
                            type="button"
                            onClick={() => setFaqItems((prev) => prev.filter((_, i) => i !== idx))}
                            className="text-xs bg-transparent border-0 cursor-pointer text-red-500"
                          >
                            Удалить
                          </button>
                        </div>
                        <TextInput
                          size="xs"
                          placeholder="Вопрос читателя"
                          value={item.q}
                          onChange={(e) =>
                            setFaqItems((prev) => prev.map((f, i) => (i === idx ? { ...f, q: e.target.value } : f)))
                          }
                        />
                        <Textarea
                          size="xs"
                          autosize
                          minRows={3}
                          placeholder="Подробный ответ"
                          value={item.a}
                          onChange={(e) =>
                            setFaqItems((prev) => prev.map((f, i) => (i === idx ? { ...f, a: e.target.value } : f)))
                          }
                        />
                      </div>
                    ))
                  )}

                  <Divider label="Источники статьи" labelPosition="left" />
                  <div className="flex justify-end">
                    <Button
                      size="compact-xs"
                      variant="default"
                      onClick={() => setSources((prev) => [...prev, { label: '', url: '' }])}
                    >
                      + Источник
                    </Button>
                  </div>
                  {sources.map((src, idx) => (
                    <div
                      key={idx}
                      className="p-2.5 rounded-xl border space-y-2"
                      style={{ borderColor: 'var(--restavo-border)', backgroundColor: 'var(--restavo-section-bg)' }}
                    >
                      <TextInput
                        size="xs"
                        placeholder="Название источника"
                        value={src.label}
                        onChange={(e) =>
                          setSources((prev) => prev.map((s, i) => (i === idx ? { ...s, label: e.target.value } : s)))
                        }
                      />
                      <div className="flex gap-2">
                        <TextInput
                          size="xs"
                          className="flex-1"
                          placeholder="https://... или /#pricing"
                          value={src.url}
                          onChange={(e) =>
                            setSources((prev) => prev.map((s, i) => (i === idx ? { ...s, url: e.target.value } : s)))
                          }
                        />
                        <Button
                          size="compact-xs"
                          color="red"
                          variant="subtle"
                          onClick={() => setSources((prev) => prev.filter((_, i) => i !== idx))}
                        >
                          ×
                        </Button>
                      </div>
                    </div>
                  ))}
                </Stack>
              )}

              {sideTab === 'seo' && (
                <Stack gap="sm">
                  <TextInput
                    label="SEO Title (заголовок в поиске)"
                    placeholder={title || 'Автоматически из заголовка H1'}
                    value={seoTitle}
                    onChange={(e) => setSeoTitle(e.target.value)}
                  />
                  <Textarea
                    label="SEO Description"
                    autosize
                    minRows={3}
                    placeholder={excerpt || 'Описание для сниппета Google / Яндекс'}
                    value={seoDescription}
                    onChange={(e) => setSeoDescription(e.target.value)}
                  />
                  <TextInput
                    label="Ключевые слова (Keywords)"
                    placeholder="общепит, доставка, налоги, приложение"
                    value={seoKeywords}
                    onChange={(e) => setSeoKeywords(e.target.value)}
                  />

                  {/* Live Google/Yandex Search Snippet Preview */}
                  <div
                    className="p-3.5 rounded-xl border space-y-1"
                    style={{ borderColor: 'var(--restavo-border)', backgroundColor: 'var(--restavo-section-bg)' }}
                  >
                    <div className="text-[11px] font-mono-num truncate" style={{ color: 'var(--restavo-muted)' }}>
                      https://{blogDomain}/{slug || 'url-statyi'}
                    </div>
                    <div className="text-sm font-bold leading-snug" style={{ color: 'var(--restavo-primary)' }}>
                      {seoTitle || title || 'Заголовок статьи в поиске'}
                    </div>
                    <div className="text-xs leading-relaxed line-clamp-3" style={{ color: 'var(--restavo-body)' }}>
                      {seoDescription || excerpt || 'Краткое описание статьи, которое увидят пользователи в поисковой выдаче.'}
                    </div>
                  </div>
                </Stack>
              )}
            </div>
          </div>
        </div>

        {/* MODAL: Insert Photo (Upload or URL + Width/Radius/Align/Caption) */}
        <Modal opened={imgModalOpen} onClose={() => setImgModalOpen(false)} centered title="Вставить изображение">
          <Stack gap="sm">
            <label>
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp,image/gif"
                className="hidden"
                onChange={async (e) => {
                  const file = e.target.files?.[0];
                  if (!file) return;
                  const url = await uploadMediaFile(file, 'image');
                  if (url) setImgUrl(url);
                  e.target.value = '';
                }}
              />
              <Button
                component="span"
                fullWidth
                variant="light"
                loading={uploadingMedia}
                leftSection={<UploadBoldDuotoneIcon size={16} />}
              >
                Загрузить фото с компьютера (до 8 МБ)
              </Button>
            </label>
            <TextInput
              label="Или вставьте ссылку на фото"
              placeholder="https://... или /uploads/blog/..."
              value={imgUrl}
              onChange={(e) => setImgUrl(e.target.value)}
            />
            {imgUrl && (
              <img
                src={imgUrl}
                alt="Предпросмотр"
                referrerPolicy="no-referrer"
                className="w-full max-h-44 object-cover rounded-xl border"
                style={{ borderColor: 'var(--restavo-border)' }}
              />
            )}
            <TextInput
              label="Подпись под фото (опционально)"
              placeholder="Рис. 1 — Пример интерфейса приложения"
              value={imgCaption}
              onChange={(e) => setImgCaption(e.target.value)}
            />
            <TextInput
              label="Alt-текст"
              placeholder="Описание изображения"
              value={imgAlt}
              onChange={(e) => setImgAlt(e.target.value)}
            />
            <div className="grid grid-cols-3 gap-2.5">
              <Select
                label="Ширина"
                value={imgWidth}
                onChange={(v) => v && setImgWidth(v)}
                data={[
                  { value: '100%', label: '100%' },
                  { value: '75%', label: '75%' },
                  { value: '50%', label: '50%' },
                ]}
              />
              <Select
                label="Скругление"
                value={imgRadius}
                onChange={(v) => v && setImgRadius(v)}
                data={[
                  { value: '0px', label: '0 px' },
                  { value: '12px', label: '12 px' },
                  { value: '16px', label: '16 px' },
                  { value: '24px', label: '24 px' },
                ]}
              />
              <Select
                label="Выравнивание"
                value={imgAlign}
                onChange={(v) => v && setImgAlign(v as any)}
                data={[
                  { value: 'center', label: 'По центру' },
                  { value: 'left', label: 'Слева' },
                  { value: 'right', label: 'Справа' },
                ]}
              />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <Button variant="default" onClick={() => setImgModalOpen(false)}>Отмена</Button>
              <Button onClick={handleInsertImage}>Вставить в статью</Button>
            </div>
          </Stack>
        </Modal>

        {/* MODAL: Insert Video (Upload MP4/WebM or YouTube/RuTube/VK/Vimeo) */}
        <Modal opened={videoModalOpen} onClose={() => setVideoModalOpen(false)} centered title="Вставить видео">
          <Stack gap="sm">
            <label>
              <input
                type="file"
                accept="video/mp4,video/webm"
                className="hidden"
                onChange={async (e) => {
                  const file = e.target.files?.[0];
                  if (!file) return;
                  const url = await uploadMediaFile(file, 'video');
                  if (url) setVideoUrl(url);
                  e.target.value = '';
                }}
              />
              <Button
                component="span"
                fullWidth
                variant="light"
                loading={uploadingMedia}
                leftSection={<UploadBoldDuotoneIcon size={16} />}
              >
                Загрузить видеофайл MP4 / WebM (до 25 МБ)
              </Button>
            </label>
            <TextInput
              label="Или ссылка на YouTube / RuTube / VK Video / Vimeo / MP4"
              placeholder="https://www.youtube.com/watch?v=... или https://rutube.ru/video/..."
              value={videoUrl}
              onChange={(e) => setVideoUrl(e.target.value)}
            />
            <TextInput
              label="Подпись к видео (опционально)"
              placeholder="Обзор админ-панели и витрины заказов"
              value={videoCaption}
              onChange={(e) => setVideoCaption(e.target.value)}
            />
            <div className="flex justify-end gap-2 pt-2">
              <Button variant="default" onClick={() => setVideoModalOpen(false)}>Отмена</Button>
              <Button onClick={handleInsertVideo}>Вставить видео</Button>
            </div>
          </Stack>
        </Modal>

        {/* MODAL: Insert Link */}
        <Modal opened={linkModalOpen} onClose={() => setLinkModalOpen(false)} centered title="Вставить ссылку">
          <Stack gap="sm">
            <TextInput
              label="Текст ссылки"
              placeholder="Подробнее о тарифах"
              value={linkText}
              onChange={(e) => setLinkText(e.target.value)}
            />
            <TextInput
              label="URL-адрес"
              placeholder="https://... или /blog/slug"
              value={linkUrl}
              onChange={(e) => setLinkUrl(e.target.value)}
            />
            <Switch
              label="Открывать в новой вкладке"
              checked={linkBlank}
              onChange={(e) => setLinkBlank(e.target.checked)}
            />
            <div className="flex justify-end gap-2 pt-2">
              <Button variant="default" onClick={() => setLinkModalOpen(false)}>Отмена</Button>
              <Button onClick={handleInsertLink}>Вставить</Button>
            </div>
          </Stack>
        </Modal>

        {/* MODAL: Insert Table */}
        <Modal opened={tableModalOpen} onClose={() => setTableModalOpen(false)} centered size="sm" title="Вставить таблицу">
          <Stack gap="sm">
            <div className="grid grid-cols-2 gap-3">
              <NumberInput label="Строк (данные)" min={1} max={20} value={tableRows} onChange={setTableRows} />
              <NumberInput label="Колонок" min={2} max={8} value={tableCols} onChange={setTableCols} />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <Button variant="default" onClick={() => setTableModalOpen(false)}>Отмена</Button>
              <Button onClick={handleInsertTable}>Вставить таблицу</Button>
            </div>
          </Stack>
        </Modal>

        {/* MODAL: Insert Custom Spacing / Padding Container */}
        <Modal opened={spacingModalOpen} onClose={() => setSpacingModalOpen(false)} centered title="Блок с настраиваемыми отступами">
          <Stack gap="sm">
            <div className="grid grid-cols-2 gap-3">
              <NumberInput label="Внутр. отступ верх/низ (px)" min={0} max={80} value={boxPadY} onChange={setBoxPadY} />
              <NumberInput label="Внутр. отступ слева/справа (px)" min={0} max={80} value={boxPadX} onChange={setBoxPadX} />
              <NumberInput label="Внешний отступ (margin, px)" min={0} max={80} value={boxMarginY} onChange={setBoxMarginY} />
              <NumberInput label="Скругление углов (px)" min={0} max={40} value={boxRadius} onChange={setBoxRadius} />
            </div>
            <Select
              label="Фон контейнера"
              value={boxBg}
              onChange={(v) => v && setBoxBg(v as any)}
              data={[
                { value: 'surface', label: 'Мягкая подложка в цвет темы' },
                { value: 'accent', label: 'Акцентная карточка в фирменном цвете' },
                { value: 'transparent', label: 'Прозрачный (только отступы)' },
              ]}
            />
            <Textarea
              label="Начальный текст внутри блока"
              autosize
              minRows={3}
              value={boxContent}
              onChange={(e) => setBoxContent(e.target.value)}
            />
            <div className="flex justify-end gap-2 pt-2">
              <Button variant="default" onClick={() => setSpacingModalOpen(false)}>Отмена</Button>
              <Button onClick={handleInsertSpacingBox}>Вставить блок</Button>
            </div>
          </Stack>
        </Modal>

        {/* MODAL: Insert Raw HTML Block */}
        <Modal opened={htmlSnippetModalOpen} onClose={() => setHtmlSnippetModalOpen(false)} centered size="lg" title="Вставить произвольный HTML-блок">
          <Stack gap="sm">
            <Textarea
              label="HTML-разметка"
              autosize
              minRows={8}
              maxRows={18}
              value={htmlSnippet}
              onChange={(e) => setHtmlSnippet(e.target.value)}
              styles={{ input: { fontFamily: 'ui-monospace, monospace', fontSize: '12.5px' } }}
            />
            <div className="flex justify-end gap-2 pt-2">
              <Button variant="default" onClick={() => setHtmlSnippetModalOpen(false)}>Отмена</Button>
              <Button
                onClick={() => {
                  insertHtmlAtCursor(`${htmlSnippet}\n<p><br></p>`);
                  setHtmlSnippetModalOpen(false);
                }}
              >
                Вставить HTML
              </Button>
            </div>
          </Stack>
        </Modal>
      </div>
    );
  }

  /* =========================================================================
     VIEW 1: BLOG ARTICLES MANAGEMENT DASHBOARD
     ========================================================================= */
  return (
    <Stack gap="lg">
      {/* KPI Summary Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
        {[
          { label: 'Всего статей', value: stats.total, sub: `Рубрик: ${categories.length}` },
          { label: 'Опубликовано', value: stats.published, sub: `Закреплено: ${stats.pinned}` },
          { label: 'Черновики', value: stats.draft, sub: 'Готовятся к публикации' },
          { label: 'Просмотры', value: stats.totalViews.toLocaleString('ru-RU'), sub: blogDomain },
        ].map((kpi) => (
          <div key={kpi.label} className="restavo-surface p-4 space-y-1">
            <div className="text-xs font-medium" style={{ color: 'var(--restavo-muted)' }}>
              {kpi.label}
            </div>
            <div className="text-2xl font-extrabold font-mono-num" style={{ color: 'var(--restavo-heading)' }}>
              {kpi.value}
            </div>
            <div className="text-[11px] truncate" style={{ color: 'var(--restavo-muted)' }}>
              {kpi.sub}
            </div>
          </div>
        ))}
      </div>

      {/* Header & Filters */}
      <div className="restavo-surface p-4 sm:p-5 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="min-w-0">
            <h2 className="text-base font-bold flex items-center gap-2 m-0" style={{ color: 'var(--restavo-heading)' }}>
              <Book2BoldDuotoneIcon size={20} color="var(--restavo-primary)" />
              <span>Управление блогом и базой знаний</span>
            </h2>
            <p className="text-xs mt-1 m-0" style={{ color: 'var(--restavo-muted)' }}>
              Публикации автоматически отображаются на поддомене <strong className="font-mono-num">{blogDomain}</strong> и в разделе «Блог» в шапке сайта.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <Button
              size="xs"
              variant="default"
              leftSection={<GlobeBoldDuotoneIcon size={15} />}
              onClick={() => onOpenPublicBlog()}
            >
              Открыть блог
            </Button>
            <Button
              size="xs"
              variant="default"
              leftSection={<FolderWithFilesBoldDuotoneIcon size={15} />}
              onClick={() => setCatModalOpen(true)}
            >
              Рубрики ({categories.length})
            </Button>
            <Button
              size="xs"
              leftSection={<AddCircleBoldDuotoneIcon size={15} />}
              onClick={openNewPostEditor}
            >
              Написать статью
            </Button>
          </div>
        </div>

        <div className="flex flex-col md:flex-row gap-3">
          <TextInput
            className="flex-1"
            size="sm"
            leftSection={<MagnifierBoldDuotoneIcon size={16} />}
            placeholder="Поиск по заголовку, URL или анонсу..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
          <Select
            size="sm"
            className="w-full md:w-[220px]"
            placeholder="Все рубрики"
            clearable
            value={filterCat || null}
            onChange={(v) => setFilterCat(v || '')}
            data={categories.map((c) => ({ value: c.slug, label: `${c.name} (${c.posts_count})` }))}
          />
          <SegmentedControl
            size="xs"
            value={filterStatus}
            onChange={(v) => setFilterStatus(v as any)}
            data={[
              { label: 'Все', value: 'all' },
              { label: 'Опубликовано', value: 'published' },
              { label: 'Черновики', value: 'draft' },
              { label: 'Закреплено', value: 'pinned' },
            ]}
          />
        </div>
      </div>

      {/* Articles List */}
      {loading ? (
        <Stack gap="sm">
          <Skeleton height={110} radius="md" />
          <Skeleton height={110} radius="md" />
          <Skeleton height={110} radius="md" />
        </Stack>
      ) : filteredPosts.length === 0 ? (
        <div className="restavo-surface p-10 text-center space-y-3">
          <Book2BoldDuotoneIcon size={34} color="var(--restavo-muted)" className="mx-auto" />
          <div className="text-base font-bold" style={{ color: 'var(--restavo-heading)' }}>
            Статей не найдено
          </div>
          <Button size="xs" leftSection={<AddCircleBoldDuotoneIcon size={15} />} onClick={openNewPostEditor}>
            Создать первую статью
          </Button>
        </div>
      ) : (
        <div className="space-y-3">
          {filteredPosts.map((post) => (
            <div
              key={post.id}
              className="restavo-surface p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4"
            >
              <div className="flex items-start gap-4 min-w-0 flex-1">
                <div
                  className="w-24 sm:w-32 aspect-[16/10] rounded-xl overflow-hidden border shrink-0 bg-black/5"
                  style={{ borderColor: 'var(--restavo-border)' }}
                >
                  {post.cover_image ? (
                    <img
                      src={post.cover_image}
                      alt={post.title}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <div className="w-full h-full flex items-center justify-center">
                      <Book2BoldDuotoneIcon size={22} color="var(--restavo-muted)" />
                    </div>
                  )}
                </div>

                <div className="min-w-0 space-y-1.5 flex-1">
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs">
                    <span
                      className="font-bold"
                      style={{
                        color:
                          post.status === 'published'
                            ? '#16A34A'
                            : post.status === 'draft'
                            ? '#D97706'
                            : 'var(--restavo-muted)',
                      }}
                    >
                      {post.status === 'published' ? 'Опубликовано' : post.status === 'draft' ? 'Черновик' : 'Архив'}
                    </span>
                    <span style={{ color: 'var(--restavo-muted)' }}>·</span>
                    <span className="font-semibold" style={{ color: 'var(--restavo-primary)' }}>
                      {post.category_name}
                    </span>
                    {post.is_pinned && (
                      <>
                        <span style={{ color: 'var(--restavo-muted)' }}>·</span>
                        <span className="inline-flex items-center gap-1 font-semibold" style={{ color: 'var(--restavo-heading)' }}>
                          <PinBoldDuotoneIcon size={12} /> Закреплено
                        </span>
                      </>
                    )}
                  </div>

                  <button
                    type="button"
                    onClick={() => openPostEditor(post)}
                    className="text-left text-sm sm:text-base font-bold leading-snug bg-transparent border-0 p-0 cursor-pointer hover:underline block"
                    style={{ color: 'var(--restavo-heading)' }}
                  >
                    {post.title}
                  </button>

                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs font-mono-num" style={{ color: 'var(--restavo-muted)' }}>
                    <span>/{post.slug}</span>
                    <span>·</span>
                    <span>{formatRuBlogDate(post.published_at)}</span>
                    <span>·</span>
                    <span>{post.reading_time_min} мин</span>
                    <span>·</span>
                    <span className="inline-flex items-center gap-1">
                      <EyeBoldDuotoneIcon size={13} /> {post.views_count}
                    </span>
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0 pt-2 lg:pt-0 border-t lg:border-t-0" style={{ borderColor: 'var(--restavo-border)' }}>
                <Button
                  size="xs"
                  variant="light"
                  leftSection={<PenNewSquareBoldDuotoneIcon size={14} />}
                  onClick={() => openPostEditor(post)}
                >
                  Редактировать
                </Button>
                <Button
                  size="xs"
                  variant="default"
                  onClick={() => handleQuickTogglePublish(post)}
                >
                  {post.status === 'published' ? 'Скрыть' : 'Опубликовать'}
                </Button>
                <Button
                  size="xs"
                  variant="default"
                  title={post.is_pinned ? 'Открепить' : 'Закрепить вверху'}
                  onClick={() => handleQuickTogglePin(post)}
                >
                  <PinBoldDuotoneIcon size={14} />
                </Button>
                <Button
                  size="xs"
                  variant="default"
                  title="Открыть в блоге"
                  onClick={() => onOpenPublicBlog(post.slug)}
                >
                  <GlobeBoldDuotoneIcon size={14} />
                </Button>
                <Button
                  size="xs"
                  variant="default"
                  title="Дублировать"
                  onClick={() => handleDuplicatePost(post)}
                >
                  <CopyBoldDuotoneIcon size={14} />
                </Button>
                <Button
                  size="xs"
                  color="red"
                  variant="subtle"
                  title="Удалить статью"
                  onClick={() => handleDeletePost(post)}
                >
                  <TrashBinTrashBoldDuotoneIcon size={14} />
                </Button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Categories Manager Modal */}
      <Modal
        opened={catModalOpen}
        onClose={() => setCatModalOpen(false)}
        centered
        size="lg"
        title="Управление рубриками блога"
      >
        <Stack gap="md">
          <div className="space-y-2">
            {categories.map((cat) => (
              <div
                key={cat.id}
                className="p-3 rounded-xl border flex items-center justify-between gap-3"
                style={{ borderColor: 'var(--restavo-border)', backgroundColor: 'var(--restavo-section-bg)' }}
              >
                <div className="min-w-0">
                  <div className="text-sm font-bold" style={{ color: 'var(--restavo-heading)' }}>
                    {cat.name}{' '}
                    <span className="text-xs font-mono-num font-normal" style={{ color: 'var(--restavo-muted)' }}>
                      /{cat.slug} · {cat.posts_count} ст.
                    </span>
                  </div>
                  {cat.description && (
                    <div className="text-xs mt-0.5 truncate" style={{ color: 'var(--restavo-muted)' }}>
                      {cat.description}
                    </div>
                  )}
                </div>
                <Button
                  size="compact-xs"
                  color="red"
                  variant="subtle"
                  disabled={categories.length <= 1}
                  onClick={() => handleDeleteCategory(cat)}
                >
                  Удалить
                </Button>
              </div>
            ))}
          </div>

          <Divider label="Добавить новую рубрику" labelPosition="left" />
          <form onSubmit={handleAddCategory}>
            <Stack gap="sm">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <TextInput
                  label="Название рубрики"
                  placeholder="Например: Кейсы клиентов"
                  required
                  value={newCatName}
                  onChange={(e) => {
                    setNewCatName(e.target.value);
                    setNewCatSlug(slugifyHeading(e.target.value));
                  }}
                />
                <TextInput
                  label="URL-код (slug)"
                  placeholder="kejsy-klientov"
                  value={newCatSlug}
                  onChange={(e) => setNewCatSlug(e.target.value)}
                />
              </div>
              <TextInput
                label="Краткое описание рубрики"
                placeholder="Реальные истории запуска ресторанов и служб доставки"
                value={newCatDesc}
                onChange={(e) => setNewCatDesc(e.target.value)}
              />
              <div className="flex justify-end gap-2">
                <Button variant="default" type="button" onClick={() => setCatModalOpen(false)}>
                  Закрыть
                </Button>
                <Button type="submit" loading={savingCat}>
                  Добавить рубрику
                </Button>
              </div>
            </Stack>
          </form>
        </Stack>
      </Modal>
    </Stack>
  );
}
