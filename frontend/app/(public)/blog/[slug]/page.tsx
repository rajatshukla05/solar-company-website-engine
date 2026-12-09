import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ArrowLeft } from 'lucide-react';
import { SolarLink } from '@/components/site';
import { contentEntry } from '@/lib/content';
import { resolveMediaUrl } from '@/lib/public-api';

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  const post = await contentEntry(`/public/posts/${slug}`);
  if (!post) return { title: 'Article not found' };
  return {
    title: post.seoTitle || post.title,
    description: post.seoDescription || post.excerpt || post.title,
    alternates: { canonical: `/blog/${slug}` },
  };
}

export default async function BlogDetailPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const post = await contentEntry(`/public/posts/${slug}`);
  if (!post) notFound();

  return (
    <section className="site-width section article-wrap">
      <Link className="text-link" href="/blog">
        <ArrowLeft size={16} aria-hidden /> Back to journal
      </Link>
      <span className="eyebrow" style={{ marginTop: '18px' }}>JOURNAL</span>
      <h1 className="page-title">{post.title}</h1>
      {post.coverImage && (
        <img
          src={resolveMediaUrl(post.coverImage)}
          alt={post.title}
          style={{ width: '100%', maxHeight: 380, objectFit: 'cover', borderRadius: 14, border: '1px solid var(--line)', marginBlock: '18px' }}
        />
      )}
      {post.excerpt && <p className="intro">{post.excerpt}</p>}
      <div className="prose">
        <p>{post.body || post.content || ''}</p>
      </div>
      <div className="panel">
        <h2>Estimate your rooftop solar potential</h2>
        <p>Try the interactive satellite roof designer with your own address and electricity bill.</p>
        <SolarLink />
      </div>
    </section>
  );
}
