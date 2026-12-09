import type { Metadata } from 'next';
import { MapPinned, PanelsTopLeft, ShieldCheck, SlidersHorizontal } from 'lucide-react';
import ScrollReveal from '@/components/scroll-reveal';
import { SolarLink } from '@/components/site';

export const metadata: Metadata = {
  title: 'How it works',
  description: 'Step-by-step guide from satellite roof mapping and panel layout to an engineering site survey.',
  alternates: { canonical: '/how-it-works' },
};

const steps = [
  {
    icon: MapPinned,
    title: '1. Locate and outline your roof',
    text: 'Search your address on the satellite map and draw one or more roof polygons. Mark obstacles like water tanks, parapet shadows, or AC units so they are excluded.',
  },
  {
    icon: SlidersHorizontal,
    title: '2. Enter your electricity usage',
    text: 'Provide your monthly units (kWh) or monthly electricity bill along with your city and property type. If satellite imagery is unavailable, you can still generate a bill-only estimate.',
  },
  {
    icon: PanelsTopLeft,
    title: '3. Review physically scaled panel layout',
    text: 'The planner projects your roof into local metric coordinates, applies edge and obstacle clearances, and places dark-blue panel rectangles at real dimensions.',
  },
  {
    icon: ShieldCheck,
    title: '4. Book an engineering site survey',
    text: 'Save your estimate and choose a site-visit slot. Our team reviews your exact saved roof design and verifies shading, structure, and electrical connections on site.',
  },
];

export default function HowItWorksPage() {
  return (
    <section className="site-width section article-wrap">
      <span className="eyebrow">PROCESS</span>
      <h1 className="page-title">From satellite roof to site survey.</h1>
      <p className="intro">
        Four clear steps to check how much solar your roof can hold and what it could save over 25 years.
      </p>
      <ScrollReveal>
        <div className="service-grid">
          {steps.map(({ icon: Icon, title, text }) => (
            <div className="panel" key={title}>
              <Icon size={24} aria-hidden />
              <h3>{title}</h3>
              <p>{text}</p>
            </div>
          ))}
        </div>
      </ScrollReveal>
      <ScrollReveal>
        <div className="panel">
          <h2>Start your own roof plan</h2>
          <p>It takes less than two minutes to draw your roof or check a bill-based estimate.</p>
          <SolarLink />
        </div>
      </ScrollReveal>
    </section>
  );
}
