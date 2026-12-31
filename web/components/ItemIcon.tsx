import React, { useEffect, useState } from 'react';
import { IS_STATIC_MODE } from '../services/runtime';

interface Props {
  src?: string | null;
  alt?: string;
  className?: string;
  fallbackClassName?: string;
  loading?: 'lazy' | 'eager';
}

function buildProxyUrl(url: string): string {
  return `/api/icon?url=${encodeURIComponent(url)}`;
}

function isProxiedHost(url: string): boolean {
  return !IS_STATIC_MODE && /^https:\/\/(assets\.poe\.ninja|web\.poecdn\.com)\//i.test(url);
}

/**
 * Renders an item icon reliably:
 * 1) Loads through local backend cache/proxy (/api/icon?url=...) to avoid hotlink/CDN/ISP blocks.
 * 2) Falls back to direct URL with no-referrer (useful if server hasn't restarted yet).
 * 3) If both fail, renders a subtle styled dot instead of a broken image icon.
 */
export const ItemIcon: React.FC<Props> = ({
  src,
  alt = '',
  className,
  fallbackClassName = 'tl-item-dot',
  loading = 'lazy'
}) => {
  const initialStage = !src ? 'failed' : isProxiedHost(src) ? 'proxy' : 'direct';
  const [stage, setStage] = useState<'proxy' | 'direct' | 'failed'>(initialStage);

  useEffect(() => {
    setStage(!src ? 'failed' : isProxiedHost(src) ? 'proxy' : 'direct');
  }, [src]);

  if (!src || stage === 'failed') {
    return <span className={fallbackClassName} aria-hidden="true" />;
  }

  const effectiveSrc = stage === 'proxy' ? buildProxyUrl(src) : src;

  return (
    <img
      src={effectiveSrc}
      alt={alt}
      className={className}
      loading={loading}
      referrerPolicy="no-referrer"
      onError={() => {
        if (stage === 'proxy') {
          setStage('direct');
        } else {
          setStage('failed');
        }
      }}
    />
  );
};
