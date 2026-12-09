import type { Metadata } from 'next';
import { brand, siteUrl } from '@/lib/public-api';
import './globals.css';

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl),
  title: { default: brand + ' | Design your rooftop solar', template: '%s | ' + brand },
  description: 'Map your roof, estimate rooftop solar costs and savings, and request a site survey.',
  openGraph: {
    type: 'website',
    siteName: brand,
    images: [{ url: '/opengraph-image', width: 1200, height: 630, alt: brand }],
  },
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="en-IN"><body>{children}</body></html>;
}
