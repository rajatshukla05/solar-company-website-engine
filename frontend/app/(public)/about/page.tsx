import type { Metadata } from 'next';
import ScrollReveal from '@/components/scroll-reveal';
import { SolarLink } from '@/components/site';
import { brand } from '@/lib/public-api';

export const metadata: Metadata = {
  title: 'About',
  description: `Learn how ${brand} helps property owners map rooftop solar potential and plan transparent site surveys.`,
  alternates: { canonical: '/about' },
};

export default function AboutPage() {
  const angaarUrl = process.env.NEXT_PUBLIC_ANGAAR_URL;
  return (
    <section className="site-width section article-wrap">
      <span className="eyebrow">ABOUT</span>
      <h1 className="page-title">Transparent rooftop solar planning.</h1>
      <p className="intro">
        {brand} combines satellite roof mapping, obstacle-aware panel placement, and server-verified rate tables so homeowners and businesses can explore realistic solar estimates before scheduling a site survey.
      </p>
      <div className="prose">
        <h2>What our planner does</h2>
        <p>
          Every estimate starts with your actual roof outline and electricity usage. You can mark water tanks, staircases, and shaded zones so panels are only placed on usable roof space.
        </p>
        <h2>Preliminary estimates vs. site survey</h2>
        <p>
          Satellite imagery cannot verify roof load capacity, structural slope, shading from nearby trees, or electrical panel condition. All online figures are preliminary estimates; final system sizing and pricing are confirmed after an in-person engineering survey.
        </p>
        <h2 id="credits">Platform engineering</h2>
        <p>
          Designed &amp; developed by{' '}
          {angaarUrl ? (
            <a href={angaarUrl} rel="noopener noreferrer" target="_blank">
              The Angaar Labs
            </a>
          ) : (
            'The Angaar Labs'
          )}
          .
        </p>
      </div>
      <ScrollReveal>
        <div className="panel">
          <h2>Ready to map your roof?</h2>
          <p>Draw your roof outline or start with your monthly electricity bill.</p>
          <SolarLink />
        </div>
      </ScrollReveal>
    </section>
  );
}
