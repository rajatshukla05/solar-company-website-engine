'use client';

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { CalendarDays, ChevronDown, ClipboardList, Files, Gauge, LogOut, Menu, Settings2, Sun, Users, X } from 'lucide-react';
import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import RouteTransition from '../route-transition';
import { brand, getSession, request, setSession, type Session } from './api';

const Auth = createContext<Session | null>(null);
const navigation = [
  { href: '/admin', label: 'Overview', icon: Gauge },
  { href: '/admin/leads', label: 'Leads', icon: ClipboardList },
  { href: '/admin/calendar', label: 'Calendar', icon: CalendarDays, admin: true },
  { href: '/admin/settings', label: 'Calculator settings', icon: Settings2, admin: true },
  { href: '/admin/users', label: 'Team', icon: Users, admin: true },
];
const content = [['projects', 'Projects'], ['posts', 'Blog posts'], ['faqs', 'FAQs'], ['testimonials', 'Testimonials']];

export function useSession() {
  const session = useContext(Auth);
  if (!session) throw new Error('Admin session is unavailable.');
  return session;
}

export function AdminOnly({ children }: { children: ReactNode }) {
  return useSession().user.role === 'ADMIN'
    ? children
    : <div className="ad-empty"><h2>Admin access required</h2><Link href="/admin/leads">Open assigned leads</Link></div>;
}

export function AdminShell({ children }: { children: ReactNode }) {
  const router = useRouter();
  const path = usePathname();
  const [session, updateSession] = useState<Session | null>(null);
  const [mobile, setMobile] = useState(false);
  const [contentOpen, setContentOpen] = useState(true);

  useEffect(() => {
    const current = getSession();
    if (current) updateSession(current);
    else router.replace('/login');
  }, [router]);

  async function logout() {
    if (!session) return;
    try { await request('/auth/logout', { method: 'POST' }, session.token); }
    finally {
      setSession(null);
      router.replace('/login');
    }
  }

  if (!session) return <div className="ad-shell-loading" role="status">Opening your workspace…</div>;
  const isAdmin = session.user.role === 'ADMIN';
  return (
    <Auth.Provider value={session}>
      <div className="ad-shell">
        <button type="button" className={mobile ? 'ad-overlay is-visible' : 'ad-overlay'} onClick={() => setMobile(false)} aria-label="Close navigation" />
        <aside className={mobile ? 'ad-sidebar is-open' : 'ad-sidebar'}>
          <Link className="ad-brand" href="/admin" onClick={() => setMobile(false)}>
            <span className="ad-brand-icon"><Sun size={20} /></span>
            <span>{brand}<small>Operations</small></span>
          </Link>
          <nav aria-label="Operations">
            {navigation.filter((entry) => !entry.admin || isAdmin).map(({ href, label, icon: Icon }) => (
              <Link key={href} href={href} aria-current={path === href ? 'page' : undefined} onClick={() => setMobile(false)}>
                <Icon size={17} />{label}
              </Link>
            ))}
            {isAdmin && <>
              <button type="button" className="ad-sidebar-section" onClick={() => setContentOpen(!contentOpen)} aria-expanded={contentOpen}>
                <Files size={17} /> Website content <ChevronDown size={15} />
              </button>
              {contentOpen && <div className="ad-subnav">
                {content.map(([slug, label]) => <Link key={slug} href={'/admin/content/' + slug} onClick={() => setMobile(false)}
                  aria-current={path === '/admin/content/' + slug ? 'page' : undefined}>{label}</Link>)}
              </div>}
            </>}
          </nav>
          <div className="ad-sidebar-bottom">
            <div className="ad-user"><span>{session.user.name.slice(0, 2).toUpperCase()}</span><div>{session.user.name}<small>{isAdmin ? 'Administrator' : 'Sales'}</small></div></div>
            <button type="button" className="ad-icon" onClick={() => void logout().catch(() => null)} aria-label="Sign out"><LogOut size={18} /></button>
          </div>
        </aside>
        <div className="ad-main">
          <header className="ad-topbar">
            <button type="button" className="ad-icon ad-menu" onClick={() => setMobile(!mobile)} aria-label={mobile ? 'Close navigation' : 'Open navigation'} aria-expanded={mobile}>{mobile ? <X size={20} /> : <Menu size={20} />}</button>
            <span>Solar operations</span><Link href="/">View public site ↗</Link>
          </header>
          <main className="ad-page">
            <RouteTransition>{children}</RouteTransition>
          </main>
        </div>
      </div>
    </Auth.Provider>
  );
}

export function PageHeading({ title, description, children }: { title: string; description?: string; children?: ReactNode }) {
  return <div className="ad-page-heading"><div><h1>{title}</h1>{description && <p>{description}</p>}</div>{children && <div className="ad-actions">{children}</div>}</div>;
}

export function Feedback({ error, success, loading }: { error?: string; success?: string; loading?: boolean }) {
  return <>{error && <p role="alert" className="ad-feedback is-error">{error}</p>}
    {success && <p role="status" className="ad-feedback is-success">{success}</p>}
    {loading && <div className="ad-skeleton" role="status" aria-label="Loading data"><span /><span /><span /></div>}</>;
}
