'use client';

import { useRef, type ReactNode } from 'react';

export function FilmDetail({ label, children }: { label: string; children: ReactNode }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  return <div className="zs-film">
    <button type="button" ref={trigger} onClick={() => dialog.current?.showModal()}>Watch film</button>
    <dialog ref={dialog} aria-label={label} onClose={() => {
      dialog.current?.querySelector('video')?.pause();
      trigger.current?.focus();
    }} onPlay={e => {
      document.querySelectorAll<HTMLVideoElement>('.zs-film video').forEach(video => {
        if (video !== e.target) video.pause();
      });
    }}>
      <button type="button" onClick={() => dialog.current?.close()}>Close film</button>
      {children}
    </dialog>
  </div>;
}
