import type { Metadata } from 'next';
import ScrollReveal from '@/components/scroll-reveal';
import { SolarLink, StructuredData } from '@/components/site';
import { faqs } from '@/lib/content';

export const metadata: Metadata = {
  title: 'FAQs',
  description: 'Answers to common questions about rooftop solar estimates, roof mapping, obstacles, and subsidies.',
  alternates: { canonical: '/faqs' },
};

export default async function FaqsPage() {
  const items = await faqs();
  const visibleItems = items
    .map((item) => ({
      question: 'question' in item ? (item.question ?? item.title) : item.title,
      answer: item.answer ?? '',
      key: item.slug ?? item.title,
    }))
    .filter((item) => item.question && item.answer);

  return (
    <section className="site-width section article-wrap">
      {visibleItems.length > 0 && (
        <StructuredData
          data={{
            '@context': 'https://schema.org',
            '@type': 'FAQPage',
            mainEntity: visibleItems.map((item) => ({
              '@type': 'Question',
              name: item.question,
              acceptedAnswer: { '@type': 'Answer', text: item.answer },
            })),
          }}
        />
      )}
      <span className="eyebrow">COMMON QUESTIONS</span>
      <h1 className="page-title">Frequently asked questions.</h1>
      <p className="intro">
        Everything you need to know about our satellite roof designer, rate assumptions, and site survey process.
      </p>
      <ScrollReveal>
        <div className="faq-list">
          {visibleItems.map((item) => (
            <details key={item.key}>
              <summary>{item.question}</summary>
              <p>{item.answer}</p>
            </details>
          ))}
        </div>
      </ScrollReveal>
      <div className="panel">
        <h2>Still have questions?</h2>
        <p>Start with your roof estimate or send us a message from the contact page.</p>
        <div className="inline-actions">
          <SolarLink />
          <SolarLink href="/contact" secondary>
            Contact us
          </SolarLink>
        </div>
      </div>
    </section>
  );
}
