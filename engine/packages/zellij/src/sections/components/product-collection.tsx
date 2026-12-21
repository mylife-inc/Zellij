'use client';

import { useEffect, useId, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { CardCarouselTrack } from './card-carousel-track';

export interface CollectionItem {
  label: string;
  group: string;
  title: ReactNode;
  picture?: ReactNode;
  copy?: ReactNode;
  detail?: ReactNode;
}

interface Props {
  label: string;
  mode: 'rail' | 'pairs' | 'faq';
  cinema: boolean;
  details: string;
  motion: string;
  items: CollectionItem[];
}

/** One copy of each authored heading, media item and detail in the DOM.
 * The server version is a sequence of articles. Enhancement is local. */
export function ProductCollection({ label, mode, cinema, details, motion, items }: Props) {
  const root = useRef<HTMLDivElement>(null);
  const id = useId();
  const [ready, setReady] = useState(false);
  const [group, filter] = useState('');
  const [open, setOpen] = useState<number[]>(mode === 'pairs' ? [0] : []);
  const dialogs = useRef<Array<HTMLDialogElement | null>>([]);
  const buttons = useRef<Array<HTMLButtonElement | null>>([]);
  const rail = mode === 'rail';
  const paired = mode === 'pairs';
  const groups = [...new Set(items.map((item) => item.group).filter(Boolean))];

  useEffect(() => {
    // The inline fallback is replaced by a dialog during enhancement.
    // Resolve deep links only after that replacement has committed.
    if (!ready) {
      setReady(true);
      return;
    }
    let frame = 0;
    function follow() {
      cancelAnimationFrame(frame);
      let target: HTMLElement | null;
      try {
        target = document.getElementById(decodeURIComponent(location.hash.slice(1)));
      } catch {
        return;
      }
      const cards = root.current?.querySelectorAll<HTMLElement>(
        ':scope > .zs-fold, :scope > .zellij-carousel-track > .zs-card',
      );
      for (const dialog of dialogs.current) if (dialog?.open && !dialog.contains(target)) dialog.close();
      if (!target || !cards) return;
      const index = Array.from(cards).findIndex((card) => card.contains(target));
      if (index < 0) return;
      filter((previous) => (previous && previous !== items[index]?.group ? '' : previous));
      if (mode !== 'rail')
        setOpen((previous) =>
          mode === 'pairs' ? [index] : previous.includes(index) ? previous : [...previous, index],
        );
      frame = requestAnimationFrame(() => {
        const dialog = dialogs.current[index];
        if (dialog && !dialog.open && dialog.contains(target)) dialog.showModal();
        target?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
      });
    }
    follow();
    window.addEventListener('hashchange', follow);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener('hashchange', follow);
    };
  }, [items, mode, ready]);

  function toggle(index: number) {
    setOpen((previous) =>
      paired
        ? [index]
        : previous.includes(index)
          ? previous.filter((value) => value !== index)
          : [...previous, index],
    );
  }
  const content = items.map((item, i) => {
    const panel = id + '-item-' + i;
    const expanded = !ready || open.includes(i);
    if (!rail)
      return (
        <div className="zs-fold" key={i}>
          <div className="zs-fold-text">
            <div className="zs-fold-heading">
              {item.title}
              {ready && (
                <button
                  type="button"
                  aria-label={item.label}
                  aria-expanded={expanded}
                  aria-controls={panel + (item.picture ? ' ' + panel + '-media' : '')}
                  aria-disabled={(paired && expanded) || undefined}
                  ref={(node) => {
                    buttons.current[i] = node;
                  }}
                  onClick={() => toggle(i)}
                  onKeyDown={(event) => {
                    const next =
                      event.key === 'ArrowDown'
                        ? (i + 1) % items.length
                        : event.key === 'ArrowUp'
                          ? (i - 1 + items.length) % items.length
                          : event.key === 'Home'
                            ? 0
                            : event.key === 'End'
                              ? items.length - 1
                              : -1;
                    if (next >= 0) {
                      event.preventDefault();
                      buttons.current[next]?.focus();
                    }
                  }}
                >
                  <span aria-hidden="true">{expanded ? '−' : '+'}</span>
                </button>
              )}
            </div>
            <div id={panel} hidden={!expanded} className="zs-fold-body">
              {item.copy}
            </div>
          </div>
          {item.picture && (
            <div id={panel + '-media'} className="zs-fold-media" hidden={!expanded}>
              {item.picture}
            </div>
          )}
        </div>
      );
    return (
      <div key={i} className="zs-card" data-zellij-card="" hidden={Boolean(group && item.group !== group)}>
        {item.group && <p className="zs-category">{item.group}</p>}
        {item.title}
        {item.picture}
        {item.copy}
        {item.detail &&
          (ready && details !== 'inline' ? (
            <>
              <button
                type="button"
                ref={(node) => {
                  buttons.current[i] = node;
                }}
                className="zs-more"
                aria-label={'More about ' + item.label}
                aria-haspopup="dialog"
                aria-controls={panel}
                onClick={() => dialogs.current[i]?.showModal()}
              >
                <span aria-hidden="true">+</span>
              </button>
              <dialog
                id={panel}
                className="zs-sheet"
                ref={(node) => {
                  dialogs.current[i] = node;
                }}
                aria-label={item.label}
                onClose={(event) => {
                  event.currentTarget.querySelectorAll('video').forEach((video) => video.pause());
                  buttons.current[i]?.focus({ preventScroll: true });
                }}
              >
                <button type="button" aria-label="Close details" onClick={() => dialogs.current[i]?.close()}>
                  ×
                </button>
                <strong className="zs-sheet-name">{item.label}</strong>
                {item.detail}
              </dialog>
            </>
          ) : (
            item.detail
          ))}
      </div>
    );
  });
  return (
    <div
      ref={root}
      style={{ '--zs-fold-count': items.length } as CSSProperties}
      className="zs-collection"
      data-mode={mode}
      data-ready={ready}
      role="group"
      aria-label={label}
    >
      {ready && groups.length > 0 && (
        <div className="zs-options" role="group" aria-label={'Filter ' + label}>
          {['', ...groups].map((name) => (
            <button type="button" key={name} aria-pressed={group === name} onClick={() => filter(name)}>
              {name || 'All'}
            </button>
          ))}
        </div>
      )}
      {rail ? (
        <CardCarouselTrack
          label={label}
          motion={motion}
          filter={group}
          slides={
            cinema
              ? items.filter((item) => !group || group === item.group).map((item) => item.label)
              : undefined
          }
        >
          {content}
        </CardCarouselTrack>
      ) : (
        content
      )}
    </div>
  );
}
