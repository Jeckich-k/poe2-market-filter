import React, { useEffect, useRef, useState } from 'react';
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
 * Renders an item icon reliably with viewport-based lazy loading:
 * 1) Defers image requests via IntersectionObserver until scrolled near the viewport.
 * 2) Loads through local backend cache/proxy (/api/icon?url=...) to avoid hotlink/CDN/ISP blocks.
 * 3) Falls back to direct URL with no-referrer (useful if server hasn't restarted yet).
 * 4) If both fail, renders a subtle styled dot instead of a broken image icon.
 */
export const ItemIcon: React.FC<Props> = ({
  src,
  alt = '',
  className,
  fallbackClassName = 'tl-item-dot',
  loading = 'lazy'
}) => {
  const canObserve = typeof window !== 'undefined' && typeof IntersectionObserver !== 'undefined';
  const [visible, setVisible] = useState(loading === 'eager' || !canObserve);
  const holderRef = useRef<HTMLSpanElement | null>(null);
  const initialStage = !src ? 'failed' : isProxiedHost(src) ? 'proxy' : 'direct';
  const [stage, setStage] = useState<'proxy' | 'direct' | 'failed'>(initialStage);

  useEffect(() => {
    setStage(!src ? 'failed' : isProxiedHost(src) ? 'proxy' : 'direct');
  }, [src]);

  useEffect(() => {
    if (visible || loading === 'eager' || !src || !canObserve) return;
    const node = holderRef.current;
    if (!node) return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setVisible(true);
          observer.disconnect();
        }
      },
      { rootMargin: '250px' }
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, [visible, loading, src, canObserve]);

  if (!src || stage === 'failed') {
    return <span className={fallbackClassName} aria-hidden="true" />;
  }

  if (!visible) {
    return (
      <span
        ref={holderRef}
        className={className}
        aria-hidden="true"
        style={{ display: 'inline-block', flexShrink: 0 }}
      />
    );
  }

  const effectiveSrc = stage === 'proxy' ? buildProxyUrl(src) : src;

  return (
    <img
      src={effectiveSrc}
      alt={alt}
      className={className}
      loading={loading}
      decoding="async"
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
