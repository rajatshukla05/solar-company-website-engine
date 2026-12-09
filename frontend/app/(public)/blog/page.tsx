import type { Metadata } from 'next';
import Link from 'next/link';
import { ArrowUpRight } from 'lucide-react';
import ScrollReveal from '@/components/scroll-reveal';
import { SolarLink } from '@/components/site';
import { contentList } from '@/lib/content';
import { resolveMediaUrl } from '@/lib/public-api';

export const metadata: Metadata = {
  title: 'Journal',
  description: 'Guides and articles on rooftop solar sizing, net metering, and residential solar planning.',
  alternates: { canonical: '/blog' },
};

export default async function BlogPage() {
  const posts = await contentList('/public/posts?limit=40');
  return (
    <section className="site-width section">
      <span className="eyebrow">JOURNAL</span>
      <h1 className="page-title">Solar guides and updates.</h1>
      <p className="intro">
        Practical articles on rooftop sizing, shading clearances, net metering, and preparing for a site survey.
      </p>
      {posts.length ? (
        <ScrollReveal>
          <div className="service-grid" style={{ marginTop: '28px' }}>
            {posts.map((post) => (
              <Link key={post.slug} className="service-card" href={`/blog/${post.slug}`}>
                {post.coverImage && (
                  <img
                    src={resolveMediaUrl(post.coverImage)}
                    alt={post.title}
                    style={{ width: '100%', height: 170, objectFit: 'cover', borderRadius: 10, marginBottom: 14 }}
                  />
                )}
                <h3>{post.title}</h3>
                <p>{post.excerpt || (post.body ?? post.content ?? '').slice(0, 120)}</p>
                <ArrowUpRight className="card-arrow" size={20} aria-hidden />
              </Link>
            ))}
          </div>
        </ScrollReveal>
      ) : (
        <div className="panel" style={{ marginTop: '24px' }}>
          <h2>No published articles yet</h2>
          <p>Articles published from the CMS will appear here.</p>
          <SolarLink />
        </div>
      )}
    </section>
  );
}
