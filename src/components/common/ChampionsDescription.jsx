import React, { useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { Info } from 'lucide-react';
import { loadChampionsDescriptions } from '../../data/championsDescriptions';
import { toId } from '../../utils/championStats';
import { formatPascalCase } from '../../utils/format';

export function ChampionsDescription({ kind, name, label, children, className = '', content }) {
  const [open, setOpen] = useState(false);
  const [details, setDetails] = useState();
  const trigger = useRef(null);
  const popup = useRef(null);
  const timer = useRef(null);
  const pinned = useRef(false);
  const id = useId();
  const entryId = toId(name);
  const hasEntry = Boolean(entryId) && !(kind === 'items' && entryId === 'noitem');
  const displayName = label ?? formatPascalCase(name);

  function show() {
    clearTimeout(timer.current);
    setOpen(true);
  }

  function close() {
    clearTimeout(timer.current);
    pinned.current = false;
    setOpen(false);
  }

  function scheduleClose(event) {
    if (event.pointerType === 'touch' || pinned.current || trigger.current?.matches(':focus-visible')) return;
    timer.current = setTimeout(close, 125);
  }

  useEffect(() => () => clearTimeout(timer.current), []);

  useEffect(() => {
    if (!open || !hasEntry || content) return;
    let ignore = false;
    loadChampionsDescriptions().then((data) => {
      if (!ignore) {
        setDetails({
          entryId,
          kind,
          description: data?.[kind]?.[entryId],
          moveStats: kind === 'moves' ? data?.moveStats?.[entryId] : undefined,
        });
      }
    });
    return () => { ignore = true; };
  }, [open, entryId, kind, hasEntry, content]);

  const currentDetails = details?.entryId === entryId && details.kind === kind ? details : undefined;
  const description = currentDetails ? currentDetails.description ?? 'No Champions description available.' : 'Loading description...';
  const [power, accuracy] = currentDetails?.moveStats ?? [];
  useLayoutEffect(() => {
    if (!open || !hasEntry) return;
    const anchor = trigger.current;
    const bubble = popup.current;
    bubble.showPopover();

    const position = () => {
      const { left, right, top, bottom } = anchor.getBoundingClientRect();
      const viewport = document.documentElement;
      const gap = 6;
      const margin = 8;
      const above = top - gap - margin;
      const below = viewport.clientHeight - bottom - gap - margin;

      bubble.style.maxHeight = '';
      const height = bubble.offsetHeight;
      const placeAbove = above >= height || (below < height && above > below);
      const availableHeight = placeAbove ? above : below;
      if (availableHeight < height) bubble.style.maxHeight = `${Math.max(0, availableHeight)}px`;

      const x = (left + right - bubble.offsetWidth) / 2;
      bubble.style.left = `${Math.max(margin, Math.min(x, viewport.clientWidth - bubble.offsetWidth - margin))}px`;
      bubble.style.top = `${placeAbove ? top - gap - bubble.offsetHeight : bottom + gap}px`;
    };
    position();
    const outside = (event) => {
      if (!anchor.contains(event.target) && !bubble.contains(event.target)) close();
    };
    const escape = (event) => {
      if (event.key !== 'Escape') return;
      event.stopImmediatePropagation();
      event.preventDefault();
      close();
    };
    const scroll = (event) => {
      if (bubble.contains(event.target)) return;
      const bounds = anchor.getBoundingClientRect();
      const hit = document.elementFromPoint((bounds.left + bounds.right) / 2, (bounds.top + bounds.bottom) / 2);
      if (!anchor.contains(hit) && !bubble.contains(hit)) close();
      else position();
    };
    document.addEventListener('pointerdown', outside, true);
    document.addEventListener('keydown', escape, true);
    window.addEventListener('scroll', scroll, true);
    window.addEventListener('resize', position);
    return () => {
      bubble.hidePopover();
      document.removeEventListener('pointerdown', outside, true);
      document.removeEventListener('keydown', escape, true);
      window.removeEventListener('scroll', scroll, true);
      window.removeEventListener('resize', position);
    };
  }, [open, hasEntry, currentDetails, content]);

  if (!hasEntry) return children ?? null;
  return <span className={`champions-description ${className}`.trim()}>
    <button ref={trigger} type="button" className="champions-description__trigger"
      aria-label={children ? undefined : `${displayName} description`} aria-describedby={open ? id : undefined}
      onFocus={(event) => { if (event.currentTarget.matches(':focus-visible')) show(); }}
      onBlur={() => { if (!pinned.current) close(); }}
      onPointerEnter={(event) => { if (event.pointerType === 'mouse') show(); }}
      onPointerLeave={scheduleClose}
      onClick={(event) => {
        event.stopPropagation();
        if (pinned.current) close();
        else { pinned.current = true; show(); }
      }}>
      {children ?? <Info size={16} aria-hidden="true" />}
    </button>
    {open && <span ref={popup} popover="manual" id={id} role="tooltip" className="champions-description__popup"
      onPointerEnter={() => clearTimeout(timer.current)} onPointerLeave={scheduleClose}>
      <strong>{displayName}</strong>
      {kind === 'moves' && currentDetails && (
        <span className="champions-description__stats">
          <span>Base Power <b>{power || '\u2013'}</b></span>
          <span>Accuracy <b>{accuracy === true ? 'No check' : accuracy == null ? '\u2013' : `${accuracy}%`}</b></span>
        </span>
      )}
      {content ?? <span>{description}</span>}
    </span>}
  </span>;
}
