import type { SectionProps } from '../types';
import type { HeroSection } from '../schemas';
import { CtaGroup, SectionImage, SectionShell, gradientTextProps } from '../shared';
import { Reveal } from '../../motion/reveal';
import { Parallax } from '../../motion/scroll-stage';

export function Hero({ section, site, defaultMotion }: SectionProps<HeroSection>) {
  const motion = section.motion ?? defaultMotion;
  const { basePath } = site.config;
  const visual = section.visual ?? section.visualDark;
  const hasVisual = Boolean(visual);
  const stage = section.visualStyle === 'stage';
  const hasAlternate = Boolean(section.visual && section.visualDark);
  const ratio = stage ? '5 / 2' : '16 / 9';

  return (
    <SectionShell
      type="hero"
      background={section.background}
      padding={section.padding}
      {...(section.id ? { id: section.id } : {})}
      motion={motion}
      className={stage ? 'zellij-hero zellij-hero-stage' : 'zellij-hero'}
      full={section.visualStyle === 'full-bleed'}
    >
      <div
        className={section.visualStyle === 'full-bleed' ? 'zellij-container' : undefined}
        data-has-visual={hasVisual}
      >
        <div className="zellij-hero-copy">
          {section.badge ? (
            <Reveal motion={motion} as="p" className="zellij-badge">
              {section.badge}
            </Reveal>
          ) : null}

          <Reveal
            motion={motion}
            as="h1"
            index={section.badge ? 1 : 0}
            {...gradientTextProps(section.titleGradient, 'zellij-hero-headline')}
          >
            {section.headline}
          </Reveal>

          {section.subhead ? (
            <Reveal motion={motion} as="p" className="zellij-hero-subhead" index={2}>
              {section.subhead}
            </Reveal>
          ) : null}

          {section.cta.length > 0 ? (
            <Reveal motion={motion} index={3}>
              <CtaGroup cta={section.cta} />
            </Reveal>
          ) : null}
        </div>
      </div>

      {visual ? (
        <Reveal
          motion={motion}
          index={4}
          className={`zellij-hero-visual zellij-hero-visual-${section.visualStyle}`}
        >
          {/* Gentle parallax under `expressive`; inert otherwise. */}
          <Parallax motion={motion} className={hasAlternate ? 'zellij-hero-parallax zellij-hero-pair' : 'zellij-hero-parallax'}>
            <SectionImage
              basePath={basePath}
              src={visual}
              alt={section.alt ?? ''}
              ratio={ratio}
              // The hero image is the LCP element on most landing pages.
              priority
              sizes="(max-width: 900px) 100vw, 1100px"
            />
            {section.visual && section.visualDark ? (
              <SectionImage
                basePath={basePath}
                src={section.visualDark}
                alt={section.alt ?? ''}
                className="zellij-hero-dark"
                ratio={ratio}
                sizes="(max-width: 900px) 100vw, 1100px"
              />
            ) : null}
          </Parallax>
        </Reveal>
      ) : null}
    </SectionShell>
  );
}
