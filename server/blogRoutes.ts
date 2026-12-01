import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import type { Router, Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import { db } from './db.ts';

interface BlogAuthedRequest extends Request {
  user?: {
    id: number;
    email: string;
    role: string;
  };
}

type LogAuditFn = (
  actorId: number | null,
  actorEmail: string,
  action: string,
  entityType: string,
  entityId: string,
  details?: Record<string, any>
) => void;

const RU_TRANSLIT: Record<string, string> = {
  а: 'a', б: 'b', в: 'v', г: 'g', д: 'd', е: 'e', ё: 'yo', ж: 'zh',
  з: 'z', и: 'i', й: 'j', к: 'k', л: 'l', м: 'm', н: 'n', о: 'o',
  п: 'p', р: 'r', с: 's', т: 't', у: 'u', ф: 'f', х: 'h', ц: 'c',
  ч: 'ch', ш: 'sh', щ: 'shch', ъ: '', ы: 'y', ь: '', э: 'e', ю: 'yu', я: 'ya',
};

export function slugifyRu(input: string, fallback = 'article'): string {
  const lower = String(input || '').trim().toLowerCase();
  let out = '';
  for (const ch of lower) {
    if (RU_TRANSLIT[ch] !== undefined) {
      out += RU_TRANSLIT[ch];
    } else if (/[a-z0-9]/.test(ch)) {
      out += ch;
    } else if (/[\s\-_/.]+/.test(ch)) {
      out += '-';
    }
  }
  const cleaned = out.replace(/-+/g, '-').replace(/^-|-$/g, '').slice(0, 96);
  return cleaned || `${fallback}-${Date.now().toString(36)}`;
}

function estimateReadingTimeMin(html: string): number {
  const plain = String(html || '')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (!plain) return 1;
  const words = plain.split(' ').filter(Boolean).length;
  return Math.max(1, Math.min(120, Math.round(words / 180)));
}

function safeJsonParse<T>(raw: string | null | undefined, fallback: T): T {
  try {
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

function hydratePost(row: any, categoryMap?: Map<string, { slug: string; name: string }>) {
  const cat = categoryMap?.get(row.category_slug);
  return {
    id: row.id,
    slug: row.slug,
    title: row.title,
    excerpt: row.excerpt || '',
    content_html: row.content_html || '',
    custom_css: row.custom_css || '',
    cover_image: row.cover_image || '',
    cover_alt: row.cover_alt || '',
    category_slug: row.category_slug || 'prilozhenie-i-sajt',
    category_name: cat?.name || row.category_name || row.category_slug || 'Статьи',
    tags: safeJsonParse<string[]>(row.tags_json, []),
    author_name: row.author_name || 'Команда RESTAVO',
    author_role: row.author_role || '',
    reading_time_min: Number(row.reading_time_min || 5),
    status: row.status as 'published' | 'draft' | 'archived',
    is_pinned: Boolean(row.is_pinned),
    views_count: Number(row.views_count || 0),
    seo_title: row.seo_title || '',
    seo_description: row.seo_description || '',
    seo_keywords: row.seo_keywords || '',
    faq_items: safeJsonParse<Array<{ q: string; a: string }>>(row.faq_json, []),
    sources: safeJsonParse<Array<{ label: string; url: string }>>(row.sources_json, []),
    published_at: row.published_at || row.created_at,
    created_at: row.created_at,
    updated_at: row.updated_at,
  };
}

function getCategoriesWithCounts(includeDrafts = false) {
  const cats = db
    .prepare('SELECT id, slug, name, description, sort_order, created_at FROM blog_categories ORDER BY sort_order ASC, id ASC')
    .all() as Array<{
    id: number;
    slug: string;
    name: string;
    description: string;
    sort_order: number;
    created_at: string;
  }>;

  const counts = db
    .prepare(
      includeDrafts
        ? 'SELECT category_slug, COUNT(*) as c FROM blog_posts GROUP BY category_slug'
        : "SELECT category_slug, COUNT(*) as c FROM blog_posts WHERE status = 'published' GROUP BY category_slug"
    )
    .all() as Array<{ category_slug: string; c: number }>;

  const countMap = new Map(counts.map((r) => [r.category_slug, Number(r.c || 0)]));
  return cats.map((c) => ({
    ...c,
    posts_count: countMap.get(c.slug) || 0,
  }));
}

const postInputSchema = z.object({
  title: z.string().trim().min(2, 'Укажите заголовок статьи').max(240),
  slug: z.string().trim().max(120).optional().default(''),
  excerpt: z.string().trim().max(1000).optional().default(''),
  content_html: z.string().max(400_000).optional().default(''),
  custom_css: z.string().max(40_000).optional().default(''),
  cover_image: z.string().trim().max(1000).optional().default(''),
  cover_alt: z.string().trim().max(300).optional().default(''),
  category_slug: z.string().trim().max(100).optional().default('prilozhenie-i-sajt'),
  tags: z.array(z.string().trim().max(60)).max(25).optional().default([]),
  author_name: z.string().trim().max(120).optional().default('Команда RESTAVO'),
  author_role: z.string().trim().max(120).optional().default(''),
  reading_time_min: z.number().int().min(0).max(180).optional(),
  status: z.enum(['published', 'draft', 'archived']).optional().default('draft'),
  is_pinned: z.boolean().optional().default(false),
  seo_title: z.string().trim().max(240).optional().default(''),
  seo_description: z.string().trim().max(500).optional().default(''),
  seo_keywords: z.string().trim().max(500).optional().default(''),
  faq_items: z
    .array(z.object({ q: z.string().trim().min(1).max(300), a: z.string().trim().min(1).max(2000) }))
    .max(30)
    .optional()
    .default([]),
  sources: z
    .array(z.object({ label: z.string().trim().min(1).max(240), url: z.string().trim().min(1).max(600) }))
    .max(30)
    .optional()
    .default([]),
  published_at: z.string().trim().max(60).optional(),
});

const ALLOWED_MEDIA_MIME: Record<string, { ext: string; maxBytes: number; kind: 'image' | 'video' }> = {
  'image/jpeg': { ext: '.jpg', maxBytes: 8 * 1024 * 1024, kind: 'image' },
  'image/png': { ext: '.png', maxBytes: 8 * 1024 * 1024, kind: 'image' },
  'image/webp': { ext: '.webp', maxBytes: 8 * 1024 * 1024, kind: 'image' },
  'image/gif': { ext: '.gif', maxBytes: 8 * 1024 * 1024, kind: 'image' },
  'video/mp4': { ext: '.mp4', maxBytes: 25 * 1024 * 1024, kind: 'video' },
  'video/webm': { ext: '.webm', maxBytes: 25 * 1024 * 1024, kind: 'video' },
};

function sanitizeMediaUrl(url: string): string {
  const s = String(url || '').trim();
  if (!s) return '';
  if (s.startsWith('/blog-covers/') || s.startsWith('/uploads/') || s.startsWith('/assets/')) {
    return s;
  }
  try {
    const parsed = new URL(s);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString();
    }
  } catch {
    // reject invalid URLs
  }
  return '';
}

function sanitizeSourceUrl(url: string): string {
  const s = String(url || '').trim();
  if (!s) return '';
  if (s.startsWith('/') || s.startsWith('#')) return s;
  try {
    const parsed = new URL(s);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString();
    }
  } catch {
    // reject invalid URLs
  }
  return '';
}

function ensureUniqueSlug(baseSlug: string, excludeId?: number): string {
  let candidate = baseSlug;
  let counter = 2;
  while (true) {
    const existing = excludeId
      ? db.prepare('SELECT id FROM blog_posts WHERE slug = ? AND id != ?').get(candidate, excludeId)
      : db.prepare('SELECT id FROM blog_posts WHERE slug = ?').get(candidate);
    if (!existing) return candidate;
    candidate = `${baseSlug}-${counter}`;
    counter += 1;
  }
}

export function registerBlogRoutes(
  apiRouter: Router,
  requireAdmin: (req: any, res: Response, next: NextFunction) => any,
  logAudit: LogAuditFn
) {
  // =========================================================================
  // PUBLIC BLOG ENDPOINTS
  // =========================================================================
  apiRouter.get('/blog/categories', (_req, res) => {
    res.json({ categories: getCategoriesWithCounts(false) });
  });

  apiRouter.get('/blog/posts', (req, res) => {
    const category = String(req.query.category || '').trim();
    const tag = String(req.query.tag || '').trim().toLowerCase();
    const q = String(req.query.q || '').trim().toLowerCase();

    const categories = getCategoriesWithCounts(false);
    const catMap = new Map(categories.map((c) => [c.slug, { slug: c.slug, name: c.name }]));

    const rows = db
      .prepare(
        category
          ? `SELECT * FROM blog_posts WHERE status = 'published' AND category_slug = ? ORDER BY is_pinned DESC, published_at DESC, id DESC`
          : `SELECT * FROM blog_posts WHERE status = 'published' ORDER BY is_pinned DESC, published_at DESC, id DESC`
      )
      .all(...(category ? [category] : [])) as any[];

    let posts = rows.map((r) => hydratePost(r, catMap));

    if (tag) {
      posts = posts.filter((p) => p.tags.some((t) => t.toLowerCase() === tag));
    }
    if (q) {
      posts = posts.filter(
        (p) =>
          p.title.toLowerCase().includes(q) ||
          p.excerpt.toLowerCase().includes(q) ||
          p.tags.some((t) => t.toLowerCase().includes(q)) ||
          p.category_name.toLowerCase().includes(q)
      );
    }

    res.json({
      posts,
      categories,
      total: posts.length,
    });
  });

  apiRouter.get('/blog/posts/:slug', (req: BlogAuthedRequest, res) => {
    const slug = String(req.params.slug || '').trim();
    const allowPreview =
      req.query.preview === '1' &&
      Boolean(req.user && ['admin', 'super_admin', 'manager'].includes(req.user.role));

    const row = db
      .prepare(
        allowPreview
          ? 'SELECT * FROM blog_posts WHERE slug = ?'
          : "SELECT * FROM blog_posts WHERE slug = ? AND status = 'published'"
      )
      .get(slug) as any;

    if (!row) {
      return res.status(404).json({ error: 'Статья не найдена' });
    }

    if (!allowPreview) {
      db.prepare('UPDATE blog_posts SET views_count = views_count + 1 WHERE id = ?').run(row.id);
      row.views_count = Number(row.views_count || 0) + 1;
    }

    const categories = getCategoriesWithCounts(false);
    const catMap = new Map(categories.map((c) => [c.slug, { slug: c.slug, name: c.name }]));
    const post = hydratePost(row, catMap);

    const sameCatRows = db
      .prepare(
        "SELECT * FROM blog_posts WHERE status = 'published' AND id != ? AND category_slug = ? ORDER BY is_pinned DESC, published_at DESC LIMIT 3"
      )
      .all(row.id, row.category_slug) as any[];

    let relatedRows = [...sameCatRows];
    if (relatedRows.length < 3) {
      const existingIds = [row.id, ...relatedRows.map((r) => r.id)];
      const placeholders = existingIds.map(() => '?').join(',');
      const extraRows = db
        .prepare(
          `SELECT * FROM blog_posts WHERE status = 'published' AND id NOT IN (${placeholders}) ORDER BY is_pinned DESC, published_at DESC LIMIT ?`
        )
        .all(...existingIds, 3 - relatedRows.length) as any[];
      relatedRows = [...relatedRows, ...extraRows];
    }

    const relatedPosts = relatedRows.map((r) => hydratePost(r, catMap));

    res.json({
      post,
      relatedPosts,
      categories,
    });
  });

  // =========================================================================
  // ADMIN BLOG CMS ENDPOINTS
  // =========================================================================
  apiRouter.get('/admin/blog/overview', requireAdmin, (_req, res) => {
    const categories = getCategoriesWithCounts(true);
    const catMap = new Map(categories.map((c) => [c.slug, { slug: c.slug, name: c.name }]));
    const rows = db
      .prepare('SELECT * FROM blog_posts ORDER BY is_pinned DESC, updated_at DESC, id DESC')
      .all() as any[];
    const posts = rows.map((r) => hydratePost(r, catMap));

    const stats = {
      total: posts.length,
      published: posts.filter((p) => p.status === 'published').length,
      draft: posts.filter((p) => p.status === 'draft').length,
      pinned: posts.filter((p) => p.is_pinned).length,
      totalViews: posts.reduce((acc, p) => acc + p.views_count, 0),
    };

    res.json({ posts, categories, stats });
  });

  apiRouter.post('/admin/blog/posts', requireAdmin, (req: BlogAuthedRequest, res) => {
    const parsed = postInputSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Некорректные данные статьи' });
    }
    const d = parsed.data;
    const baseSlug = slugifyRu(d.slug || d.title, 'post');
    const slug = ensureUniqueSlug(baseSlug);
    const readingTime =
      d.reading_time_min && d.reading_time_min > 0
        ? d.reading_time_min
        : estimateReadingTimeMin(d.content_html);
    const cleanSources = d.sources
      .map((s) => ({ label: s.label, url: sanitizeSourceUrl(s.url) }))
      .filter((s) => Boolean(s.url));
    const publishedAt =
      d.published_at || (d.status === 'published' ? new Date().toISOString() : new Date().toISOString());

    const info = db
      .prepare(`
        INSERT INTO blog_posts (
          slug, title, excerpt, content_html, custom_css, cover_image, cover_alt,
          category_slug, tags_json, author_name, author_role, reading_time_min,
          status, is_pinned, seo_title, seo_description, seo_keywords,
          faq_json, sources_json, published_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, datetime('now'))
      `)
      .run(
        slug,
        d.title,
        d.excerpt,
        d.content_html,
        d.custom_css,
        sanitizeMediaUrl(d.cover_image),
        d.cover_alt,
        d.category_slug || 'prilozhenie-i-sajt',
        JSON.stringify(d.tags),
        d.author_name || 'Команда RESTAVO',
        d.author_role || '',
        readingTime,
        d.status,
        d.is_pinned ? 1 : 0,
        d.seo_title || d.title,
        d.seo_description || d.excerpt,
        d.seo_keywords || d.tags.join(', '),
        JSON.stringify(d.faq_items),
        JSON.stringify(cleanSources),
        publishedAt
      );

    const createdId = Number(info.lastInsertRowid);
    const row = db.prepare('SELECT * FROM blog_posts WHERE id = ?').get(createdId);
    const categories = getCategoriesWithCounts(true);
    const catMap = new Map(categories.map((c) => [c.slug, { slug: c.slug, name: c.name }]));

    logAudit(req.user!.id, req.user!.email, 'blog_post_created', 'blog_post', String(createdId), {
      slug,
      title: d.title,
      status: d.status,
    });

    res.status(201).json({ ok: true, post: hydratePost(row, catMap) });
  });

  apiRouter.patch('/admin/blog/posts/:id', requireAdmin, (req: BlogAuthedRequest, res) => {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      return res.status(400).json({ error: 'Некорректный ID статьи' });
    }
    const existing = db.prepare('SELECT * FROM blog_posts WHERE id = ?').get(id) as any;
    if (!existing) {
      return res.status(404).json({ error: 'Статья не найдена' });
    }

    const parsed = postInputSchema.partial().safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Ошибка валидации статьи' });
    }
    const d = parsed.data;

    const nextTitle = d.title !== undefined ? d.title : existing.title;
    const nextSlug =
      d.slug !== undefined && d.slug.trim()
        ? ensureUniqueSlug(slugifyRu(d.slug, 'post'), id)
        : existing.slug;
    const nextContent = d.content_html !== undefined ? d.content_html : existing.content_html;
    const nextReadingTime =
      d.reading_time_min !== undefined && d.reading_time_min > 0
        ? d.reading_time_min
        : d.content_html !== undefined
        ? estimateReadingTimeMin(nextContent)
        : existing.reading_time_min;
    const nextSources =
      d.sources !== undefined
        ? JSON.stringify(
            d.sources
              .map((s) => ({ label: s.label, url: sanitizeSourceUrl(s.url) }))
              .filter((s) => Boolean(s.url))
          )
        : existing.sources_json;

    db.prepare(`
      UPDATE blog_posts SET
        slug = ?,
        title = ?,
        excerpt = ?,
        content_html = ?,
        custom_css = ?,
        cover_image = ?,
        cover_alt = ?,
        category_slug = ?,
        tags_json = ?,
        author_name = ?,
        author_role = ?,
        reading_time_min = ?,
        status = ?,
        is_pinned = ?,
        seo_title = ?,
        seo_description = ?,
        seo_keywords = ?,
        faq_json = ?,
        sources_json = ?,
        published_at = ?,
        updated_at = datetime('now')
      WHERE id = ?
    `).run(
      nextSlug,
      nextTitle,
      d.excerpt !== undefined ? d.excerpt : existing.excerpt,
      nextContent,
      d.custom_css !== undefined ? d.custom_css : existing.custom_css,
      d.cover_image !== undefined ? sanitizeMediaUrl(d.cover_image) : existing.cover_image,
      d.cover_alt !== undefined ? d.cover_alt : existing.cover_alt,
      d.category_slug !== undefined ? d.category_slug : existing.category_slug,
      d.tags !== undefined ? JSON.stringify(d.tags) : existing.tags_json,
      d.author_name !== undefined ? d.author_name : existing.author_name,
      d.author_role !== undefined ? d.author_role : existing.author_role,
      nextReadingTime,
      d.status !== undefined ? d.status : existing.status,
      d.is_pinned !== undefined ? (d.is_pinned ? 1 : 0) : existing.is_pinned,
      d.seo_title !== undefined ? d.seo_title : existing.seo_title,
      d.seo_description !== undefined ? d.seo_description : existing.seo_description,
      d.seo_keywords !== undefined ? d.seo_keywords : existing.seo_keywords,
      d.faq_items !== undefined ? JSON.stringify(d.faq_items) : existing.faq_json,
      nextSources,
      d.published_at !== undefined ? d.published_at : existing.published_at,
      id
    );

    const updated = db.prepare('SELECT * FROM blog_posts WHERE id = ?').get(id);
    const categories = getCategoriesWithCounts(true);
    const catMap = new Map(categories.map((c) => [c.slug, { slug: c.slug, name: c.name }]));

    logAudit(req.user!.id, req.user!.email, 'blog_post_updated', 'blog_post', String(id), {
      slug: nextSlug,
      title: nextTitle,
      status: d.status ?? existing.status,
    });

    res.json({ ok: true, post: hydratePost(updated, catMap) });
  });

  apiRouter.post('/admin/blog/posts/:id/duplicate', requireAdmin, (req: BlogAuthedRequest, res) => {
    const id = Number(req.params.id);
    const src = db.prepare('SELECT * FROM blog_posts WHERE id = ?').get(id) as any;
    if (!src) return res.status(404).json({ error: 'Статья не найдена' });

    const newSlug = ensureUniqueSlug(`${src.slug}-copy`);
    const info = db
      .prepare(`
        INSERT INTO blog_posts (
          slug, title, excerpt, content_html, custom_css, cover_image, cover_alt,
          category_slug, tags_json, author_name, author_role, reading_time_min,
          status, is_pinned, views_count, seo_title, seo_description, seo_keywords,
          faq_json, sources_json, published_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'draft', 0, 0, ?, ?, ?, ?, ?, ?, datetime('now'))
      `)
      .run(
        newSlug,
        `${src.title} (копия)`,
        src.excerpt,
        src.content_html,
        src.custom_css,
        src.cover_image,
        src.cover_alt,
        src.category_slug,
        src.tags_json,
        src.author_name,
        src.author_role,
        src.reading_time_min,
        src.seo_title,
        src.seo_description,
        src.seo_keywords,
        src.faq_json,
        src.sources_json,
        new Date().toISOString()
      );

    const newId = Number(info.lastInsertRowid);
    const row = db.prepare('SELECT * FROM blog_posts WHERE id = ?').get(newId);
    const categories = getCategoriesWithCounts(true);
    const catMap = new Map(categories.map((c) => [c.slug, { slug: c.slug, name: c.name }]));

    logAudit(req.user!.id, req.user!.email, 'blog_post_duplicated', 'blog_post', String(newId), {
      sourceId: id,
      slug: newSlug,
    });

    res.status(201).json({ ok: true, post: hydratePost(row, catMap) });
  });

  apiRouter.delete('/admin/blog/posts/:id', requireAdmin, (req: BlogAuthedRequest, res) => {
    const id = Number(req.params.id);
    const src = db.prepare('SELECT id, slug, title FROM blog_posts WHERE id = ?').get(id) as any;
    if (!src) return res.status(404).json({ error: 'Статья не найдена' });

    db.prepare('DELETE FROM blog_posts WHERE id = ?').run(id);
    logAudit(req.user!.id, req.user!.email, 'blog_post_deleted', 'blog_post', String(id), {
      slug: src.slug,
      title: src.title,
    });
    res.json({ ok: true });
  });

  // =========================================================================
  // ADMIN BLOG CATEGORIES CRUD
  // =========================================================================
  apiRouter.post('/admin/blog/categories', requireAdmin, (req: BlogAuthedRequest, res) => {
    const parsed = z
      .object({
        name: z.string().trim().min(2, 'Укажите название рубрики').max(80),
        slug: z.string().trim().max(90).optional().default(''),
        description: z.string().trim().max(400).optional().default(''),
        sort_order: z.number().int().min(0).max(999).optional().default(10),
      })
      .safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Ошибка валидации рубрики' });
    }
    const slug = slugifyRu(parsed.data.slug || parsed.data.name, 'category');
    try {
      const info = db
        .prepare('INSERT INTO blog_categories (slug, name, description, sort_order) VALUES (?, ?, ?, ?)')
        .run(slug, parsed.data.name, parsed.data.description, parsed.data.sort_order);
      logAudit(req.user!.id, req.user!.email, 'blog_category_created', 'blog_category', String(info.lastInsertRowid), {
        slug,
        name: parsed.data.name,
      });
      res.status(201).json({ ok: true, categories: getCategoriesWithCounts(true) });
    } catch {
      res.status(409).json({ error: 'Рубрика с таким URL-кодом уже существует' });
    }
  });

  apiRouter.patch('/admin/blog/categories/:id', requireAdmin, (req: BlogAuthedRequest, res) => {
    const id = Number(req.params.id);
    const existing = db.prepare('SELECT * FROM blog_categories WHERE id = ?').get(id) as any;
    if (!existing) return res.status(404).json({ error: 'Рубрика не найдена' });

    const parsed = z
      .object({
        name: z.string().trim().min(2).max(80).optional(),
        slug: z.string().trim().max(90).optional(),
        description: z.string().trim().max(400).optional(),
        sort_order: z.number().int().min(0).max(999).optional(),
      })
      .safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'Некорректные данные рубрики' });
    }

    const nextName = parsed.data.name ?? existing.name;
    const nextSlug = parsed.data.slug ? slugifyRu(parsed.data.slug, 'category') : existing.slug;
    const nextDesc = parsed.data.description ?? existing.description;
    const nextSort = parsed.data.sort_order ?? existing.sort_order;

    try {
      const tx = db.transaction(() => {
        db.prepare('UPDATE blog_categories SET slug = ?, name = ?, description = ?, sort_order = ? WHERE id = ?').run(
          nextSlug,
          nextName,
          nextDesc,
          nextSort,
          id
        );
        if (nextSlug !== existing.slug) {
          db.prepare('UPDATE blog_posts SET category_slug = ? WHERE category_slug = ?').run(nextSlug, existing.slug);
        }
      });
      tx();
      logAudit(req.user!.id, req.user!.email, 'blog_category_updated', 'blog_category', String(id), {
        slug: nextSlug,
        name: nextName,
      });
      res.json({ ok: true, categories: getCategoriesWithCounts(true) });
    } catch {
      res.status(409).json({ error: 'Рубрика с таким URL-кодом уже существует' });
    }
  });

  apiRouter.delete('/admin/blog/categories/:id', requireAdmin, (req: BlogAuthedRequest, res) => {
    const id = Number(req.params.id);
    const existing = db.prepare('SELECT * FROM blog_categories WHERE id = ?').get(id) as any;
    if (!existing) return res.status(404).json({ error: 'Рубрика не найдена' });

    const fallback = db
      .prepare('SELECT slug FROM blog_categories WHERE id != ? ORDER BY sort_order ASC, id ASC LIMIT 1')
      .get(id) as { slug: string } | undefined;

    if (!fallback) {
      return res.status(400).json({ error: 'Нельзя удалить единственную рубрику блога' });
    }

    const tx = db.transaction(() => {
      db.prepare('UPDATE blog_posts SET category_slug = ? WHERE category_slug = ?').run(fallback.slug, existing.slug);
      db.prepare('DELETE FROM blog_categories WHERE id = ?').run(id);
    });
    tx();

    logAudit(req.user!.id, req.user!.email, 'blog_category_deleted', 'blog_category', String(id), {
      slug: existing.slug,
      reassignedTo: fallback.slug,
    });
    res.json({ ok: true, categories: getCategoriesWithCounts(true) });
  });

  // =========================================================================
  // SECURE ADMIN MEDIA UPLOAD (PHOTOS & VIDEOS FOR BLOG EDITOR)
  // =========================================================================
  apiRouter.post('/admin/blog/upload', requireAdmin, (req: BlogAuthedRequest, res) => {
    const dataUrl = typeof req.body?.dataUrl === 'string' ? req.body.dataUrl.trim() : '';
    const match = /^data:([a-z0-9/+-]+);base64,([A-Za-z0-9+/=\s]+)$/i.exec(dataUrl);
    if (!match) {
      return res.status(400).json({ error: 'Неверный формат файла. Загрузите изображение (JPG/PNG/WebP/GIF) или видео (MP4/WebM).' });
    }

    const mime = match[1].toLowerCase();
    const spec = ALLOWED_MEDIA_MIME[mime];
    if (!spec) {
      return res.status(400).json({ error: `Неподдерживаемый тип файла (${mime}). Разрешены JPG, PNG, WebP, GIF, MP4, WebM.` });
    }

    const buffer = Buffer.from(match[2].replace(/\s+/g, ''), 'base64');
    if (buffer.length === 0) {
      return res.status(400).json({ error: 'Файл пуст' });
    }
    if (buffer.length > spec.maxBytes) {
      const maxMb = Math.round(spec.maxBytes / (1024 * 1024));
      return res.status(413).json({ error: `Файл превышает лимит ${maxMb} МБ` });
    }

    const uploadDir = path.resolve(process.cwd(), 'public', 'uploads', 'blog');
    if (!fs.existsSync(uploadDir)) {
      fs.mkdirSync(uploadDir, { recursive: true });
    }

    const filename = `${spec.kind}_${Date.now()}_${crypto.randomBytes(8).toString('hex')}${spec.ext}`;
    const targetPath = path.resolve(uploadDir, filename);
    if (!targetPath.startsWith(uploadDir + path.sep)) {
      return res.status(400).json({ error: 'Некорректный путь сохранения файла' });
    }

    fs.writeFileSync(targetPath, buffer);
    const url = `/uploads/blog/${filename}`;

    logAudit(req.user!.id, req.user!.email, 'blog_media_uploaded', 'blog_media', filename, {
      mime,
      kind: spec.kind,
      sizeBytes: buffer.length,
    });

    res.status(201).json({
      ok: true,
      url,
      mime,
      kind: spec.kind,
      sizeBytes: buffer.length,
    });
  });
}
