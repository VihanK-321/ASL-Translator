import React, { useEffect, useState } from 'react';
import { ArrowUp, ListTree } from 'lucide-react';

/**
 * "Jump to" menu for the long pages: lists the section headings inside #main-content
 * and scrolls to the one picked, moving keyboard focus there too. Rebuilt when the mode
 * changes and whenever it is opened, since panels can open and close sections.
 */
export const JumpMenu: React.FC<{ modeKey: string }> = ({ modeKey }) => {
  const [sections, setSections] = useState<{ id: string; label: string }[]>([]);

  const scan = () => {
    const root = document.getElementById('main-content');
    if (!root) return;
    const found: { id: string; label: string }[] = [];
    const used = new Set<string>();
    root.querySelectorAll<HTMLElement>('h2, h3').forEach((h, i) => {
      // A heading can set its own short menu name with data-jump-label; otherwise use its
      // text without status badges like "(16 Rules Active)", shortened if still long.
      let label = (h.dataset.jumpLabel || h.textContent || '')
        .replace(/\s*\([^)]*\)\s*/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();
      if (label.length > 48) label = label.slice(0, 46).trimEnd() + '…';
      if (!label || h.closest('[role="dialog"]') || h.offsetParent === null) return;
      if (used.has(label)) return;
      used.add(label);
      if (!h.id) h.id = `section-${modeKey}-${i}`;
      found.push({ id: h.id, label });
    });
    setSections(found);
  };

  // Rescan when the mode changes and whenever the page content changes (inner tabs,
  // sections opening), debounced so live sensor updates don't rescan constantly.
  useEffect(() => {
    let t = window.setTimeout(scan, 400);
    const root = document.getElementById('main-content');
    const watcher = new MutationObserver(() => {
      window.clearTimeout(t);
      t = window.setTimeout(scan, 300);
    });
    if (root) watcher.observe(root, { childList: true, subtree: true });
    return () => {
      window.clearTimeout(t);
      watcher.disconnect();
    };
  }, [modeKey]);

  if (sections.length < 2) return null;

  return (
    <label className="jump-menu relative hidden sm:flex items-center" title="Jump to a section">
      <ListTree className="w-4 h-4 absolute left-3 pointer-events-none text-[#3a4150]" aria-hidden="true" />
      <span className="sr-only">Jump to section</span>
      <select
        value=""
        onFocus={scan}
        onMouseDown={scan}
        onChange={(e) => {
          const el = document.getElementById(e.target.value);
          if (!el) return;
          const reduce = document.documentElement.dataset.motion === 'reduce' ||
            window.matchMedia('(prefers-reduced-motion: reduce)').matches;
          el.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'start' });
          el.setAttribute('tabindex', '-1');
          el.focus({ preventScroll: true });
        }}
        className="h-11 pl-9 pr-8 rounded-xl bg-white border border-[#d9dde3] text-sm font-semibold max-w-44 cursor-pointer"
      >
        <option value="" disabled>
          Jump to…
        </option>
        {sections.map((s) => (
          <option key={s.id} value={s.id}>
            {s.label}
          </option>
        ))}
      </select>
    </label>
  );
};

/** Floating button that appears once you scroll down; returns to the top and focuses the page title. */
export const BackToTop: React.FC = () => {
  const [show, setShow] = useState(false);
  useEffect(() => {
    const onScroll = () => setShow(window.scrollY > 400);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);
  if (!show) return null;
  return (
    <button
      onClick={() => {
        const reduce = document.documentElement.dataset.motion === 'reduce' ||
          window.matchMedia('(prefers-reduced-motion: reduce)').matches;
        window.scrollTo({ top: 0, behavior: reduce ? 'auto' : 'smooth' });
        document.getElementById('page-title')?.focus({ preventScroll: true });
      }}
      className="back-to-top fixed z-30 right-4 bottom-24 lg:bottom-6 w-12 h-12 rounded-full bg-[#0d1321] text-white shadow-lg flex items-center justify-center cursor-pointer hover:bg-[#ff5b2e]"
      aria-label="Back to top"
      title="Back to top"
    >
      <ArrowUp className="w-5 h-5" />
    </button>
  );
};
