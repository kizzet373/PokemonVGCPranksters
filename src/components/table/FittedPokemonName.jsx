import React, { useLayoutEffect, useRef } from 'react';

export function FittedPokemonName({ name }) {
  const text = useRef(null);

  useLayoutEffect(() => {
    const element = text.current;
    const container = element.parentElement;
    function fit() {
      element.style.fontSize = '';
      const available = container.getBoundingClientRect().width;
      if (!available) return;
      const preferred = parseFloat(getComputedStyle(element).fontSize);
      const range = document.createRange();
      range.selectNodeContents(element);
      const width = range.getBoundingClientRect().width;
      if (width > available) element.style.fontSize = `${Math.floor(preferred * (available - 1) / width * 10) / 10}px`;
    }
    fit();
    const observer = new ResizeObserver(fit);
    observer.observe(container);
    document.fonts?.addEventListener('loadingdone', fit);
    return () => {
      observer.disconnect();
      document.fonts?.removeEventListener('loadingdone', fit);
    };
  }, [name]);

  return <strong className="pokemon-table-name" ref={text} title={name}>{name}</strong>;
}
