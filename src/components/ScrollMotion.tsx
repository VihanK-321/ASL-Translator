import { useEffect } from 'react';
import { motionReduced } from '../utils/a11y.ts';

/**
 * Page-wide scroll motion, mounted once in the app shell.
 *
 * - Reveal: panels that start below the fold fade and slide up as they scroll into view.
 *   Inside a panel, direct children of grids reveal one after another for a stepped feel.
 *   Panels already on screen are left alone (the mode-switch entrance handles those).
 * - Parallax: anything marked data-parallax="0.15" drifts slower than the page as you
 *   scroll, through a --parallax CSS variable set each frame.
 *
 * New panels (switching modes, opening sections) are picked up by a MutationObserver.
 * Everything is skipped when the device asks for reduced motion.
 */
const PANEL_SELECTOR = 'main > *, main > * > *, [data-reveal]';
const STAGGER_SELECTOR = '.grid > *';

export function ScrollMotion() {
  useEffect(() => {
    if (typeof window === 'undefined') return;
    if (motionReduced()) return;
    if (!('IntersectionObserver' in window)) return;

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (!entry.isIntersecting) continue;
          entry.target.classList.add('is-revealed');
          observer.unobserve(entry.target);
        }
      },
      { rootMargin: '0px 0px -8% 0px', threshold: 0.08 }
    );

    const seen = new WeakSet<Element>();
    const arm = (el: Element, delayMs = 0) => {
      if (seen.has(el)) return;
      seen.add(el);
      const rect = el.getBoundingClientRect();
      // Only animate things the user will scroll to, not what is already visible.
      if (rect.height === 0 || rect.top < window.innerHeight * 0.92) return;
      el.classList.add('reveal');
      if (delayMs) (el as HTMLElement).style.setProperty('--reveal-delay', `${delayMs}ms`);
      observer.observe(el);
    };

    const scan = () => {
      document.querySelectorAll(PANEL_SELECTOR).forEach((panel) => {
        // Large panels reveal their grid children step by step instead of all at once.
        const items = panel.querySelectorAll(`:scope ${STAGGER_SELECTOR}`);
        if (items.length >= 2 && items.length <= 24 && panel.getBoundingClientRect().height > 320) {
          seen.add(panel);
          items.forEach((item, i) => arm(item, Math.min(i, 8) * 70));
        } else {
          arm(panel);
        }
      });
    };

    // Let the mode entrance and layout settle before measuring.
    let scanTimer = window.setTimeout(scan, 120);
    const mutations = new MutationObserver(() => {
      window.clearTimeout(scanTimer);
      scanTimer = window.setTimeout(scan, 120);
    });
    const main = document.querySelector('#root') ?? document.body;
    mutations.observe(main, { childList: true, subtree: true });

    // Parallax
    let frame = 0;
    const onScroll = () => {
      if (frame) return;
      frame = requestAnimationFrame(() => {
        frame = 0;
        const y = window.scrollY;
        document.querySelectorAll<HTMLElement>('[data-parallax]').forEach((el) => {
          const speed = parseFloat(el.dataset.parallax || '0.15');
          el.style.setProperty('--parallax', `${Math.round(y * speed)}px`);
        });
      });
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    onScroll();

    return () => {
      window.clearTimeout(scanTimer);
      mutations.disconnect();
      observer.disconnect();
      window.removeEventListener('scroll', onScroll);
      if (frame) cancelAnimationFrame(frame);
    };
  }, []);

  return null;
}
