import { publicApi } from './public-api';

export interface ContentEntry {
  slug: string;
  title: string;
  question?: string;
  answer?: string;
  description?: string;
  excerpt?: string;
  body?: string;
  content?: string;
  city?: string;
  kw?: number;
  type?: string;
  images?: string[];
  coverImage?: string;
  authorName?: string;
  quote?: string;
  featured?: boolean;
  seoTitle?: string;
  seoDescription?: string;
}
interface Page<T> { items: T[] }

export const editorialFaqs = [
  { slug: 'roof-planning-1', title: 'How do I know if my roof is suitable for solar panels?', answer: 'Use our interactive Roof Mapper to locate your property, measure your rooftop area, and visualize potential solar panel placement. Our technical team will confirm suitability during a physical site survey.' },
  { slug: 'roof-planning-2', title: 'How much does a rooftop solar system cost?', answer: 'The cost depends on the system capacity, panel specifications, roof type, installation requirements, and applicable subsidies. Use our Solar Savings Calculator to get a personalized cost estimate.' },
  { slug: 'roof-planning-3', title: 'How much can I save on my electricity bill with solar?', answer: 'Your savings depend on electricity consumption, local tariffs, system capacity, sunlight availability, and net metering policies. Our calculator provides estimated annual savings and a 25-year savings projection.' },
  { slug: 'roof-planning-4', title: 'Am I eligible for a government solar subsidy?', answer: 'Eligible residential consumers may receive government subsidies under applicable rooftop solar schemes. Eligibility and subsidy amounts depend on current government guidelines, system capacity, and other conditions.' },
  { slug: 'roof-planning-5', title: 'How many solar panels do I need for my home?', answer: 'The number of panels depends on your electricity consumption, available rooftop space, and individual panel capacity. Our Roof Mapper and Savings Calculator help recommend a suitable system size.' },
  { slug: 'roof-planning-6', title: 'How long does it take to recover my solar investment?', answer: 'The payback period depends on installation costs, applicable subsidies, electricity generation, and annual savings. Our calculator provides an estimated payback period based on your inputs.' },
  { slug: 'roof-planning-7', title: 'Do solar panels work during cloudy or rainy weather?', answer: 'Yes. Solar panels generate electricity from available daylight, although their output is generally lower during cloudy or rainy conditions compared to bright, sunny days.' },
  { slug: 'roof-planning-8', title: 'Will my solar system work during a power cut?', answer: 'Standard grid-connected solar systems automatically shut down during power outages for safety reasons. A compatible hybrid system with battery backup can provide electricity during outages.' },
  { slug: 'roof-planning-9', title: 'What is the lifespan of solar panels, and do they require maintenance?', answer: 'Solar panels typically have a useful lifespan of 25 years or more. Periodic cleaning, electrical inspections, and system monitoring help maintain performance. Actual warranties depend on the manufacturer and equipment selected.' },
  { slug: 'roof-planning-10', title: 'How can I book a solar installation site visit?', answer: 'Submit your details through our website, select an available site-visit slot, and receive a booking confirmation. Our team will assess your rooftop, verify your requirements, and prepare a personalized quotation.' },
];

export async function contentList(path: string): Promise<ContentEntry[]> {
  try {
    const data = await publicApi<Page<ContentEntry> | ContentEntry[]>(path);
    return Array.isArray(data) ? data : data.items ?? [];
  } catch { return []; }
}

export async function contentEntry(path: string): Promise<ContentEntry | null> {
  try { return await publicApi<ContentEntry>(path); } catch { return null; }
}

export async function faqs() {
  const entries = await contentList('/public/faqs?limit=30');
  return entries.length ? entries : editorialFaqs;
}

export const services = {
  residential: {
    name: 'Residential solar', headline: 'Rooftop solar for your home.',
    text: 'Size a system around your household’s electricity use and the space on your roof. Explore panel placement, projected savings and residential subsidy assumptions before a survey.',
    focus: ['Household electricity and monthly usage', 'Roof access, tanks and shading', 'Eligibility for residential subsidy'],
  },
  commercial: {
    name: 'Commercial solar', headline: 'Rooftop solar for your business.',
    text: 'Use your commercial meter readings to estimate a system for offices, stores or institutions. Site assessment can account for operating hours and your electrical setup.',
    focus: ['Daytime demand and electricity tariff', 'Panel capacity across roof sections', 'Savings assumptions and export rates'],
  },
  industrial: {
    name: 'Industrial solar', headline: 'Rooftop solar for industrial sites.',
    text: 'Outline large roof sections and estimate capacity for warehouses and industrial facilities. A survey assesses structure, access and grid connection.',
    focus: ['Large-area roof layouts', 'Load profile and sanctioned capacity', 'Structural and electrical assessment'],
  },
};
