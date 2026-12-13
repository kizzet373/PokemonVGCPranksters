import React from 'react';
import { getNameAsset } from '../../utils/assets';
import { formatPascalCase } from '../../utils/format';

export function NameWithSprite({ children, className = '', fallback = '', id, kind, name, sprite }) {
  const asset = sprite ?? getNameAsset({ kind, id, name });
  const label = formatPascalCase(name ?? id, fallback);
  const classes = ['name-with-sprite', className].filter(Boolean).join(' ');

  return (
    <span className={classes}>
      {asset ? <img key={asset} alt="" className="name-with-sprite__image" loading="lazy" src={asset} onError={sprite ? (event) => { event.currentTarget.hidden = true; } : undefined} /> : null}
      <span className="name-with-sprite__label">{children ?? label}</span>
    </span>
  );
}
