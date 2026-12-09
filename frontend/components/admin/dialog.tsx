'use client';

import { X } from 'lucide-react';
import { useEffect, useId, useRef, type ReactNode } from 'react';

export function Dialog({ children, title, onClose, modal }: {
  children: ReactNode; title: string; onClose: () => void; modal?: boolean;
}) {
  const label = useId();
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = ref.current;
    if (dialog && !dialog.open) dialog.showModal();
  }, []);
  return (
    <dialog ref={ref} className={'ad-dialog' + (modal ? ' ad-dialog-modal' : '')} aria-labelledby={label} onCancel={(event) => { event.preventDefault(); onClose(); }}>
      <header className="ad-dialog-header"><h2 id={label}>{title}</h2><button className="ad-icon" type="button" onClick={onClose} aria-label="Close"><X size={21} /></button></header>
      <div className="ad-dialog-content">{children}</div>
    </dialog>
  );
}
