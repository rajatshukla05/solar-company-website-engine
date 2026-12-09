import Link from 'next/link';
import { ArrowRight, Menu, Sun } from 'lucide-react';
import { brand, siteUrl } from '@/lib/public-api';

const navigation = [
  ['Services', '/#services'], ['Projects', '/projects'], ['How it works', '/how-it-works'], ['Subsidy', '/subsidy'],
];

export function SolarLink({ children = 'Design your solar roof', href = '/solar-calculator', secondary = false }: {
  children?: React.ReactNode; href?: string; secondary?: boolean;
}) {
  return <Link className={secondary ? 'button button-secondary' : 'button button-primary'} href={href}>{children}<ArrowRight size={17} aria-hidden /></Link>;
}

export function SiteHeader() {
  return <header className="site-header"><div className="site-width header-inner">
    <Link href="/" className="wordmark"><span className="brand-icon"><Sun size={21} aria-hidden /></span>{brand}</Link>
    <nav className="desktop-nav" aria-label="Main navigation">{navigation.map(([label, href]) => <Link href={href} key={href}>{label}</Link>)}</nav>
    <div className="desktop-cta"><SolarLink>Get an estimate</SolarLink></div>
    <details className="mobile-nav"><summary aria-label="Open navigation"><Menu size={22} /></summary><nav aria-label="Mobile navigation">
      {navigation.map(([label, href]) => <Link href={href} key={href}>{label}</Link>)}<Link href="/solar-calculator">Get an estimate</Link>
    </nav></details>
  </div></header>;
}

export function SiteFooter() {
  const creditUrl = process.env.NEXT_PUBLIC_ANGAAR_URL ?? '/about#credits';
  return <footer className="site-footer"><div className="site-width">
    <div className="footer-grid">
      <div><Link href="/" className="wordmark"><span className="brand-icon"><Sun size={21} aria-hidden /></span>{brand}</Link><p>Plan rooftop solar around your property and electricity use.</p>{!process.env.NEXT_PUBLIC_BRAND_NAME && <small>Demonstration brand</small>}</div>
      <nav aria-label="Explore"><strong>Explore</strong><Link href="/about">About</Link><Link href="/projects">Projects</Link><Link href="/blog">Journal</Link></nav>
      <nav aria-label="Resources"><strong>Resources</strong><Link href="/subsidy">Solar subsidy</Link><Link href="/faqs">FAQs</Link><Link href="/contact">Contact</Link></nav>
      <nav aria-label="Services"><strong>Solutions</strong><Link href="/services/residential">Residential</Link><Link href="/services/commercial">Commercial</Link><Link href="/services/industrial">Industrial</Link></nav>
    </div>
    <div className="footer-bottom"><Link href="/privacy">Privacy</Link><Link href={creditUrl}>Designed &amp; developed by The Angaar Labs</Link><Link href="/login">Team sign in</Link></div>
  </div></footer>;
}

export function StructuredData({ data }: { data: object }) {
  return <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(data).replace(/</g, '\\u003c') }} />;
}

export function BusinessStructuredData() {
  if (!process.env.NEXT_PUBLIC_BRAND_NAME || !process.env.NEXT_PUBLIC_BUSINESS_PHONE || !process.env.NEXT_PUBLIC_BUSINESS_ADDRESS) return null;
  return <StructuredData data={{ '@context': 'https://schema.org', '@type': 'LocalBusiness', name: brand, url: siteUrl,
    telephone: process.env.NEXT_PUBLIC_BUSINESS_PHONE, address: { '@type': 'PostalAddress', streetAddress: process.env.NEXT_PUBLIC_BUSINESS_ADDRESS } }} />;
}
