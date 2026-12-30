const RU_TO_EN_TERMS: Array<[string, string[]]> = [
  ['хедхантер', ['headhunter', 'heavy belt']],
  ['хэдхантер', ['headhunter', 'heavy belt']],
  ['хх', ['headhunter', 'heavy belt']],
  ['меджблад', ['mageblood', 'utility belt']],
  ['магеблад', ['mageblood', 'utility belt']],
  ['магблад', ['mageblood', 'utility belt']],
  ['мейджблад', ['mageblood', 'utility belt']],
  ['мб', ['mageblood', 'utility belt']],
  ['астраментис', ['astramentis', 'stellar amulet']],
  ['каландр', ['kalandra']],
  ['зеркало', ['mirror']],
  ['дивайн', ['divine']],
  ['божествен', ['divine']],
  ['возвышен', ['exalted']],
  ['экзальт', ['exalted']],
  ['экз', ['exalted']],
  ['хаос', ['chaos']],
  ['ваал', ['vaal']],
  ['алхим', ['alchemy']],
  ['регал', ['regal']],
  ['царств', ['regal']],
  ['шанс', ['chance']],
  ['удач', ['chance', 'heavy belt', 'utility belt']],
  ['аннул', ['annulment']],
  ['отмен', ['annulment']],
  ['фрактур', ['fracturing']],
  ['раскол', ['fracturing']],
  ['призм', ['prism']],
  ['точильн', ['whetstone']],
  ['бронник', ['scrap']],
  ['стекольщ', ['bauble']],
  ['ювелир', ['jeweller']],
  ['златокузн', ['jeweller']],
  ['сфера', ['orb']],
  ['осколок', ['shard']],
  ['знак', ['omen']],
  ['предзнамен', ['omen']],
  ['омен', ['omen']],
  ['свиток', ['scroll']],
  ['мудрост', ['wisdom']],
  ['пояс', ['belt']],
  ['тяжел', ['heavy']],
  ['тяжёл', ['heavy']],
  ['утилитар', ['utility']],
  ['полезн', ['utility']],
  ['кожан', ['leather']],
  ['кольц', ['ring']],
  ['амулет', ['amulet']],
  ['сапог', ['boots', 'shoes', 'greaves', 'sabatons']],
  ['ботин', ['boots', 'shoes']],
  ['перчат', ['gloves', 'mitts', 'gauntlets', 'bracers', 'wraps', 'cuffs']],
  ['рукав', ['gloves', 'gauntlets']],
  ['шлем', ['helm', 'greathelm', 'mask', 'hood', 'crown', 'tiara', 'cap', 'circlet']],
  ['капюшон', ['hood']],
  ['маск', ['mask']],
  ['корон', ['crown']],
  ['брон', ['armour', 'cuirass', 'mail', 'plate', 'vest', 'coat', 'jacket', 'robe', 'garb']],
  ['доспех', ['armour', 'cuirass', 'plate']],
  ['роба', ['robe', 'raiment']],
  ['куртк', ['jacket', 'coat']],
  ['щит', ['shield', 'buckler', 'targe']],
  ['фокус', ['focus']],
  ['колчан', ['quiver']],
  ['лук', ['bow']],
  ['арбалет', ['crossbow']],
  ['жезл', ['wand']],
  ['ванд', ['wand']],
  ['скипетр', ['sceptre']],
  ['посох', ['staff', 'quarterstaff']],
  ['булав', ['mace', 'club']],
  ['молот', ['maul', 'hammer']],
  ['копь', ['spear']],
  ['меч', ['sword', 'blade']],
  ['кинжал', ['dagger', 'knife']],
  ['талисман', ['talisman']],
  ['флакон', ['flask']],
  ['фласк', ['flask']],
  ['чарм', ['charm']],
  ['оберег', ['charm']],
  ['рун', ['rune']],
  ['ядро', ['soul core']],
  ['ядра', ['soul core']],
  ['душ', ['soul']],
  ['эссенц', ['essence']],
  ['камень', ['gem']],
  ['камн', ['gem']],
  ['гем', ['gem']],
  ['дух', ['spirit']],
  ['поддерж', ['support']],
  ['умен', ['skill']],
  ['скилл', ['skill']],
  ['ключ', ['key']],
  ['реликт', ['relic']],
  ['реликв', ['relic']],
  ['идол', ['idol']],
  ['самоцвет', ['jewel', 'sapphire', 'ruby', 'emerald', 'diamond']],
  ['бриллиант', ['diamond']],
  ['алмаз', ['diamond']],
  ['сапфир', ['sapphire']],
  ['рубин', ['ruby']],
  ['изумруд', ['emerald']],
  ['таблич', ['tablet']],
  ['путевод', ['waystone']],
  ['карт', ['waystone', 'tablet']],
  ['разлом', ['breach']],
  ['брич', ['breach']],
  ['делириум', ['delirium']],
  ['ритуал', ['ritual']],
  ['экспедиц', ['expedition']],
  ['бездн', ['abyss']],
  ['абисс', ['abyss']],
  ['симулякр', ['simulacrum']],
  ['фрагмент', ['fragment']],
  ['вентор', ['ventor']],
  ['дориани', ['doryani']],
  ['вдов', ['widowhail']],
  ['столп', ['pillar']],
  ['мьельнир', ['mjölner', 'mjolner']]
];

const CYR_TO_LAT: Record<string, string> = {
  а: 'a', б: 'b', в: 'v', г: 'g', д: 'd', е: 'e', ё: 'e', ж: 'zh', з: 'z',
  и: 'i', й: 'y', к: 'k', л: 'l', м: 'm', н: 'n', о: 'o', п: 'p', р: 'r',
  с: 's', т: 't', у: 'u', ф: 'f', х: 'h', ц: 'ts', ч: 'ch', ш: 'sh', щ: 'shch',
  ъ: '', ы: 'y', ь: '', э: 'e', ю: 'yu', я: 'ya'
};

export function transliterateCyrillicToLatin(input: string): string {
  let out = '';
  for (const ch of input.toLowerCase()) {
    out += CYR_TO_LAT[ch] ?? ch;
  }
  return out;
}

function expandTokenToSearchCandidates(token: string): string[] {
  const candidates = new Set<string>([token]);
  const translit = transliterateCyrillicToLatin(token);
  if (translit && translit !== token) {
    candidates.add(translit);
  }
  for (const [ruPrefix, enTerms] of RU_TO_EN_TERMS) {
    if (token.startsWith(ruPrefix) || (token.length >= 2 && ruPrefix.startsWith(token))) {
      for (const en of enTerms) candidates.add(en);
    } else if (token.length >= 2 && enTerms.some((en) => en.startsWith(token))) {
      candidates.add(ruPrefix);
    }
  }
  return Array.from(candidates);
}

/**
 * Matches market items by English or Russian query (supporting multi-word queries,
 * PoE 2 RU<->EN terms like "хедхантер", "меджблад", "пояс", "дивайн", and transliteration).
 */
export function matchesMarketSearch(
  item: { name: string; ruName?: string; baseType: string; ruBaseType?: string; category?: string },
  rawQuery: string
): boolean {
  const q = rawQuery.trim().toLowerCase();
  if (!q) return true;

  const haystack = `${item.ruName ?? ''} ${item.ruBaseType ?? ''} ${item.name} ${item.baseType} ${item.category ?? ''}`.toLowerCase();
  if (haystack.includes(q)) return true;

  const tokens = q.split(/\s+/).filter(Boolean);
  return tokens.every((token) => {
    const candidates = expandTokenToSearchCandidates(token);
    return candidates.some((cand) => haystack.includes(cand));
  });
}
