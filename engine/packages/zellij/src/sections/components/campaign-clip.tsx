'use client';

import { useEffect, useRef, useState } from 'react';

/** Decorative, silent, one-shot media over an accessible, responsive still. */
export function CampaignClip({ src, mobile }: { src: string; mobile?: string }) {
  const ref = useRef<HTMLVideoElement>(null);
  const [visible, show] = useState(false);
  useEffect(() => {
    const video = ref.current;
    if (!video || video.closest('[data-motion="none"]')) return;
    const reduced = matchMedia('(prefers-reduced-motion: reduce)');
    const narrow = matchMedia('(max-width: 734px)');
    let inView = false;
    let done = false;
    let timer: number | undefined;
    function stop() {
      video?.pause();
      window.clearTimeout(timer);
      show(false);
    }
    function finish() {
      done = true;
      stop();
    }
    const sync = () => {
      stop();
      if (done || !inView || reduced.matches || document.hidden) return;
      const url = narrow.matches && mobile ? mobile : src;
      if (video.getAttribute('src') !== url) video.src = url;
      video.muted = true;
      void video.play().catch(() => {});
    };
    function playing() {
      if (!video || video.paused || reduced.matches || done) return;
      show(true);
      // Long clips also return to the still after at most five seconds.
      window.clearTimeout(timer);
      timer = window.setTimeout(finish, Math.max(0, 5000 - video.currentTime * 1000));
    }
    const observer = new IntersectionObserver(([entry]) => {
      inView = Boolean(entry?.isIntersecting);
      sync();
    });
    observer.observe(video);
    video.addEventListener('playing', playing);
    video.addEventListener('ended', finish);
    video.addEventListener('error', stop);
    reduced.addEventListener('change', sync);
    narrow.addEventListener('change', sync);
    document.addEventListener('visibilitychange', sync);
    return () => {
      observer.disconnect();
      video.removeEventListener('playing', playing);
      video.removeEventListener('ended', finish);
      video.removeEventListener('error', stop);
      reduced.removeEventListener('change', sync);
      narrow.removeEventListener('change', sync);
      document.removeEventListener('visibilitychange', sync);
      stop();
    };
  }, [src, mobile]);
  return <video className="zel-campaign-clip" data-playing={visible} ref={ref}
    muted playsInline preload="none" aria-hidden="true" />;
}
