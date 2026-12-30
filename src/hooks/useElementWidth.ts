import { useEffect, useState } from 'react';
import type { RefObject } from 'react';

/** Tracks an element's content width with ResizeObserver for responsive SVG charts. */
export function useElementWidth<T extends HTMLElement>(ref: RefObject<T | null>, fallback = 760): number {
  const [width, setWidth] = useState(fallback);

  useEffect(() => {
    const element = ref.current;
    if (!element) return;

    const update = () => {
      const next = Math.round(element.getBoundingClientRect().width);
      if (next > 0) setWidth(next);
    };

    update();
    if (typeof ResizeObserver === 'undefined') {
      window.addEventListener('resize', update);
      return () => window.removeEventListener('resize', update);
    }
    const observer = new ResizeObserver(update);
    observer.observe(element);
    return () => observer.disconnect();
  }, [ref]);

  return width;
}