import type { Metadata } from 'next';
import Link from 'next/link';
import { ArrowUpRight } from 'lucide-react';
import ScrollReveal from '@/components/scroll-reveal';
import { SolarLink } from '@/components/site';
import { contentList } from '@/lib/content';
import { resolveMediaUrl } from '@/lib/public-api';

export const metadata: Metadata = {
  title: 'Projects',
  description: 'Illustrative rooftop solar project examples across residential, commercial, and industrial properties.',
  alternates: { canonical: '/projects' },
};

export default async function ProjectsPage() {
  const projects = await contentList('/public/projects?limit=40');
  return (
    <section className="site-width section">
      <span className="eyebrow">PROJECTS</span>
      <h1 className="page-title">Solar project examples.</h1>
      <p className="intro">
        Explore how roof area, property type, and electricity demand shape rooftop solar installations.
      </p>
      {projects.length ? (
        <ScrollReveal>
          <div className="service-grid" style={{ marginTop: '28px' }}>
            {projects.map((project) => (
              <Link key={project.slug} className="service-card" href={`/projects/${project.slug}`}>
                {project.images?.[0] && (
                  <img
                    src={resolveMediaUrl(project.images[0])}
                    alt={project.title}
                    style={{ width: '100%', height: 180, objectFit: 'cover', borderRadius: 10, marginBottom: 14 }}
                  />
                )}
                <h3>{project.title}</h3>
                <p>
                  {[project.city, project.kw ? `${project.kw} kW` : null, project.type]
                    .filter(Boolean)
                    .join(' · ')}
                </p>
                {project.description && <p>{project.description.slice(0, 120)}{project.description.length > 120 ? '…' : ''}</p>}
                <ArrowUpRight className="card-arrow" size={20} aria-hidden />
              </Link>
            ))}
          </div>
        </ScrollReveal>
      ) : (
        <div className="panel" style={{ marginTop: '24px' }}>
          <h2>No published projects yet</h2>
          <p>Projects added in the CMS will appear here once published.</p>
          <SolarLink />
        </div>
      )}
    </section>
  );
}
