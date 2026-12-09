import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ArrowLeft } from 'lucide-react';
import { SolarLink } from '@/components/site';
import { contentEntry, type ContentEntry } from '@/lib/content';
import { resolveMediaUrl } from '@/lib/public-api';

type ProjectDetail = ContentEntry & { savingsPerYear?: string };

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  const project = (await contentEntry(`/public/projects/${slug}`)) as ProjectDetail | null;
  if (!project) return { title: 'Project not found' };
  return {
    title: project.seoTitle || project.title,
    description: project.seoDescription || project.description || `${project.title} rooftop solar project.`,
    alternates: { canonical: `/projects/${slug}` },
  };
}

export default async function ProjectDetailPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const project = (await contentEntry(`/public/projects/${slug}`)) as ProjectDetail | null;
  if (!project) notFound();

  return (
    <section className="site-width section article-wrap">
      <Link className="text-link" href="/projects">
        <ArrowLeft size={16} aria-hidden /> Back to projects
      </Link>
      <span className="eyebrow" style={{ marginTop: '18px' }}>
        {[project.type, project.city, project.kw ? `${project.kw} kW` : null].filter(Boolean).join(' · ') || 'SOLAR PROJECT'}
      </span>
      <h1 className="page-title">{project.title}</h1>
      {project.images && project.images.length > 0 && (
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))',
            gap: '14px',
            marginBlock: '20px',
          }}
        >
          {project.images.map((img, i) => (
            <img
              key={img + i}
              src={resolveMediaUrl(img)}
              alt={`${project.title} view ${i + 1}`}
              style={{ width: '100%', height: 240, objectFit: 'cover', borderRadius: 12, border: '1px solid var(--line)' }}
            />
          ))}
        </div>
      )}
      {project.savingsPerYear && <p className="notice">Estimated annual savings: {project.savingsPerYear}</p>}
      <div className="prose">
        <p>{project.description || 'Details for this project are available upon request during a site survey.'}</p>
      </div>
      <div className="panel">
        <h2>Plan a similar system for your roof</h2>
        <p>Draw your roof on the satellite map to see how many panels can fit.</p>
        <SolarLink />
      </div>
    </section>
  );
}
