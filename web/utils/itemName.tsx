import React from 'react';
import type { ItemLanguage } from '../types';

export function formatDualName(
  enName: string,
  ruName: string | undefined,
  lang: ItemLanguage
): string {
  const en = enName.trim();
  const ru = ruName?.trim();
  if (!ru || ru.toLowerCase() === en.toLowerCase()) {
    return en;
  }
  return lang === 'ru' ? `${ru} (${en})` : `${en} (${ru})`;
}

interface DualNameProps {
  en: string;
  ru?: string;
  lang: ItemLanguage;
}

export const DualName: React.FC<DualNameProps> = ({ en, ru, lang }) => {
  const cleanEn = en.trim();
  const cleanRu = ru?.trim();
  if (!cleanRu || cleanRu.toLowerCase() === cleanEn.toLowerCase()) {
    return <>{cleanEn}</>;
  }
  const primary = lang === 'ru' ? cleanRu : cleanEn;
  const secondary = lang === 'ru' ? cleanEn : cleanRu;
  return (
    <>
      {primary}{' '}
      <span style={{ color: 'var(--text-muted)', fontWeight: 400, fontSize: '0.88em' }}>
        ({secondary})
      </span>
    </>
  );
};
