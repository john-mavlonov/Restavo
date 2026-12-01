import DOMPurify from 'dompurify';

export interface TocItem {
  id: string;
  text: string;
  level: 2 | 3;
}

const TRUSTED_IFRAME_HOSTS = new Set([
  'youtube.com',
  'www.youtube.com',
  'youtube-nocookie.com',
  'www.youtube-nocookie.com',
  'rutube.ru',
  'www.rutube.ru',
  'vk.com',
  'vkvideo.ru',
  'player.vimeo.com',
  'vimeo.com',
]);

const RU_TRANSLIT: Record<string, string> = {
  а: 'a', б: 'b', в: 'v', г: 'g', д: 'd', е: 'e', ё: 'yo', ж: 'zh',
  з: 'z', и: 'i', й: 'j', к: 'k', л: 'l', м: 'm', н: 'n', о: 'o',
  п: 'p', р: 'r', с: 's', т: 't', у: 'u', ф: 'f', х: 'h', ц: 'c',
  ч: 'ch', ш: 'sh', щ: 'shch', ъ: '', ы: 'y', ь: '', э: 'e', ю: 'yu', я: 'ya',
};

export function slugifyHeading(text: string): string {
  const lower = String(text || '').trim().toLowerCase();
  let out = '';
  for (const ch of lower) {
    if (RU_TRANSLIT[ch] !== undefined) out += RU_TRANSLIT[ch];
    else if (/[a-z0-9]/.test(ch)) out += ch;
    else if (/[\s\-_/.]+/.test(ch)) out += '-';
  }
  return out.replace(/-+/g, '-').replace(/^-|-$/g, '').slice(0, 64) || 'section';
}

let hooksInstalled = false;

function ensureDomPurifyHooks() {
  if (hooksInstalled || typeof window === 'undefined') return;
  hooksInstalled = true;

  DOMPurify.addHook('uponSanitizeElement', (node, data) => {
    if (data.tagName === 'iframe' && node instanceof Element) {
      const src = node.getAttribute('src') || '';
      try {
        const parsed = new URL(src);
        if (parsed.protocol !== 'https:' || !TRUSTED_IFRAME_HOSTS.has(parsed.hostname.toLowerCase())) {
          node.parentNode?.removeChild(node);
          return;
        }
        node.setAttribute('loading', 'lazy');
        node.setAttribute('referrerpolicy', 'strict-origin-when-cross-origin');
      } catch {
        node.parentNode?.removeChild(node);
      }
    }
  });

  DOMPurify.addHook('afterSanitizeAttributes', (node) => {
    if (node instanceof Element && node.tagName === 'A') {
      const href = (node.getAttribute('href') || '').trim();
      if (/^(javascript|vbscript|data):/i.test(href)) {
        node.removeAttribute('href');
      }
      if (node.getAttribute('target') === '_blank') {
        node.setAttribute('rel', 'noopener noreferrer');
      }
    }
    if (node instanceof Element && node.tagName === 'IMG') {
      node.setAttribute('referrerpolicy', 'no-referrer');
      if (!node.getAttribute('loading')) node.setAttribute('loading', 'lazy');
    }
  });
}

export function sanitizeBlogHtmlAndExtractToc(rawHtml: string): {
  html: string;
  toc: TocItem[];
} {
  ensureDomPurifyHooks();

  const clean = DOMPurify.sanitize(String(rawHtml || ''), {
    ALLOWED_TAGS: [
      'p', 'br', 'hr', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6',
      'strong', 'b', 'em', 'i', 'u', 's', 'del', 'mark', 'small', 'sub', 'sup', 'span', 'div', 'section', 'article', 'aside',
      'ul', 'ol', 'li', 'blockquote', 'pre', 'code',
      'a', 'img', 'figure', 'figcaption',
      'table', 'thead', 'tbody', 'tfoot', 'tr', 'th', 'td',
      'video', 'source', 'iframe', 'details', 'summary', 'button',
    ],
    ALLOWED_ATTR: [
      'id', 'class', 'style', 'href', 'target', 'rel', 'title', 'alt', 'src', 'width', 'height',
      'loading', 'decoding', 'referrerpolicy', 'data-label', 'data-demo',
      'controls', 'playsinline', 'poster', 'preload', 'muted', 'loop', 'type',
      'allow', 'allowfullscreen', 'frameborder', 'colspan', 'rowspan', 'open', 'aria-label',
    ],
    ALLOW_DATA_ATTR: false,
  });

  const toc: TocItem[] = [];
  if (typeof window === 'undefined' || typeof DOMParser === 'undefined') {
    return { html: clean, toc };
  }

  try {
    const doc = new DOMParser().parseFromString(`<div id="root">${clean}</div>`, 'text/html');
    const root = doc.getElementById('root');
    if (!root) return { html: clean, toc };

    const usedIds = new Set<string>();
    const headings = root.querySelectorAll('h2, h3');
    headings.forEach((h) => {
      const text = (h.textContent || '').trim();
      if (!text) return;
      let id = (h.getAttribute('id') || '').trim() || slugifyHeading(text);
      if (usedIds.has(id)) {
        let idx = 2;
        while (usedIds.has(`${id}-${idx}`)) idx += 1;
        id = `${id}-${idx}`;
      }
      usedIds.add(id);
      h.setAttribute('id', id);
      toc.push({
        id,
        text,
        level: h.tagName === 'H3' ? 3 : 2,
      });
    });

    return { html: root.innerHTML, toc };
  } catch {
    return { html: clean, toc };
  }
}

/**
 * Safely scopes author custom CSS strictly under `.restavo-blog-article-scope`
 * and strips unsafe constructs like `@import`, `javascript:`, or `expression(`.
 */
export function buildScopedBlogCss(rawCss: string, scopeClass = 'restavo-blog-article-scope'): string {
  const cleaned = String(rawCss || '')
    .replace(/<\/style/gi, '')
    .replace(/@import[^;]*;/gi, '')
    .replace(/expression\s*\(/gi, '')
    .replace(/javascript\s*:/gi, '')
    .replace(/behavior\s*:/gi, '')
    .trim();

  if (!cleaned) return '';

  // Prefix selectors cleanly while preserving @media / @keyframes blocks
  return cleaned.replace(/(^|[}\n])\s*([^{}@][^{}]*)\{/g, (_m, lead: string, selectors: string) => {
    const scoped = selectors
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean)
      .map((s) => {
        if (s.includes(`.${scopeClass}`)) return s;
        if (s.startsWith('from') || s.startsWith('to') || /^\d+%/.test(s)) return s;
        return `.${scopeClass} ${s}`;
      })
      .join(', ');
    return `${lead}${scoped} {`;
  });
}

/**
 * Converts YouTube, RuTube, VK Video, Vimeo, or direct MP4/WebM URLs into responsive embed HTML.
 */
export function buildVideoEmbedHtml(rawUrl: string, caption = ''): { html: string; error?: string } {
  const url = String(rawUrl || '').trim();
  if (!url) return { html: '', error: 'Укажите ссылку на видео' };

  const safeCaption = caption.trim()
    ? `<figcaption>${caption.trim().replace(/</g, '&lt;').replace(/>/g, '&gt;')}</figcaption>`
    : '';

  // Direct uploaded or hosted MP4 / WebM video
  if (url.startsWith('/uploads/') || /\.(mp4|webm)(\?.*)?$/i.test(url)) {
    return {
      html: `<figure class="b-figure"><div class="b-video-embed"><video controls playsinline preload="metadata" src="${url.replace(/"/g, '&quot;')}"></video></div>${safeCaption}</figure>`,
    };
  }

  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    return { html: '', error: 'Некорректная ссылка на видео' };
  }

  const host = parsed.hostname.toLowerCase();
  let embedUrl = '';

  // YouTube
  if (host.includes('youtube.com') || host === 'youtu.be') {
    let videoId = '';
    if (host === 'youtu.be') {
      videoId = parsed.pathname.replace(/^\//, '').split('/')[0];
    } else if (parsed.pathname.startsWith('/embed/')) {
      videoId = parsed.pathname.split('/')[2] || '';
    } else if (parsed.pathname.startsWith('/shorts/')) {
      videoId = parsed.pathname.split('/')[2] || '';
    } else {
      videoId = parsed.searchParams.get('v') || '';
    }
    if (videoId && /^[a-zA-Z0-9_-]{6,20}$/.test(videoId)) {
      embedUrl = `https://www.youtube-nocookie.com/embed/${videoId}`;
    }
  }
  // RuTube
  else if (host.includes('rutube.ru')) {
    const m = parsed.pathname.match(/\/(?:video|play\/embed)\/([a-zA-Z0-9]+)/);
    if (m?.[1]) {
      embedUrl = `https://rutube.ru/play/embed/${m[1]}/`;
    }
  }
  // Vimeo
  else if (host.includes('vimeo.com')) {
    const m = parsed.pathname.match(/\/(?:video\/)?(\d+)/);
    if (m?.[1]) {
      embedUrl = `https://player.vimeo.com/video/${m[1]}`;
    }
  }
  // VK Video
  else if (host === 'vk.com' || host === 'vkvideo.ru') {
    if (parsed.pathname.includes('video_ext.php')) {
      embedUrl = parsed.toString();
    } else {
      const m = parsed.pathname.match(/video(-?\d+)_(\d+)/);
      if (m) {
        embedUrl = `https://vk.com/video_ext.php?oid=${m[1]}&id=${m[2]}&hd=2`;
      }
    }
  }

  if (!embedUrl) {
    return {
      html: '',
      error: 'Поддерживаются ссылки YouTube, RuTube, VK Video, Vimeo или прямые видеофайлы MP4/WebM.',
    };
  }

  return {
    html: `<figure class="b-figure"><div class="b-video-embed"><iframe src="${embedUrl}" title="Видео" allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; fullscreen" allowfullscreen></iframe></div>${safeCaption}</figure>`,
  };
}

export function formatRuBlogDate(iso: string | null | undefined): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return String(iso).slice(0, 10);
  return d.toLocaleDateString('ru-RU', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });
}
