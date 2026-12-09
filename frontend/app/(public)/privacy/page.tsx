import type { Metadata } from 'next';
import { brand } from '@/lib/public-api';

export const metadata: Metadata = {
  title: 'Privacy policy',
  description: `How ${brand} collects, stores, and uses enquiry, roof geometry, and site-visit booking information.`,
  alternates: { canonical: '/privacy' },
};

export default function PrivacyPage() {
  return (
    <section className="site-width section article-wrap">
      <span className="eyebrow">PRIVACY</span>
      <h1 className="page-title">Privacy policy.</h1>
      <p className="intro">
        We collect only the information needed to prepare your rooftop solar estimate and coordinate your requested site survey.
      </p>
      <div className="prose">
        <h2>Information you provide</h2>
        <p>
          When you submit an enquiry, we store your name, phone number, optional email address, message, consent confirmation, and the roof geometry and calculation snapshot you created.
        </p>
        <h2>How we use it</h2>
        <p>
          Your contact details and saved roof plan are used solely by our solar advisory and engineering team to follow up on your enquiry, schedule site visits, and prepare your quote. We do not sell or publish customer personal information.
        </p>
        <h2>Signed booking &amp; report links</h2>
        <p>
          Site-visit booking links and PDF estimate downloads use expiring, purpose-scoped signed tokens so your enquiry details cannot be accessed by guessing a URL.
        </p>
      </div>
    </section>
  );
}
