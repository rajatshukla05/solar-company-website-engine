import type { MetadataRoute } from 'next';
import { contentList } from '@/lib/content';
import { siteUrl } from '@/lib/public-api';

const staticPaths = [
  '/',
  '/about',
  '/solar-calculator',
  '/how-it-works',
  '/subsidy',
  '/faqs',
  '/contact',
  '/projects',
  '/blog',
  '/privacy',
  '/services/residential',
  '/services/commercial',
  '/services/industrial',
];

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const base = siteUrl.replace(/\/$/, '');
  const [projects, posts] = await Promise.all([
    contentList('/public/projects?limit=100'),
    contentList('/public/posts?limit=100'),
  ]);

  const dynamicPaths = [
    ...projects.map((p) => `/projects/${p.slug}`),
    ...posts.map((p) => `/blog/${p.slug}`),
  ];

  return [...staticPaths, ...dynamicPaths].map((path) => ({
    url: `${base}${path}`,
    changeFrequency: path === '/' || path === '/solar-calculator' ? 'weekly' : 'monthly',
    priority: path === '/' ? 1 : path === '/solar-calculator' ? 0.9 : 0.7,
  }));
}
