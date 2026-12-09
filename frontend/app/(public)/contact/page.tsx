import type { Metadata } from 'next';
import { Mail, MapPin, Phone } from 'lucide-react';
import LeadForm from '@/components/lead-form';
import ScrollReveal from '@/components/scroll-reveal';
import { brand } from '@/lib/public-api';

export const metadata: Metadata = {
  title: 'Contact',
  description: `Contact ${brand} for rooftop solar enquiries, site surveys, and system sizing support.`,
  alternates: { canonical: '/contact' },
};

export default function ContactPage() {
  const phone = process.env.NEXT_PUBLIC_BUSINESS_PHONE;
  const address = process.env.NEXT_PUBLIC_BUSINESS_ADDRESS;
  const email = process.env.NEXT_PUBLIC_BUSINESS_EMAIL;

  return (
    <section className="site-width section article-wrap">
      <span className="eyebrow">CONTACT</span>
      <h1 className="page-title">Talk with our solar team.</h1>
      <p className="intro">
        Request a callback or share your questions about residential, commercial, or industrial rooftop solar.
      </p>
      {(phone || address || email) && (
        <div className="panel" style={{ display: 'grid', gap: '10px' }}>
          {phone && (
            <p style={{ display: 'flex', alignItems: 'center', gap: '10px', margin: 0 }}>
              <Phone size={18} aria-hidden /> <span>{phone}</span>
            </p>
          )}
          {email && (
            <p style={{ display: 'flex', alignItems: 'center', gap: '10px', margin: 0 }}>
              <Mail size={18} aria-hidden /> <span>{email}</span>
            </p>
          )}
          {address && (
            <p style={{ display: 'flex', alignItems: 'center', gap: '10px', margin: 0 }}>
              <MapPin size={18} aria-hidden /> <span>{address}</span>
            </p>
          )}
        </div>
      )}
      <ScrollReveal>
        <div style={{ marginTop: '24px' }}>
          <LeadForm />
        </div>
      </ScrollReveal>
    </section>
  );
}
