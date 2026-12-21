'use client';

import { useId, useRef, useState, type ReactNode } from 'react';

export interface TabPanel {
  label: string;
  content: ReactNode;
}

/**
 * Shared implementation behind <Tabs> and <CodeGroup>. Follows the ARIA tabs
 * pattern: roving tabindex, arrow/Home/End navigation (spec §11.7).
 */
export function TabsClient({
  panels,
  variant = 'default',
}: {
  panels: TabPanel[];
  variant?: 'default' | 'code' | 'document';
}) {
  const [active, setActive] = useState(0);
  const [wide, setWide] = useState(false);
  const baseId = useId();
  const tabRefs = useRef<Array<HTMLButtonElement | null>>([]);

  if (panels.length === 0) return null;

  const focusTab = (index: number): void => {
    const next = (index + panels.length) % panels.length;
    setActive(next);
    tabRefs.current[next]?.focus();
  };

  const onKeyDown = (event: React.KeyboardEvent<HTMLButtonElement>, index: number): void => {
    switch (event.key) {
      case 'ArrowRight':
        event.preventDefault();
        focusTab(index + 1);
        break;
      case 'ArrowLeft':
        event.preventDefault();
        focusTab(index - 1);
        break;
      case 'Home':
        event.preventDefault();
        focusTab(0);
        break;
      case 'End':
        event.preventDefault();
        focusTab(panels.length - 1);
        break;
      default:
        break;
    }
  };

  return (
    <div className="zellij-tabs" data-variant={variant} data-wide={wide || undefined}>
      {variant === 'document' && (
        <button
          type="button"
          className="zellij-preview-width"
          aria-pressed={wide}
          onClick={() => setWide((value) => !value)}
        >
          <svg
            aria-hidden="true"
            width="16"
            height="16"
            viewBox="0 0 16 16"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.5"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <path d={wide ? 'M1 6h5V1M15 10h-5v5M1 1l5 5m4 4 5 5' : 'M1 6V1h5M15 10v5h-5M1 1l5 5m4 4 5 5'} />
          </svg>
          {wide ? 'Show sidebar' : 'Full width'}
        </button>
      )}
      <div className="zellij-tablist" role="tablist">
        {panels.map((panel, index) => (
          <button
            key={panel.label}
            type="button"
            role="tab"
            id={`${baseId}-tab-${index}`}
            aria-controls={`${baseId}-panel-${index}`}
            aria-selected={index === active}
            tabIndex={index === active ? 0 : -1}
            ref={(node) => {
              tabRefs.current[index] = node;
            }}
            className="zellij-tab"
            onClick={() => setActive(index)}
            onKeyDown={(event) => onKeyDown(event, index)}
          >
            {panel.label}
          </button>
        ))}
      </div>

      {panels.map((panel, index) => (
        <div
          key={panel.label}
          role="tabpanel"
          id={`${baseId}-panel-${index}`}
          aria-labelledby={`${baseId}-tab-${index}`}
          className="zellij-tabpanel"
          hidden={index !== active}
          tabIndex={0}
        >
          {panel.content}
        </div>
      ))}
    </div>
  );
}
