import React, { useEffect, useState } from 'react';
import { resolveAssetUrl } from '../services/api';

const SIZE_CLASSES = {
  xs: 'w-7 h-7 text-[10px] rounded-md',
  sm: 'w-9 h-9 text-xs rounded-lg',
  md: 'w-11 h-11 text-sm rounded-lg',
  lg: 'w-16 h-16 text-lg rounded-xl',
  xl: 'w-32 h-32 text-2xl rounded-xl',
};

export default function SquareAvatar({
  src = '',
  name = '',
  size = 'sm',
  className = '',
  fallbackClassName = 'bg-gradient-to-br from-renvora-blue to-renvora-cyan text-white',
}) {
  const [imgError, setImgError] = useState(false);
  const resolvedSrc = resolveAssetUrl(src);

  useEffect(() => {
    setImgError(false);
  }, [resolvedSrc]);

  const sizeCls = SIZE_CLASSES[size] || SIZE_CLASSES.sm;
  const initials =
    String(name || '')
      .trim()
      .split(/\s+/)
      .slice(0, 2)
      .map((part) => part[0])
      .join('')
      .toUpperCase() || 'U';

  if (resolvedSrc && !imgError) {
    return (
      <img
        src={resolvedSrc}
        alt={name || 'Profile'}
        onError={() => setImgError(true)}
        className={`${sizeCls} aspect-square object-cover shrink-0 border border-black/10 ${className}`}
      />
    );
  }

  return (
    <div
      className={`${sizeCls} aspect-square shrink-0 flex items-center justify-center font-bold select-none ${fallbackClassName} ${className}`}
    >
      {initials}
    </div>
  );
}
