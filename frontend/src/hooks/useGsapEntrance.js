import { useEffect, useRef } from 'react';
import gsap from 'gsap';

export function useGsapEntrance(deps = []) {
  const containerRef = useRef(null);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const mm = gsap.matchMedia();
    mm.add('(prefers-reduced-motion: no-preference)', () => {
      const targets = el.querySelectorAll('[data-gsap-item]');
      if (targets.length > 0) {
        gsap.fromTo(
          targets,
          { opacity: 0, y: 12 },
          {
            opacity: 1,
            y: 0,
            duration: 0.32,
            stagger: 0.045,
            ease: 'power2.out',
            clearProps: 'transform,opacity',
          }
        );
      } else {
        gsap.fromTo(
          el,
          { opacity: 0, y: 10 },
          {
            opacity: 1,
            y: 0,
            duration: 0.28,
            ease: 'power2.out',
            clearProps: 'transform,opacity',
          }
        );
      }
    });

    return () => {
      mm.revert();
    };
  }, deps);

  return containerRef;
}
