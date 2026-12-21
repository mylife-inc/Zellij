'use client';

import { useEffect, useId, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';

export interface LinkedPanel {
  label: string;
  swatch?: string;
  x?: string;
  y?: string;
  content: ReactNode;
}

/** A single active index controls every view, fact, paragraph and action
 * within a choice. All alternatives are server-rendered in reading order. */
export function LinkedPanels({ label, panels, mode, wrap, backdrop, details }: {
  label: string; panels: LinkedPanel[]; mode: string; wrap: string; details: string; backdrop?: ReactNode;
}) {
  const id = useId();
  const root = useRef<HTMLDivElement>(null);
  const buttons = useRef<Array<HTMLButtonElement | null>>([]);
  const trigger = useRef<HTMLButtonElement | null>(null);
  const swipe = useRef<number | null>(null);
  const [ready, setReady] = useState(false);
  const [active, setActive] = useState(0);
  const [expanded, expand] = useState(false);
  const points = mode === 'points';
  const gallery = mode === 'gallery';
  const tabs = mode === 'tabs';
  const disclosure = points && details !== 'inline';
  const count = panels.length;

  useEffect(() => {
    function followTarget() {
      let target: HTMLElement | null;
      try { target = document.getElementById(decodeURIComponent(location.hash.slice(1))); } catch { return; }
      if (!target || !root.current?.contains(target)) return;
      const regions = root.current.querySelectorAll(':scope > .zs-panels > .zs-panel');
      const index = Array.from(regions).findIndex(region => region.contains(target));
      if (index < 0) return;
      setActive(index);
      expand(true);
      requestAnimationFrame(() => target?.scrollIntoView({ block: 'start' }));
    }
    setReady(true);
    followTarget();
    window.addEventListener('hashchange', followTarget);
    return () => window.removeEventListener('hashchange', followTarget);
  }, []);
  useEffect(() => {
    const regions = root.current?.querySelectorAll<HTMLElement>(':scope > .zs-panels > .zs-panel');
    regions?.forEach(region => {
      if (region.hidden) region.querySelectorAll('video').forEach(video => video.pause());
    });
  }, [active, expanded]);

  function choose(index: number, from?: HTMLButtonElement) {
    if (wrap === 'none' && (index < 0 || index >= count)) return;
    if (from) {
      trigger.current = from;
      // A pointer click on a button need not move focus in WebKit. Keep
      // Escape inside the same disclosure after switching hot spots.
      if (disclosure) from.focus({ preventScroll: true });
    }
    setActive((index + count) % count);
    expand(true);
  }
  function close() {
    expand(false);
    trigger.current?.focus();
  }
  function navigate(event: KeyboardEvent<HTMLButtonElement>, index: number) {
    const rtl = getComputedStyle(event.currentTarget).direction === 'rtl';
    const next = event.key === 'Home' ? 0 : event.key === 'End' ? count - 1
      : event.key === (rtl ? 'ArrowLeft' : 'ArrowRight') || event.key === 'ArrowDown' ? index + 1
      : event.key === (rtl ? 'ArrowRight' : 'ArrowLeft') || event.key === 'ArrowUp' ? index - 1 : undefined;
    if (next === undefined) return;
    event.preventDefault();
    if (wrap === 'none' && (next < 0 || next >= count)) return;
    const button = buttons.current[(next + count) % count];
    choose(next, button ?? undefined);
    button?.focus();
  }
  return <div className="zs-linked" data-controls={mode} ref={root} onKeyDown={event => {
    if (disclosure && expanded && event.key === 'Escape') { event.stopPropagation(); close(); }
  }}>
    {backdrop && <div className="zs-map">
      {backdrop}
      {ready && panels.map((item, i) => <button type="button" key={i} className="zs-point"
        style={{ left: item.x, top: item.y }} aria-label={item.label}
        aria-controls={id + '-panel-' + i} aria-expanded={active === i && (!disclosure || expanded)}
        onClick={e => choose(i, e.currentTarget)}>{i + 1}</button>)}
    </div>}
    {ready && (mode === 'picker'
      ? <label className="zs-picker">{label}<select value={active} onChange={e => choose(Number(e.target.value))}>
          {panels.map((item, i) => <option value={i} key={i}>{item.label}</option>)}
        </select></label>
      : <div className="zs-options" role={tabs ? 'tablist' : 'group'} aria-label={label}>
        {gallery && <button type="button" disabled={wrap === 'none' && !active} onClick={() => choose(active - 1)}>Previous</button>}
        {panels.map((item, i) => <button type="button" key={i} id={id + '-option-' + i}
          ref={el => { buttons.current[i] = el; }}
          role={tabs ? 'tab' : undefined} tabIndex={active === i ? 0 : -1}
          aria-selected={tabs ? active === i : undefined}
          aria-pressed={tabs || disclosure ? undefined : active === i}
          aria-expanded={disclosure ? active === i && expanded : undefined}
          aria-controls={id + '-panel-' + i}
          onKeyDown={e => navigate(e, i)} onClick={e => choose(i, e.currentTarget)}>
          {mode === 'swatches' && <span className="zs-swatch" aria-hidden="true" style={{backgroundColor:item.swatch}} />}
          {points && (i + 1) + '. '}{item.label}
        </button>)}
        {gallery && <button type="button" disabled={wrap === 'none' && active === count - 1} onClick={() => choose(active + 1)}>Next</button>}
      </div>)}
    {ready && <span className="zs-notice" role="status">{panels[active]?.label} · {active + 1} / {count}</span>}
    <div className="zs-panels"
      onPointerDown={e => {
        if (!gallery || !e.isPrimary || e.button !== 0 || (e.target as Element).closest('button, a, video, input, select')) return;
        swipe.current = e.clientX;
        e.currentTarget.setPointerCapture(e.pointerId);
      }}
      onPointerCancel={() => { swipe.current = null; }}
      onPointerUp={e => {
        if (swipe.current === null) return;
        const delta = e.clientX - swipe.current;
        swipe.current = null;
        if (Math.abs(delta) > 35) choose(active + (delta < 0 ? 1 : -1));
      }}>
      {panels.map((panel, i) => <div className="zs-panel" key={i} id={id + '-panel-' + i}
        role={ready && tabs ? 'tabpanel' : 'region'} aria-label={panel.label}
        tabIndex={ready ? 0 : undefined} hidden={ready && (active !== i || (disclosure && !expanded))}>
        {panel.content}
        {ready && disclosure && <button type="button" onClick={close}>Close detail</button>}
      </div>)}
    </div>
  </div>;
}
