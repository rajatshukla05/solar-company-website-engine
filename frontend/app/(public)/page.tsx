import Link from 'next/link';
import {
  ArrowRight,
  ArrowUpRight,
  Building2,
  Compass,
  Factory,
  FileCheck2,
  House,
  Layers3,
  ScanLine,
  ShieldCheck,
  Zap,
} from 'lucide-react';
import Hero3DWrapper from '@/components/hero-3d-wrapper';
import ScrollReveal from '@/components/scroll-reveal';
import SolarImpactStageWrapper from '@/components/solar-impact-stage-wrapper';
import SolarScrollStageWrapper from '@/components/solar-scroll-stage-wrapper';
import { BusinessStructuredData, SolarLink } from '@/components/site';
import { contentList, faqs, services } from '@/lib/content';

export const metadata = { alternates: { canonical: '/' } };

const pillars = [
  [
    Compass,
    'Local Metric Geometry',
    'Roof polygons and obstacles are projected into local metric coordinates so panel dimensions, edge clearances, and spacing reflect real-world roof fit.',
  ],
  [
    Layers3,
    'Versioned Tariff Engine',
    'Calculations run server-side in integer paise against versioned city tariffs, cost slabs, and subsidy rules—keeping every saved customer snapshot intact.',
  ],
  [
    FileCheck2,
    'Survey-Ready Handover',
    'Your exact drawn roof, obstacles, and panel layout are saved to the CRM so site engineers can verify structure, shading, and wiring on arrival.',
  ],
] as const;

export default async function Home() {
  const [questions, projects, testimonials] = await Promise.all([
    faqs(),
    contentList('/public/projects?limit=12'),
    contentList('/public/testimonials?limit=6'),
  ]);
  const featured = projects.filter((project) => project.featured).slice(0, 3);

  return (
    <>
      <BusinessStructuredData />
      <Hero3DWrapper />

      <section className="feature-strip" aria-label="What the planner provides">
        <div className="site-width">
          <span>
            <ScanLine size={20} aria-hidden /> Satellite roof mapping
          </span>
          <span>
            <Zap size={20} aria-hidden /> Estimates based on your usage
          </span>
          <span>
            <ShieldCheck size={20} aria-hidden /> Final values after a site survey
          </span>
        </div>
      </section>

      <ScrollReveal>
        <section className="site-width section" id="services">
          <span className="eyebrow">SOLAR SERVICES</span>
          <h2>Start with your property.</h2>
          <div className="service-grid">
            {(
              [
                ['residential', House],
                ['commercial', Building2],
                ['industrial', Factory],
              ] as const
            ).map(([slug, Icon]) => (
              <Link href={'/services/' + slug} key={slug} className="service-card">
                <Icon size={24} aria-hidden />
                <h3>{services[slug].name}</h3>
                <p>{services[slug].text.split('. ')[0]}.</p>
                <ArrowUpRight className="card-arrow" size={20} aria-hidden />
              </Link>
            ))}
          </div>
        </section>
      </ScrollReveal>

      <SolarScrollStageWrapper />

      <ScrollReveal>
        <section className="site-width section">
          <span className="eyebrow">ENGINEERING PRECISION</span>
          <h2>Built for real roofs, not guesswork.</h2>
          <div className="service-grid">
            {pillars.map(([Icon, title, description]) => (
              <div className="process-step" key={title}>
                <Icon size={24} aria-hidden />
                <h3>{title}</h3>
                <p>{description}</p>
              </div>
            ))}
          </div>
        </section>
      </ScrollReveal>

      <ScrollReveal>
        <section className="site-width section">
          <div className="section-heading">
            <div>
              <span className="eyebrow">PROJECTS</span>
              <h2>Solar project examples.</h2>
            </div>
            <Link className="text-link" href="/projects">
              View projects <ArrowUpRight size={17} />
            </Link>
          </div>
          {featured.length ? (
            <div className="service-grid">
              {featured.map((project) => (
                <Link key={project.slug} className="service-card" href={'/projects/' + project.slug}>
                  <h3>{project.title}</h3>
                  <p>{[project.city, project.kw && project.kw + ' kW'].filter(Boolean).join(' · ')}</p>
                  <ArrowUpRight className="card-arrow" size={20} />
                </Link>
              ))}
            </div>
          ) : (
            <p>See how survey details, roof capacity and electricity use shape a solar project.</p>
          )}
        </section>
      </ScrollReveal>

      <ScrollReveal>
        <section className="site-width">
          <div className="subsidy-band">
            <div>
              <span className="eyebrow">RESIDENTIAL SOLAR</span>
              <h2>Understand your subsidy options.</h2>
              <p>Check eligibility, application steps and what to confirm with your electricity distributor.</p>
            </div>
            <Link className="button button-amber" href="/subsidy">
              Explore subsidy <ArrowRight size={17} aria-hidden />
            </Link>
          </div>
        </section>
      </ScrollReveal>

      <SolarImpactStageWrapper />

      {testimonials.length > 0 && (
        <ScrollReveal>
          <section className="site-width section">
            <span className="eyebrow">CUSTOMER FEEDBACK</span>
            <h2>Verified installations.</h2>
            <div className="service-grid">
              {testimonials.slice(0, 3).map((item) => (
                <blockquote className="panel" key={item.slug} style={{ margin: 0 }}>
                  <p style={{ marginTop: 0 }}>“{item.quote}”</p>
                  <footer style={{ fontWeight: 650, fontSize: '0.9rem' }}>— {item.authorName}</footer>
                </blockquote>
              ))}
            </div>
          </section>
        </ScrollReveal>
      )}

      <ScrollReveal>
        <section className="site-width section faq-home">
          <div>
            <span className="eyebrow">COMMON QUESTIONS</span>
            <h2>Before you start.</h2>
            <Link className="text-link" href="/faqs">
              All FAQs <ArrowUpRight size={17} />
            </Link>
          </div>
          <div className="faq-list">
            {questions.slice(0, 4).map((question) => (
              <details key={question.slug ?? question.title}>
                <summary>{'question' in question ? (question.question ?? question.title) : question.title}</summary>
                <p>{question.answer}</p>
              </details>
            ))}
          </div>
        </section>
      </ScrollReveal>

      <section className="site-width section final-cta">
        <h2>What can your roof do?</h2>
        <SolarLink />
      </section>
    </>
  );
}
