import type { Metadata } from 'next';
import BookingClient from '@/components/booking-client';

export const metadata: Metadata = {
  title: 'Book a site visit',
  robots: { index: false, follow: false },
};

export default async function BookLeadPage({
  searchParams,
}: {
  params: Promise<{ leadId: string }>;
  searchParams: Promise<{ token?: string }>;
}) {
  const { token } = await searchParams;
  return (
    <section className="site-width section article-wrap">
      <span className="eyebrow">SITE SURVEY</span>
      <h1 className="page-title">Schedule your roof survey.</h1>
      <p className="intro">
        Pick an available slot so an engineer can verify your roof structure, shading, and electrical connection.
      </p>
      <BookingClient token={token} />
    </section>
  );
}
