import React, { useEffect, useLayoutEffect, useRef } from 'react';
import { X } from 'lucide-react';

export function ModalShell({ ariaLabel, children, className = '', eyebrow, onClose, scrollBody = false, stats, title, portrait, toolbar, bodyId, bodyLabelledBy, nativeDialog = false }) {
  const dialogRef = useRef(null);
  const closeRef = useRef(null);

  useLayoutEffect(() => {
    if (!nativeDialog) return;
    const dialog = dialogRef.current;
    const trigger = document.activeElement;
    dialog.showModal();
    closeRef.current?.focus({ preventScroll: true });
    return () => {
      dialog.close();
      if (trigger instanceof HTMLElement && trigger.isConnected) trigger.focus({ preventScroll: true });
    };
  }, [nativeDialog]);

  useEffect(() => {
    if (nativeDialog) return;
    const handleKeyDown = (event) => {
      if (event.key === 'Escape') {
        onClose();
      }
    };

    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [nativeDialog, onClose]);

  const content = (
    <>
      {stats ? (
        <div className="player-modal__stats">
          {stats.map((stat) => (
            <span key={stat.label}>
              <strong>{stat.value}</strong>
              <small>{stat.label}</small>
            </span>
          ))}
        </div>
      ) : null}
      {children}
    </>
  );

  const body = <>
    <header className="player-modal__header">
      {portrait ? <div className="player-modal__identity">
        {portrait}<div>{eyebrow && <small>{eyebrow}</small>}<h2>{title}</h2></div>
      </div> : <div>{eyebrow && <small>{eyebrow}</small>}<h2>{title}</h2></div>}
      <button ref={closeRef} aria-label={`Close ${title}`} className="icon-button" onClick={onClose} type="button">
        <X size={19} aria-hidden="true" />
      </button>
    </header>
    {toolbar}
    {scrollBody ? (
      <div className="player-modal__scroll-body" tabIndex={0} id={bodyId} aria-labelledby={bodyLabelledBy} role={bodyLabelledBy ? 'tabpanel' : undefined}>{content}</div>
    ) : content}
  </>;

  const classes = `player-modal ${className}`.trim();
  if (nativeDialog) {
    return <dialog ref={dialogRef} className={`${classes} player-modal--native`} aria-label={ariaLabel}
      onCancel={(event) => { event.preventDefault(); onClose(); }}
      onClick={(event) => {
        if (event.target !== event.currentTarget) return;
        const { left, top, right, bottom } = event.currentTarget.getBoundingClientRect();
        if (event.clientX < left || event.clientX > right || event.clientY < top || event.clientY > bottom) onClose();
      }}>
      {body}
    </dialog>;
  }

  return <div className="modal-backdrop" onClick={onClose} role="presentation">
    <section aria-label={ariaLabel} aria-modal="true" className={classes} onClick={(event) => event.stopPropagation()} role="dialog">
      {body}
    </section>
  </div>;
}
