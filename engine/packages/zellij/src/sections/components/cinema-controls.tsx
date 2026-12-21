// Internal to the CardCarouselTrack client boundary. The track ref stays local.
import { useEffect, useState, type RefObject } from 'react';

interface Props {
  track: RefObject<HTMLDivElement | null>;
  labels: string[];
  motion?: string;
}

// Use the existing snap track for touch, keyboard and timed movement. No slide
// clones, so links, reading order and printed content keep a single identity.
export function CinemaControls({ track, labels, motion }: Props) {
  const [active, setActive] = useState(0);
  const [allowed, setAllowed] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [campaign, setCampaign] = useState(false);

  useEffect(() => {
    const node = track.current;
    if (!node) return;
    const autoplay = !!node.closest('[data-campaign]');
    setCampaign(autoplay);
    const reduced = matchMedia('(prefers-reduced-motion: reduce)');
    function syncMotion() {
      setAllowed(!reduced.matches && motion !== 'none');
      if (reduced.matches || motion === 'none') setPlaying(false);
    }
    function measure() {
      if (!node) return;
      setActive(currentPanel(node, labels.length));
    }
    syncMotion();
    // Start on first sight only. A pause or manual navigation must persist.
    const start = new IntersectionObserver(([entry]) => {
      if (!entry?.isIntersecting) return;
      start.disconnect();
      if (autoplay && !reduced.matches && motion !== 'none' && !document.hidden) setPlaying(true);
    });
    if (autoplay) start.observe(node);
    measure();
    const resize = new ResizeObserver(measure);
    resize.observe(node);
    reduced.addEventListener('change', syncMotion);
    node.addEventListener('scroll', measure, { passive: true });
    return () => {
      start.disconnect();
      resize.disconnect();
      reduced.removeEventListener('change', syncMotion);
      node.removeEventListener('scroll', measure);
    };
  }, [track, motion, labels.length]);

  useEffect(() => {
    const node = track.current;
    if (!node || !playing) return;
    const stop = () => setPlaying(false);
    const observer = new IntersectionObserver(([entry]) => {
      if (!entry?.isIntersecting) stop();
    });
    observer.observe(node);
    const container = node.parentElement;
    const manual = (event: Event) => {
      if (!(event.target instanceof Element && event.target.closest('.zs-play'))) stop();
    };
    const events = ['pointerdown', 'wheel', 'focusin', 'keydown', 'click'];
    for (const event of events) container?.addEventListener(event, manual, { passive: true });
    document.addEventListener('visibilitychange', stop);
    const timer = window.setInterval(() => {
      const next = (currentPanel(node, labels.length) + 1) % labels.length;
      goTo(node, next, true);
    }, 6000);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', stop);
      for (const event of events) container?.removeEventListener(event, manual);
      observer.disconnect();
    };
  }, [track, playing, labels.length]);

  return (
    <div className="zs-cinema">
      {allowed && (
        <button
          type="button"
          className="zs-play"
          aria-label={playing ? 'Pause slideshow' : 'Play slideshow'}
          onClick={() => setPlaying((value) => !value)}
        >
          <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true" fill="currentColor">
            <path d={playing ? 'M3 2h3v12H3zM10 2h3v12h-3z' : 'M3 1l11 7L3 15z'} />
          </svg>
        </button>
      )}
      {labels.length <= (campaign ? 10 : 8) ? (
        labels.map((label, i) => (
          <button
            type="button"
            className="zs-dot"
            key={i}
            aria-label={'Show ' + label}
            aria-current={i === active || undefined}
            onClick={(event) => track.current && goTo(track.current, i, allowed && event.detail !== 0)}
          />
        ))
      ) : (
        <span>
          {active + 1} / {labels.length}
        </span>
      )}
    </div>
  );
}

function currentPanel(node: HTMLDivElement, count: number) {
  const range = node.scrollWidth - node.clientWidth;
  const index = range > 0 ? Math.round((Math.abs(node.scrollLeft) / range) * (count - 1)) : 0;
  return Math.min(index, count - 1);
}

function goTo(node: HTMLDivElement, index: number, animate: boolean) {
  const panels = node.querySelectorAll<HTMLElement>(':scope > [data-zellij-card]:not([hidden])');
  const target = panels[index];
  if (target && panels[0])
    node.scrollTo({
      left: target.offsetLeft - panels[0].offsetLeft,
      behavior: animate ? 'smooth' : 'instant',
    });
}
