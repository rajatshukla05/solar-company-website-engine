import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { CheckCircle2 } from 'lucide-react';
import ScrollReveal from '@/components/scroll-reveal';
import { SolarLink } from '@/components/site';
import { services } from '@/lib/content';

type ServiceSlug = keyof typeof services;
const validSlugs = Object.keys(services) as ServiceSlug[];

export function generateStaticParams() {
  return validSlugs.map((slug) => ({ slug }));
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  const service = services[slug as ServiceSlug];
  if (!service) return { title: 'Service not found' };
  return {
    title: service.name,
    description: service.text,
    alternates: { canonical: `/services/${slug}` },
  };
}

export default async function ServiceDetailPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const service = services[slug as ServiceSlug];
  if (!service) notFound();

  const propertyQuery = slug.toUpperCase();
  return (
    <section className="site-width section article-wrap">
      <span className="eyebrow">SOLAR SOLUTIONS</span>
      <h1 className="page-title">{service.headline}</h1>
      <p className="intro">{service.text}</p>
      <ScrollReveal>
        <div className="panel">
          <h2>What we evaluate for {service.name.toLowerCase()}</h2>
          <ul style={{ display: 'grid', gap: '10px', paddingLeft: 0, listStyle: 'none', margin: '0 0 20px' }}>
            {service.focus.map((item) => (
              <li key={item} style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                <CheckCircle2 size={18} aria-hidden />
                <span>{item}</span>
              </li>
            ))}
          </ul>
          <SolarLink href={`/solar-calculator?property=${propertyQuery}`}>
            Design {service.name.toLowerCase()} roof
          </SolarLink>
        </div>
      </ScrollReveal>
    </section>
  );
}
