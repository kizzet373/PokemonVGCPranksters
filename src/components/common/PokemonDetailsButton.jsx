import React from 'react';

export function PokemonDetailsButton({ label, onOpen, children }) {
  return <button className="pokemon-details-trigger" type="button" aria-haspopup="dialog"
    aria-label={`Open Pokemon details for ${label}`} title={label} onClick={(event) => {
      event.preventDefault();
      event.stopPropagation();
      onOpen();
    }}>{children}</button>;
}
