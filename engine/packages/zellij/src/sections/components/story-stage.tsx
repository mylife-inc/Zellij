'use client';

import { useEffect, useRef, useState, type ReactNode } from 'react';
import { useExpressive } from '../../motion/use-motion';

export type StageMode = 'reveal' | 'portal' | 'exploded' | 'sequence';
const clamp = (n: number) => Math.min(1, Math.max(0, n));

/** The scroll position is the clock. Never grab wheel/touch events or advance on a timer. */
export function StoryStage({
  mode,
  label,
  motion,
  children,
}: {
  mode: StageMode;
  label: string;
  motion: string;
  children: ReactNode;
}) {
  const root = useRef<HTMLDivElement>(null);
  const allowed = useExpressive(motion === 'none' ? 'none' : 'expressive');
  const [off, setOff] = useState(false);
  useEffect(() => {
    const box = root.current;
    if (
      !box ||
      !allowed ||
      off ||
      box.closest('[data-zellij-motion="none"]') ||
      typeof IntersectionObserver === 'undefined' ||
      typeof ResizeObserver === 'undefined'
    )
      return;
    const header = document.querySelector<HTMLElement>('.zellij-header');
    const art = [
      ...box.querySelectorAll<HTMLElement>(
        ':scope > .zs-stage-art, :scope > .zs-stage-stack > .zs-stage-art',
      ),
    ];
    const captions = [...box.querySelectorAll<HTMLElement>(':scope > .zs-stage-copy')];
    const cover = box.querySelector<HTMLElement>(':scope > .zs-stage-cover > .zs-stage-copy');
    const video = box.querySelector<HTMLVideoElement>(':scope > .zs-stage-cover > video');
    const plain = matchMedia('print, (forced-colors: active)');
    let frame = 0,
      near = false,
      top = 0,
      height = 0,
      loaded = false,
      target = 0;
    const fail = () => setOff(true);
    function seek() {
      if (
        !video ||
        !near ||
        !box?.dataset.running ||
        video.readyState < 1 ||
        video.seeking ||
        document.hidden
      )
        return;
      if (!Number.isFinite(video.duration) || video.duration <= 0) return;
      const time = target * Math.max(0, video.duration - 0.05);
      if (Math.abs(time - video.currentTime) > 0.035) {
        try {
          video.currentTime = time;
        } catch {
          fail();
        }
      }
    }
    function paint() {
      frame = 0;
      if (!near || !box?.dataset.running || document.hidden) return;
      const bounds = box.getBoundingClientRect();
      const progress = clamp((top - bounds.top) / Math.max(1, bounds.height - height));
      box.style.setProperty('--zs-progress', progress.toFixed(4));
      if (mode === 'portal') {
        box.style.setProperty('--zs-entry', clamp(1 - (bounds.top - top) / height).toFixed(4));
        box.toggleAttribute('data-clear', progress > 0.57);
        target = progress;
        if (video && !loaded) {
          loaded = true;
          video.preload = 'auto';
          video.load();
        }
        seek();
      } else if (mode === 'sequence') {
        // Real caption heights keep wrapped prose and in-page links in sync on narrow screens.
        const positions = captions.map((el) => el.getBoundingClientRect().top - top);
        const mix = positions.map((y, i) => (i ? clamp((height - y) / (height * 0.36)) : 1));
        art.forEach((el, i) => {
          el.style.opacity = mix[i + 1] === 1 ? '0' : String(mix[i]);
        });
      }
    }
    function queue() {
      if (near && !frame) frame = requestAnimationFrame(paint);
    }
    function reset() {
      if (!box) return;
      delete box.dataset.running;
      delete box.dataset.clear;
      box.style.removeProperty('--zs-progress');
      box.style.removeProperty('--zs-entry');
      for (const el of art) {
        el.style.removeProperty('opacity');
      }
      if (video) {
        video.controls = true;
        video.pause();
      }
    }
    function measure() {
      if (!box) return;
      top =
        header && ['sticky', 'fixed'].includes(getComputedStyle(header).position) ? header.offsetHeight : 0;
      height = innerHeight - top;
      if (plain.matches || height < 360 || box.clientWidth < 260) {
        reset();
        return;
      }
      box.style.setProperty('--zs-top', top + 'px');
      box.style.setProperty('--zs-height', height + 'px');
      box.dataset.running = 'true';
      if (cover && cover.scrollHeight > height * 0.84) {
        reset();
        return;
      }
      if (video) {
        video.controls = false;
        video.pause();
      }
      queue();
    }
    if (mode === 'exploded')
      art.forEach((el, i) => el.style.setProperty('--zs-layer', String(i / (art.length - 1) - 0.5)));
    const observer = new IntersectionObserver(
      ([entry]) => {
        near = !!entry?.isIntersecting;
        queue();
      },
      { rootMargin: '65% 0px' },
    );
    observer.observe(box);
    // A hidden tab reports zero width. Running measurement in the observer
    // itself would resize the very box being delivered when the tab reopens.
    let measurement = 0;
    const resize = new ResizeObserver(() => {
      if (!measurement)
        measurement = requestAnimationFrame(() => {
          measurement = 0;
          measure();
        });
    });
    resize.observe(box);
    if (header) resize.observe(header);
    if (cover) resize.observe(cover);
    video?.addEventListener('loadeddata', seek);
    video?.addEventListener('seeked', seek);
    video?.addEventListener('error', fail);
    window.addEventListener('scroll', queue, { passive: true });
    window.addEventListener('resize', measure);
    document.addEventListener('visibilitychange', queue);
    plain.addEventListener('change', measure);
    measure();
    return () => {
      cancelAnimationFrame(frame);
      cancelAnimationFrame(measurement);
      resize.disconnect();
      observer.disconnect();
      window.removeEventListener('scroll', queue);
      window.removeEventListener('resize', measure);
      document.removeEventListener('visibilitychange', queue);
      plain.removeEventListener('change', measure);
      video?.removeEventListener('loadeddata', seek);
      video?.removeEventListener('seeked', seek);
      video?.removeEventListener('error', fail);
      reset();
    };
  }, [allowed, off, mode]);

  return (
    <div ref={root} className="zs-stage" data-stage={mode} role="region" aria-label={label}>
      {allowed && (
        <div className="zs-stage-switch">
          <button type="button" aria-pressed={off} onClick={() => setOff((value) => !value)}>
            {off ? 'Enable scroll effects' : 'Read without effects'}
          </button>
        </div>
      )}
      {children}
    </div>
  );
}
