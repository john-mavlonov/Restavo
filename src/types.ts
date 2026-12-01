export interface UserProfile {
  id: number;
  email: string;
  role: 'customer' | 'manager' | 'admin' | 'super_admin';
  first_name: string;
  last_name: string;
  phone: string;
  telegram_username: string;
  company_name: string;
  client_type: 'ip' | 'ooo' | 'individual';
  company_requisites: string;
  preferred_contact: 'telegram' | 'phone' | 'email';
  notification_channels: string;
  two_factor_enabled: number;
}

export interface ThemeTokens {
  primary?: string;
  accent?: string;
  pageBg?: string;
  sectionBg?: string;
  cardBg?: string;
  headingText?: string;
  bodyText?: string;
  mutedText?: string;
  borderColor?: string;
  buttonBg?: string;
  buttonText?: string;
  headerBg?: string;
  footerBg?: string;
  radiusMd?: string;
  fontHeading?: string;
  fontBody?: string;
  animationsEnabled?: boolean;
  animationDurationMs?: number;
  autoContrastGuard?: boolean;
}

export type ThemeStore = Record<string, { light: ThemeTokens; dark: ThemeTokens }>;

export interface CmsSection {
  id: number;
  page_slug: string;
  section_key: string;
  section_type: string;
  title: string;
  nav_label: string;
  is_visible: boolean;
  sort_order: number;
  draft: Record<string, any>;
  published: Record<string, any>;
  updated_at: string;
}

export interface ProductItem {
  id: number;
  code: string;
  name: string;
  subtitle: string;
  description: string;
  status: 'active' | 'in_development' | 'hidden' | 'sale_disabled';
  image_url: string;
  features: string[];
  sort_order: number;
}

export interface PlanItem {
  id: number;
  product_code: string;
  code: string;
  name: string;
  target_audience: string;
  description: string;
  monthly_price: number;
  setup_fee: number;
  currency: string;
  trial_days: number;
  period_discounts: Record<string, number>;
  features: string[];
  limits: Record<string, string>;
  is_visible: boolean;
  is_purchasable: boolean;
  apply_changes_to_existing: number;
  sort_order: number;
}

export interface AddonItem {
  id: number;
  code: string;
  name: string;
  description: string;
  billing_type: 'recurring' | 'one_time' | 'free';
  price: number;
  requires_product_code: string;
  activation_mode: string;
  status: 'active' | 'in_development' | 'hidden';
  sort_order: number;
}

export interface LaunchStage {
  id: number;
  code: string;
  name: string;
  description: string;
  color: string;
  icon: string;
  progress_percent: number;
  sort_order: number;
  notify_client: number;
}

export interface KnowledgeArticle {
  id: number;
  slug: string;
  category: string;
  title: string;
  content: string;
}

export interface PaymentProviderOption {
  code: string;
  name: string;
  provider_type: string;
  description?: string;
  feePercent: number;
  minAmount: number;
  maxAmount: number;
}

export interface BlogFaqItem {
  q: string;
  a: string;
}

export interface BlogSourceItem {
  label: string;
  url: string;
}

export interface BlogCategory {
  id: number;
  slug: string;
  name: string;
  description: string;
  sort_order: number;
  posts_count: number;
}

export interface BlogPost {
  id: number;
  slug: string;
  title: string;
  excerpt: string;
  content_html: string;
  custom_css: string;
  cover_image: string;
  cover_alt: string;
  category_slug: string;
  category_name: string;
  tags: string[];
  author_name: string;
  author_role: string;
  reading_time_min: number;
  status: 'published' | 'draft' | 'archived';
  is_pinned: boolean;
  views_count: number;
  seo_title: string;
  seo_description: string;
  seo_keywords: string;
  faq_items: BlogFaqItem[];
  sources: BlogSourceItem[];
  published_at: string;
  created_at: string;
  updated_at: string;
}

export interface DomainRoutingConfig {
  landing_domain: string;
  blog_domain: string;
  portal_domain: string;
  admin_domain: string;
  protocol: 'https' | 'http';
  strict_subdomain_routing: boolean;
  auto_rewrite_links: boolean;
  hide_admin_link_on_landing: boolean;
  previous_domains?: string[];
}

export interface HostContext {
  currentHost: string;
  detectedZone: 'landing' | 'blog' | 'portal' | 'admin' | 'preview';
  isCustomDomainActive: boolean;
  strictActive: boolean;
  urls: {
    landing: string;
    blog: string;
    portal: string;
    admin: string;
  };
}

export interface PublicBootstrap {
  cmsSections: CmsSection[];
  themes: ThemeStore;
  products: ProductItem[];
  plans: PlanItem[];
  addons: AddonItem[];
  stages: LaunchStage[];
  knowledge: KnowledgeArticle[];
  settings: Record<string, any>;
  paymentProviders?: PaymentProviderOption[];
  hostContext?: HostContext;
}
