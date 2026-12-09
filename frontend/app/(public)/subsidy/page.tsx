import type { Metadata } from 'next';
import ScrollReveal from '@/components/scroll-reveal';
import { SolarLink } from '@/components/site';

export const metadata: Metadata = {
  title: 'Solar subsidy',
  description: 'Understand residential rooftop solar subsidy eligibility, slab assumptions, and verification steps.',
  alternates: { canonical: '/subsidy' },
};

export default function SubsidyPage() {
  return (
    <section className="site-width section article-wrap">
      <span className="eyebrow">RESIDENTIAL SUBSIDY</span>
      <h1 className="page-title">Understand residential solar subsidy.</h1>
      <p className="intro">
        Residential rooftop solar installations may qualify for central government subsidy support under applicable national schemes, subject to DISCOM feasibility and portal approval.
      </p>
      <div className="prose">
        <h2>Illustrative slab structure</h2>
        <p>
          Our calculator applies the configured residential subsidy slabs maintained in system settings. Commercial and industrial installations do not receive residential subsidy and are calculated at ₹0 subsidy.
        </p>
        <h2>Important disclaimer</h2>
        <p>
          Subsidy amounts shown in the online calculator are illustrative estimates based on configured rates, not verified current government policy. Always confirm current eligibility, sanctioned load limits, and disbursement rules on the official PM Surya Ghar portal and with your local electricity distributor before committing.
        </p>
      </div>
      <ScrollReveal>
        <div className="panel">
          <h2>Check your estimated net cost</h2>
          <p>Run the roof designer to see gross cost, illustrative subsidy, and projected payback for your usage.</p>
          <SolarLink />
        </div>
      </ScrollReveal>
    </section>
  );
}
