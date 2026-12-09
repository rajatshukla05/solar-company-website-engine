'use client';

import { usePathname } from 'next/navigation';
import { useEffect, useState, type ReactNode } from 'react';

export default function RouteTransition({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const [navigating, setNavigating] = useState(false);

  useEffect(() => {
    setNavigating(true);
    const timer = setTimeout(() => setNavigating(false), 380);
    return () => clearTimeout(timer);
  }, [pathname]);

  return (
    <>
      {navigating && <div className="route-progress-bar" aria-hidden="true" />}
      <div key={pathname} className="route-enter">
        {children}
      </div>
    </>
  );
}
