import { useEffect, useState } from 'react';

/**
 * true while the CSS media query matches; updates on resize / rotation.
 * Used to render EITHER the desktop table OR the mobile cards (not both hidden with CSS: a hidden
 * `required` input would block form submission with "An invalid form control is not focusable").
 */
export function useMediaQuery(query: string): boolean {
  const [matches, setMatches] = useState(() => typeof window !== 'undefined' && window.matchMedia(query).matches);
  useEffect(() => {
    const mql = window.matchMedia(query);
    const update = () => setMatches(mql.matches);
    update();
    mql.addEventListener('change', update);
    return () => mql.removeEventListener('change', update);
  }, [query]);
  return matches;
}

/** Tailwind `md` breakpoint (768 px). */
export const useIsDesktop = () => useMediaQuery('(min-width: 768px)');

