import React from 'react';
import { X } from 'lucide-react';
import { FittedText } from './FittedText';
import { NativeDialog } from './NativeDialog';

export function ModalShell({ ariaLabel, children, className = '', eyebrow, onClose, scrollBody = false, stats, title, fitTitle = false, portrait, toolbar, bodyId, bodyLabelledBy }) {
  const heading = <div className="player-modal__heading">
    {eyebrow && <small>{eyebrow}</small>}
    {fitTitle ? <FittedText as="h2" className="player-modal__fitted-title" text={title} /> : <h2>{title}</h2>}
  </div>;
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

  return <NativeDialog aria-label={ariaLabel} className={`player-modal ${className}`.trim()} onClose={onClose}>
    <header className="player-modal__header">
      {portrait ? <div className="player-modal__identity">
        {portrait}{heading}
      </div> : heading}
      <button data-dialog-close="" aria-label={`Close ${title}`} className="icon-button" onClick={onClose} type="button">
        <X size={19} aria-hidden="true" />
      </button>
    </header>
    {toolbar}
    {scrollBody ? (
      <div className="player-modal__scroll-body" tabIndex={0} id={bodyId} aria-labelledby={bodyLabelledBy} role={bodyLabelledBy ? 'tabpanel' : undefined}>{content}</div>
    ) : content}
  </NativeDialog>;
}
