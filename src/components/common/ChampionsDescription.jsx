import React, { useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { Info } from 'lucide-react';
import { publicDataUrl } from '../../data/publicDataUrl';
import { toId } from '../../utils/championStats';
import { formatPascalCase } from '../../utils/format';

let descriptionRequest;
function loadDescriptions() {
  descriptionRequest ??= fetch(publicDataUrl('champions-descriptions.json'))
    .then((response) => {
      if (!response.ok) throw new Error('Descriptions unavailable');
      return response.json();
    }).catch(() => {
      descriptionRequest = undefined;
      return null;
    });
  return descriptionRequest;
}

export function ChampionsDescription({ kind, name, label, children, className = '' }) {
  const [open, setOpen] = useState(false);
  const [text, setText] = useState();
  const trigger = useRef(null);
  const popup = useRef(null);
  const timer = useRef(null);
  const pinned = useRef(false);
  const id = useId();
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
    if (!open) return;
    let ignore = false;
    loadDescriptions().then((data) => {
      if (!ignore) {
        const id = toId(name);
        const accuracy = kind === 'moves' ? data?.accuracy?.[id] : undefined;
        const description = data?.[kind]?.[id] ?? 'No Champions description available.';
        setText({ name, value: accuracy ? `${description} Accuracy: ${accuracy}%.` : description });
      }
    });
    return () => { ignore = true; };
  }, [open, name, kind]);

  const description = text?.name === name ? text.value : 'Loading description...';
  useLayoutEffect(() => {
    if (!open) return;
    const anchor = trigger.current;
    const bubble = popup.current;
    bubble.showPopover();

    const position = () => {
      const { left, right, top, bottom } = anchor.getBoundingClientRect();
      const viewport = document.documentElement;
      const above = top - bubble.offsetHeight - 6;
      const below = bottom + 6;
      const maxTop = viewport.clientHeight - bubble.offsetHeight - 8;
      const x = (left + right - bubble.offsetWidth) / 2;
      bubble.style.left = `${Math.max(8, Math.min(x, viewport.clientWidth - bubble.offsetWidth - 8))}px`;
      bubble.style.top = `${below <= maxTop ? below : above >= 8 ? above : Math.max(8, maxTop)}px`;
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
  }, [open, description]);

  if (!name) return children ?? null;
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
      <span>{description}</span>
    </span>}
  </span>;
}
