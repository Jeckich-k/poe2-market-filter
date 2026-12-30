export type ModTierKey = 'perfect' | 'great' | 'good' | 'neutral' | 'bad';
export type ModAffixType = 'Prefix' | 'Suffix';

export interface ModEntry {
  id: string;
  text: string;
  twoHandText?: string;
  name: string;
  tier: number | null;
  affix: ModAffixType;
  slotNote?: string;
  tags: string[];
  modType?: string;
}

export interface ModSubCategory {
  key: string;
  label: string;
  title: string;
  mainSlots: string;
  otherSlots?: string;
  tags: string[];
  excludedTags?: string[];
  badTags?: string[];
  hasTwoHandToggle?: boolean;
  showNeutralByDefault?: boolean;
  mods: Record<ModTierKey, ModEntry[]>;
}

export interface ModCategoryGroup {
  key: string;
  label: string;
  subCategories: ModSubCategory[];
}

export const MOD_TAG_COLORS: Record<string, { bg: string; color: string }> = {
  'ph dmg': { bg: 'rgba(180, 120, 60, 0.22)', color: '#e6b88a' },
  phys: { bg: 'rgba(160, 130, 100, 0.22)', color: '#d9c3aa' },
  dmg: { bg: 'rgba(148, 163, 184, 0.2)', color: '#cbd5e1' },
  att: { bg: 'rgba(217, 119, 6, 0.22)', color: '#fbbf24' },
  speed: { bg: 'rgba(234, 179, 8, 0.2)', color: '#fde047' },
  crit: { bg: 'rgba(249, 115, 22, 0.22)', color: '#fdba74' },
  'el dmg': { bg: 'rgba(59, 130, 246, 0.22)', color: '#93c5fd' },
  fire: { bg: 'rgba(239, 68, 68, 0.24)', color: '#fca5a5' },
  cold: { bg: 'rgba(56, 189, 248, 0.24)', color: '#7dd3fc' },
  lightning: { bg: 'rgba(250, 204, 21, 0.22)', color: '#fef08a' },
  chaos: { bg: 'rgba(168, 85, 247, 0.24)', color: '#d8b4fe' },
  life: { bg: 'rgba(220, 38, 38, 0.22)', color: '#f87171' },
  mana: { bg: 'rgba(37, 99, 235, 0.24)', color: '#93c5fd' },
  def: { bg: 'rgba(148, 163, 184, 0.22)', color: '#e2e8f0' },
  es: { bg: 'rgba(56, 189, 248, 0.2)', color: '#bae6fd' },
  res: { bg: 'rgba(20, 184, 166, 0.22)', color: '#5eead4' },
  attr: { bg: 'rgba(132, 204, 22, 0.2)', color: '#bef264' },
  caster: { bg: 'rgba(99, 102, 241, 0.24)', color: '#a5b4fc' },
  gem: { bg: 'rgba(45, 212, 191, 0.22)', color: '#5eead4' },
  minion: { bg: 'rgba(192, 132, 252, 0.22)', color: '#e9d5ff' }
};

function m(
  id: string,
  text: string,
  name: string,
  tier: number | null,
  affix: ModAffixType,
  tags: string[],
  twoHandText?: string,
  modType?: string,
  slotNote?: string
): ModEntry {
  return { id, text, twoHandText, name, tier, affix, tags, modType, slotNote };
}

const MELEE_PHYS_MODS: Record<ModTierKey, ModEntry[]> = {
  perfect: [
    m('mp_flaring', 'Adds (26-39) to (44-66) Physical Damage', 'Flaring', 1, 'Prefix', ['ph dmg', 'phys', 'att'], 'Adds (34-51) to (58-86) Physical Damage', 'Local Added Physical Damage'),
    m('mp_merciless', '(170-179)% increased Physical Damage', 'Merciless', 1, 'Prefix', ['ph dmg', 'phys', 'att'], undefined, 'Local Increased Physical Damage'),
    m('mp_celeb', '(26-28)% increased Attack Speed', 'of Celebration', 1, 'Suffix', ['att', 'speed'], undefined, 'Local Increased Attack Speed'),
    m('mp_unmaking', '(57-66)% increased Critical Hit Chance', 'of Unmaking', 1, 'Suffix', ['att', 'crit'], undefined, 'Local Critical Hit Chance')
  ],
  great: [
    m('mp_tempered', 'Adds (21-31) to (36-53) Physical Damage', 'Tempered', 2, 'Prefix', ['ph dmg', 'phys', 'att'], 'Adds (27-40) to (46-69) Physical Damage', 'Local Added Physical Damage'),
    m('mp_razor', 'Adds (16-24) to (28-42) Physical Damage', 'Razor-sharp', 3, 'Prefix', ['ph dmg', 'phys', 'att'], 'Adds (21-31) to (36-54) Physical Damage', 'Local Added Physical Damage'),
    m('mp_tyran', '(155-169)% increased Physical Damage', 'Tyrannical', 2, 'Prefix', ['ph dmg', 'phys', 'att'], undefined, 'Local Increased Physical Damage'),
    m('mp_cruel', '(135-154)% increased Physical Damage', 'Cruel', 3, 'Prefix', ['ph dmg', 'phys', 'att'], undefined, 'Local Increased Physical Damage'),
    m('mp_dictator', '(75-79)% increased Physical Damage, +(175-200) to Accuracy', "Dictator's", 1, 'Prefix', ['ph dmg', 'phys', 'att'], undefined, 'Local Physical Damage & Accuracy'),
    m('mp_emperor', '(65-74)% increased Physical Damage, +(150-174) to Accuracy', "Emperor's", 2, 'Prefix', ['ph dmg', 'phys', 'att'], undefined, 'Local Physical Damage & Accuracy'),
    m('mp_earth', '(40-60)% chance to create an additional Fissure', 'of Earthshattering', 1, 'Suffix', ['att', 'phys'], undefined, 'Local Additional Fissure'),
    m('mp_war', '+4 to Level of all Melee Skills', 'of War', 1, 'Suffix', ['att', 'gem'], undefined, 'Global Melee Skill Gem Level'),
    m('mp_destr', '+(23-25)% to Critical Damage Bonus', 'of Destruction', 1, 'Suffix', ['att', 'crit'], undefined, 'Local Critical Damage Bonus'),
    m('mp_infamy', '(23-25)% increased Attack Speed', 'of Infamy', 2, 'Suffix', ['att', 'speed'], undefined, 'Local Increased Attack Speed'),
    m('mp_fame', '(20-22)% increased Attack Speed', 'of Fame', 3, 'Suffix', ['att', 'speed'], undefined, 'Local Increased Attack Speed'),
    m('mp_ruin', '(47-56)% increased Critical Hit Chance', 'of Ruin', 2, 'Suffix', ['att', 'crit'], undefined, 'Local Critical Hit Chance'),
    m('mp_roar', 'Warcries Empower an additional Attack', 'of Roaring', 1, 'Suffix', ['att'], undefined, 'Warcry Empower')
  ],
  good: [
    m('mp_cryst', 'Adds (39-58) to (65-97) Cold Damage', 'Crystalising', 1, 'Prefix', ['el dmg', 'cold', 'att'], 'Adds (51-76) to (85-127) Cold Damage'),
    m('mp_carb', 'Adds (42-63) to (70-105) Fire Damage', 'Carbonising', 1, 'Prefix', ['el dmg', 'fire', 'att'], 'Adds (55-82) to (92-138) Fire Damage'),
    m('mp_vapour', 'Adds (6-10) to (102-153) Lightning Damage', 'Vapourising', 1, 'Prefix', ['el dmg', 'lightning', 'att'], 'Adds (8-14) to (134-201) Lightning Damage'),
    m('mp_annealed', 'Adds (12-18) to (22-33) Physical Damage', 'Annealed', 4, 'Prefix', ['ph dmg', 'phys', 'att']),
    m('mp_blood', '(110-134)% increased Physical Damage', 'Bloodthirsty', 4, 'Prefix', ['ph dmg', 'phys', 'att']),
    m('mp_conq', '(55-64)% increased Physical Damage, +(125-149) to Accuracy', "Conqueror's", 3, 'Prefix', ['ph dmg', 'phys', 'att']),
    m('mp_devast', '(85-100)% increased Elemental Damage with Attacks', 'Devastating', 1, 'Prefix', ['el dmg', 'att']),
    m('mp_battle', '+3 to Level of all Melee Skills', 'of Battle', 2, 'Suffix', ['att', 'gem']),
    m('mp_vamp', 'Leeches (9-9.9)% of Physical Damage as Life', 'of the Vampire', 1, 'Suffix', ['life', 'phys', 'att']),
    m('mp_feroc', '+(20-22)% to Critical Damage Bonus', 'of Ferocity', 2, 'Suffix', ['att', 'crit']),
    m('mp_acclaim', '(17-19)% increased Attack Speed', 'of Acclaim', 4, 'Suffix', ['att', 'speed']),
    m('mp_calam', '(37-46)% increased Critical Hit Chance', 'of Calamity', 3, 'Suffix', ['att', 'crit']),
    m('mp_desp', 'Leeches (8-8.9)% of Physical Damage as Mana', 'of the Desperate', 1, 'Suffix', ['mana', 'phys', 'att'])
  ],
  neutral: [
    m('mp_heavy_n', 'Adds (9-13) to (16-24) Physical Damage', 'Heavy', 5, 'Prefix', ['ph dmg', 'phys', 'att']),
    m('mp_wicked_n', '(90-109)% increased Physical Damage', 'Wicked', 5, 'Prefix', ['ph dmg', 'phys', 'att']),
    m('mp_ease_n', '(14-16)% increased Attack Speed', 'of Ease', 5, 'Suffix', ['att', 'speed']),
    m('mp_fury_n', '+(16-19)% to Critical Damage Bonus', 'of Fury', 4, 'Suffix', ['att', 'crit'])
  ],
  bad: [
    m('mp_icy', 'Adds (2-4) to (5-7) Cold Damage', 'Icy', 8, 'Prefix', ['el dmg', 'cold', 'att']),
    m('mp_smoke', 'Adds (3-5) to (6-9) Fire Damage', 'Smoking', 8, 'Prefix', ['el dmg', 'fire', 'att']),
    m('mp_snap', 'Adds 1 to (11-16) Lightning Damage', 'Snapping', 8, 'Prefix', ['el dmg', 'lightning', 'att']),
    m('mp_glint', 'Adds (1-2) to (3-5) Physical Damage', 'Glinting', 9, 'Prefix', ['ph dmg', 'phys', 'att']),
    m('mp_serr', '(50-64)% increased Physical Damage', 'Serrated', 7, 'Prefix', ['ph dmg', 'phys', 'att']),
    m('mp_squire', '(15-24)% increased Physical Damage, +(16-30) to Accuracy', "Squire's", 8, 'Prefix', ['ph dmg', 'phys', 'att']),
    m('mp_regrowth', 'Gains (2-4) Life per Enemy Hit', 'of Regrowth', 2, 'Suffix', ['life', 'att']),
    m('mp_valour', 'Gains (6-10) Life per Enemy Killed', 'of Valour', 3, 'Suffix', ['life', 'att']),
    m('mp_ire', '+(8-11)% to Critical Damage Bonus', 'of Ire', 6, 'Suffix', ['att', 'crit']),
    m('mp_menace', '(15-21)% increased Critical Hit Chance', 'of Menace', 6, 'Suffix', ['att', 'crit']),
    m('mp_siphon', 'Gains (3-5) Mana per Enemy Killed', 'of Siphoning', 3, 'Suffix', ['mana', 'att']),
    m('mp_skilled', '(15-20)% reduced Attribute Requirements', 'of the Skilled', 2, 'Suffix', ['attr'])
  ]
};

const RANGED_PHYS_MODS: Record<ModTierKey, ModEntry[]> = {
  perfect: [
    m('rp_flaring', 'Adds (26-39) to (44-66) Physical Damage', 'Flaring', 1, 'Prefix', ['ph dmg', 'phys', 'att']),
    m('rp_merciless', '(170-179)% increased Physical Damage', 'Merciless', 1, 'Prefix', ['ph dmg', 'phys', 'att']),
    m('rp_many', 'Bow Attacks fire an additional Arrow (175-200%)', 'of Many', 1, 'Suffix', ['att'], undefined, undefined, 'bow'),
    m('rp_acclaim', '(17-19)% increased Attack Speed', 'of Acclaim', 1, 'Suffix', ['att', 'speed'], undefined, undefined, 'bow'),
    m('rp_unmaking', '(57-66)% increased Critical Hit Chance', 'of Unmaking', 1, 'Suffix', ['att', 'crit'])
  ],
  great: [
    m('rp_temp', 'Adds (21-31) to (36-53) Physical Damage', 'Tempered', 2, 'Prefix', ['ph dmg', 'phys', 'att']),
    m('rp_razor', 'Adds (16-24) to (28-42) Physical Damage', 'Razor-sharp', 3, 'Prefix', ['ph dmg', 'phys', 'att']),
    m('rp_tyran', '(155-169)% increased Physical Damage', 'Tyrannical', 2, 'Prefix', ['ph dmg', 'phys', 'att']),
    m('rp_cruel', '(135-154)% increased Physical Damage', 'Cruel', 3, 'Prefix', ['ph dmg', 'phys', 'att']),
    m('rp_dictator', '(75-79)% increased Physical Damage, +(175-200) to Accuracy', "Dictator's", 1, 'Prefix', ['ph dmg', 'phys', 'att']),
    m('rp_shards', '+(125-150)% chance for additional Projectile', 'of Shards', 2, 'Suffix', ['att']),
    m('rp_sniper', '+4 to Level of all Projectile Skills', 'of the Sniper', 1, 'Suffix', ['att', 'gem']),
    m('rp_pyro', '+5 to Level of all Trap Skills', 'of Pyrotechnics', 1, 'Suffix', ['att', 'gem']),
    m('rp_destr', '+(23-25)% to Critical Damage Bonus', 'of Destruction', 1, 'Suffix', ['att', 'crit']),
    m('rp_renown', '(14-16)% increased Attack Speed', 'of Renown', 2, 'Suffix', ['att', 'speed'], undefined, undefined, 'bow'),
    m('rp_ruin', '(47-56)% increased Critical Hit Chance', 'of Ruin', 2, 'Suffix', ['att', 'crit']),
    m('rp_unenc', '(10-20)% reduced Movement Speed Penalty while using Skills', 'of Unencumbrance', 1, 'Suffix', ['speed'])
  ],
  good: [
    m('rp_annealed', 'Adds (12-18) to (22-33) Physical Damage', 'Annealed', 4, 'Prefix', ['ph dmg', 'phys', 'att']),
    m('rp_blood', '(110-134)% increased Physical Damage', 'Bloodthirsty', 4, 'Prefix', ['ph dmg', 'phys', 'att']),
    m('rp_blasting', 'Adds (25-37) to (42-63) Fire Damage', 'Blasting', 3, 'Prefix', ['el dmg', 'fire', 'att']),
    m('rp_polar', 'Adds (22-33) to (38-57) Cold Damage', 'Polar', 3, 'Prefix', ['el dmg', 'cold', 'att']),
    m('rp_disch', 'Adds (3-5) to (62-92) Lightning Damage', 'Discharging', 3, 'Prefix', ['el dmg', 'lightning', 'att']),
    m('rp_marksman', '+3 to Level of all Projectile Skills', 'of the Marksman', 2, 'Suffix', ['att', 'gem']),
    m('rp_splint', '+(75-100)% chance for additional Projectile', 'of Splintering', 3, 'Suffix', ['att']),
    m('rp_vamp', 'Leeches (9-9.9)% of Physical Damage as Life', 'of the Vampire', 1, 'Suffix', ['life', 'att']),
    m('rp_feroc', '+(20-22)% to Critical Damage Bonus', 'of Ferocity', 2, 'Suffix', ['att', 'crit']),
    m('rp_mastery', '(11-13)% increased Attack Speed', 'of Mastery', 3, 'Suffix', ['att', 'speed'], undefined, undefined, 'bow'),
    m('rp_desp', 'Leeches (8-8.9)% of Physical Damage as Mana', 'of the Desperate', 1, 'Suffix', ['mana', 'att'])
  ],
  neutral: [
    m('rp_calm_n', '+(14-16)% to Critical Damage Bonus', 'of Fury', 4, 'Suffix', ['att', 'crit'])
  ],
  bad: [
    m('rp_glint', 'Adds (1-2) to (3-5) Physical Damage', 'Glinting', 9, 'Prefix', ['ph dmg', 'phys', 'att']),
    m('rp_wicked', '(50-64)% increased Physical Damage', 'Wicked', 7, 'Prefix', ['ph dmg', 'phys', 'att']),
    m('rp_ire', '+(8-11)% to Critical Damage Bonus', 'of Ire', 6, 'Suffix', ['att', 'crit']),
    m('rp_menace', '(15-21)% increased Critical Hit Chance', 'of Menace', 6, 'Suffix', ['att', 'crit']),
    m('rp_skilled', '(15-20)% reduced Attribute Requirements', 'of the Skilled', 2, 'Suffix', ['attr'])
  ]
};

function buildCasterMods(
  key: string,
  elTag: string,
  elLabel: string,
  t1Name: string,
  t2Name: string,
  t3Name: string,
  extraName: string,
  ailmentMod: string
): Record<ModTierKey, ModEntry[]> {
  return {
    perfect: [],
    great: [
      m(`${key}_p1`, `+5 to Level of all ${elLabel} Spell Skills`, t1Name, 1, 'Prefix', ['caster', 'gem', elTag]),
      m(`${key}_p2`, `+4 to Level of all ${elLabel} Spell Skills`, t2Name, 2, 'Prefix', ['caster', 'gem', elTag]),
      m(`${key}_ex`, `Gain (26-30)% of Damage as Extra ${elLabel} Damage`, extraName, 1, 'Prefix', ['caster', 'el dmg', elTag]),
      m(`${key}_runic`, '(95-109)% increased Spell Damage', 'Runic', 1, 'Prefix', ['caster', 'dmg']),
      m(`${key}_glyph`, '(80-94)% increased Spell Damage', 'Glyphic', 2, 'Prefix', ['caster', 'dmg']),
      m(`${key}_arch`, '(55-64)% increased Spell Damage, +(80-99) to Mana', "Archmage's", 1, 'Prefix', ['caster', 'dmg', 'mana']),
      m(`${key}_sorc`, '+4 to Level of all Spell Skills', "Sorceror's", 1, 'Prefix', ['caster', 'gem']),
      m(`${key}_torm`, '(25-30)% increased Curse Magnitude', 'of Torment', 1, 'Suffix', ['caster']),
      m(`${key}_abund`, 'Spells fire +2 additional Projectiles', 'of Abundance', 1, 'Suffix', ['caster']),
      m(`${key}_destr`, '+(35-39)% to Critical Damage Bonus for Spells', 'of Destruction', 1, 'Suffix', ['caster', 'crit']),
      m(`${key}_fin`, '(26-29)% increased Cast Speed', 'of Finesse', 1, 'Suffix', ['caster', 'speed']),
      m(`${key}_unmak`, '(55-64)% increased Critical Hit Chance for Spells', 'of Unmaking', 1, 'Suffix', ['caster', 'crit']),
      m(`${key}_ail`, ailmentMod, 'of Mastery', 1, 'Suffix', ['caster', elTag])
    ],
    good: [
      m(`${key}_p3`, `+3 to Level of all ${elLabel} Spell Skills`, t3Name, 3, 'Prefix', ['caster', 'gem', elTag]),
      m(`${key}_evok`, '+3 to Level of all Spell Skills', "Evoker's", 2, 'Prefix', ['caster', 'gem']),
      m(`${key}_prof`, '(65-79)% increased Spell Damage', "Professor's", 3, 'Prefix', ['caster', 'dmg']),
      m(`${key}_ruin`, '(45-54)% increased Critical Hit Chance for Spells', 'of Ruin', 2, 'Suffix', ['caster', 'crit']),
      m(`${key}_feroc`, '+(28-34)% to Critical Damage Bonus for Spells', 'of Ferocity', 2, 'Suffix', ['caster', 'crit']),
      m(`${key}_prest`, '(21-25)% increased Cast Speed', 'of Prestidigitation', 2, 'Suffix', ['caster', 'speed'])
    ],
    neutral: [],
    bad: [
      m(`${key}_app`, '(15-24)% increased Spell Damage', "Apprentice's", 7, 'Prefix', ['caster', 'dmg']),
      m(`${key}_ire`, '+(10-14)% to Critical Damage Bonus for Spells', 'of Ire', 6, 'Suffix', ['caster', 'crit']),
      m(`${key}_men`, '(15-22)% increased Critical Hit Chance for Spells', 'of Menace', 6, 'Suffix', ['caster', 'crit']),
      m(`${key}_tal`, '(15-20)% reduced Attribute Requirements', 'of Talent', 2, 'Suffix', ['attr'])
    ]
  };
}

const MINION_WEAPON_MODS: Record<ModTierKey, ModEntry[]> = {
  perfect: [
    m('mn_s1', '+4 to Level of all Minion Skills', "Slavedriver's", 1, 'Prefix', ['minion', 'gem']),
    m('mn_k1', '(61-65)% increased Spirit', "King's", 1, 'Prefix', ['minion']),
    m('mn_fl', 'Allies in your Presence deal (12-19) to (22-32) added Attack Physical Damage', 'Flaring', 1, 'Prefix', ['minion', 'ph dmg']),
    m('mn_emp', 'Allies in your Presence deal (105-119)% increased Damage', 'Empowering', 1, 'Prefix', ['minion', 'dmg'])
  ],
  great: [
    m('mn_over', '+3 to Level of all Minion Skills', "Overseer's", 2, 'Prefix', ['minion', 'gem']),
    m('mn_pr', '(56-60)% increased Spirit', "Prince's", 2, 'Prefix', ['minion']),
    m('mn_duke', '(51-55)% increased Spirit', "Duke's", 3, 'Prefix', ['minion']),
    m('mn_rec', 'Minions have (46-50)% increased maximum Life', 'of the Rector', 1, 'Suffix', ['minion', 'life']),
    m('mn_destr', 'Allies in your Presence have +(30-35)% Critical Damage Bonus', 'of Destruction', 1, 'Suffix', ['minion', 'crit']),
    m('mn_unmak', 'Allies in your Presence have (45-55)% increased Critical Hit Chance', 'of Unmaking', 1, 'Suffix', ['minion', 'crit']),
    m('mn_ren', 'Allies in your Presence have (18-22)% increased Attack Speed', 'of Renown', 1, 'Suffix', ['minion', 'speed']),
    m('mn_sort', 'Allies in your Presence have (18-22)% increased Cast Speed', 'of Sortilege', 1, 'Suffix', ['minion', 'speed'])
  ],
  good: [
    m('mn_desp', '+2 to Level of all Minion Skills', "Despot's", 3, 'Prefix', ['minion', 'gem']),
    m('mn_cnt', '(45-50)% increased Spirit', "Count's", 4, 'Prefix', ['minion']),
    m('mn_manip', 'Minions have (30-38)% increased maximum Life', 'of Manipulation', 2, 'Suffix', ['minion', 'life'])
  ],
  neutral: [],
  bad: [
    m('mn_baron', '(20-25)% increased Spirit', "Baron's", 7, 'Prefix', ['minion']),
    m('mn_mentor', 'Minions have (10-14)% increased maximum Life', 'of the Mentor', 6, 'Suffix', ['minion', 'life']),
    m('mn_ire', 'Allies in your Presence have +(8-12)% Critical Damage Bonus', 'of Ire', 6, 'Suffix', ['minion', 'crit'])
  ]
};

const QUIVER_MODS: Record<ModTierKey, ModEntry[]> = {
  perfect: [],
  great: [
    m('qv_flaring', 'Adds (12-19) to (22-32) Physical Damage to Attacks', 'Flaring', 1, 'Prefix', ['ph dmg', 'phys', 'att']),
    m('qv_temp', 'Adds (9-14) to (17-26) Physical Damage to Attacks', 'Tempered', 2, 'Prefix', ['ph dmg', 'phys', 'att']),
    m('qv_imp', '(41-45)% increased Damage with Bow Skills', 'Impaling', 1, 'Prefix', ['dmg', 'att']),
    m('qv_amaz', '+(451-550) to Accuracy Rating', "Amazon's", 1, 'Prefix', ['att']),
    m('qv_rang', '+(347-450) to Accuracy Rating', "Ranger's", 2, 'Prefix', ['att']),
    m('qv_nimble', '(36-40)% increased Projectile Speed', 'Nimble', 1, 'Prefix', ['speed', 'att']),
    m('qv_splint', '+(41-60)% chance for additional Projectile', 'of Splintering', 1, 'Suffix', ['att']),
    m('qv_unmak', '(35-38)% increased Critical Hit Chance for Attacks', 'of Unmaking', 1, 'Suffix', ['att', 'crit']),
    m('qv_destr', '+(35-39)% to Critical Damage Bonus for Attacks', 'of Destruction', 1, 'Suffix', ['att', 'crit']),
    m('qv_archer', '+1 to Level of all Projectile Skills', 'of the Archer', 1, 'Suffix', ['att', 'gem']),
    m('qv_ren', '(14-16)% increased Attack Speed', 'of Renown', 2, 'Suffix', ['att', 'speed'])
  ],
  good: [
    m('qv_polar', 'Adds (16-24) to (28-42) Cold Damage to Attacks', 'Polar', 1, 'Prefix', ['el dmg', 'cold', 'att']),
    m('qv_blast', 'Adds (18-27) to (31-46) Fire Damage to Attacks', 'Blasting', 1, 'Prefix', ['el dmg', 'fire', 'att']),
    m('qv_disch', 'Adds (3-5) to (46-68) Lightning Damage to Attacks', 'Discharging', 1, 'Prefix', ['el dmg', 'lightning', 'att']),
    m('qv_lac', '(34-40)% increased Damage with Bow Skills', 'Lacerating', 2, 'Prefix', ['dmg', 'att']),
    m('qv_surp', '+(25-40)% chance for additional Projectile', 'of Surplus', 2, 'Suffix', ['att']),
    m('qv_ruin', '(27-34)% increased Critical Hit Chance for Attacks', 'of Ruin', 2, 'Suffix', ['att', 'crit']),
    m('qv_feroc', '+(27-34)% to Critical Damage Bonus for Attacks', 'of Ferocity', 2, 'Suffix', ['att', 'crit'])
  ],
  neutral: [],
  bad: [
    m('qv_acute', '(10-16)% increased Damage with Bow Skills', 'Acute', 6, 'Prefix', ['dmg', 'att']),
    m('qv_men', '(10-14)% increased Critical Hit Chance', 'of Menace', 6, 'Suffix', ['att', 'crit']),
    m('qv_ire', '+(10-14)% to Critical Damage Bonus', 'of Ire', 6, 'Suffix', ['att', 'crit'])
  ]
};

function buildArmourMods(slot: string, isLife: boolean): Record<ModTierKey, ModEntry[]> {
  const isBoots = slot.toLowerCase().includes('boot');
  const isGloves = slot.toLowerCase().includes('glove');
  const isHelm = slot.toLowerCase().includes('helm');
  const isBody = slot.toLowerCase().includes('body');
  const isShield = slot.toLowerCase().includes('shield');

  const perfect: ModEntry[] = [];
  if (isBoots) {
    perfect.push(m(`${slot}_ms`, '35% increased Movement Speed', "Hellion's", 1, 'Prefix', ['speed']));
  }
  if (!isLife) {
    perfect.push(m(`${slot}_es_p`, '+(110-135) to maximum Energy Shield', isBody ? 'Resplendent' : isShield ? 'Incandescent' : isHelm ? 'Dazzling' : 'Blazing', 1, 'Prefix', ['def', 'es']));
    perfect.push(m(`${slot}_es_pct`, '(100-110)% increased Energy Shield', isBody || isShield ? 'Unfaltering' : 'Unassailable', 1, 'Prefix', ['def', 'es']));
    if (isHelm) perfect.push(m(`${slot}_mn2`, '+2 to Level of all Minion Skills', 'of the Despot', 1, 'Suffix', ['minion', 'gem']));
  }

  const great: ModEntry[] = [];
  if (isLife) {
    great.push(m(`${slot}_lf1`, isBody ? '+(170-199) to maximum Life' : '+(90-114) to maximum Life', isBody ? 'Prime' : isHelm ? 'Fecund' : "Athlete's", 1, 'Prefix', ['life']));
    great.push(m(`${slot}_lf2`, isBody ? '+(145-169) to maximum Life' : '+(75-89) to maximum Life', isBody ? 'Rapturous' : 'Virile', 2, 'Prefix', ['life']));
  }
  great.push(m(`${slot}_res_c`, '+(42-45)% to Cold Resistance', 'of the Crystal', 1, 'Suffix', ['res', 'cold']));
  great.push(m(`${slot}_res_f`, '+(42-45)% to Fire Resistance', 'of the Volcano', 1, 'Suffix', ['res', 'fire']));
  great.push(m(`${slot}_res_l`, '+(42-45)% to Lightning Resistance', 'of the Tempest', 1, 'Suffix', ['res', 'lightning']));
  great.push(m(`${slot}_res_ch`, '+(28-32)% to Chaos Resistance', 'of the Lost', 1, 'Suffix', ['res', 'chaos']));
  if (isBody) great.push(m(`${slot}_spirit`, '+(51-60) to Spirit', "Queen's", 1, 'Prefix', ['def']));
  if (isGloves) {
    great.push(m(`${slot}_melee`, '+2 to Level of all Melee Skills', 'of Dueling', 1, 'Suffix', ['att', 'gem']));
    great.push(m(`${slot}_as`, '(14-16)% increased Attack Speed', 'of Renown', 1, 'Suffix', ['att', 'speed']));
  }
  if (isHelm) {
    great.push(m(`${slot}_rar`, '(22-26)% increased Rarity of Items found', "Hoarder's", 1, 'Prefix', ['def']));
    great.push(m(`${slot}_crit`, '(30-36)% increased Critical Hit Chance', 'of Ruin', 1, 'Suffix', ['crit']));
  }
  if (isShield) {
    great.push(m(`${slot}_blk`, '(26-32)% increased Block Chance', 'Adamant', 1, 'Prefix', ['def']));
    great.push(m(`${slot}_pdr`, '+8% to Physical Damage Reduction', 'of the Conservator', 1, 'Suffix', ['def', 'phys']));
  }

  return {
    perfect,
    great,
    good: [
      m(`${slot}_def_g`, '(68-82)% increased Defences', 'Reinforced', 3, 'Prefix', ['def']),
      ...(isBoots ? [m(`${slot}_ms25`, '25% increased Movement Speed', "Gazelle's", 3, 'Prefix', ['speed'])] : []),
      m(`${slot}_res_g`, '+(30-35)% to Elemental Resistance', 'of Insulation', 3, 'Suffix', ['res']),
      m(`${slot}_attr`, '+(26-32) to Strength / Dexterity / Intelligence', 'of the Titan', 2, 'Suffix', ['attr'])
    ],
    neutral: [],
    bad: [
      ...(!isLife ? [m(`${slot}_bad_life`, '+(10-19) to maximum Life', 'Hale', 9, 'Prefix', ['life'])] : []),
      ...(isBoots ? [m(`${slot}_ms10`, '10% increased Movement Speed', "Runner's", 6, 'Prefix', ['speed'])] : []),
      m(`${slot}_thorns`, 'Reflects (12-20) Physical Damage to Attackers', 'Spined', 6, 'Prefix', ['phys', 'def']),
      m(`${slot}_lres`, '+(6-11)% to Elemental Resistance', 'of the Whelp', 8, 'Suffix', ['res']),
      m(`${slot}_req`, '(15-20)% reduced Attribute Requirements', 'of the Worthy', 5, 'Suffix', ['attr'])
    ]
  };
}

function buildJewelleryMods(kind: string): Record<ModTierKey, ModEntry[]> {
  const isCaster = kind.includes('Caster');
  const isMinion = kind.includes('Minion');
  const isAmulet = kind.includes('Amulet');
  const isRing = kind.includes('Ring');
  const isBelt = kind.includes('Belt');

  const perfect: ModEntry[] = [];
  if (isAmulet && isCaster) perfect.push(m(`${kind}_sp3`, '+3 to Level of all Spell Skills', 'of the Sorcerer', 1, 'Suffix', ['caster', 'gem']));
  if (isAmulet && isMinion) {
    perfect.push(m(`${kind}_sp`, '+(47-50) to Spirit', "Countess'", 1, 'Prefix', ['minion']));
    perfect.push(m(`${kind}_mn3`, '+3 to Level of all Minion Skills', 'of the Overseer', 1, 'Suffix', ['minion', 'gem']));
  }
  if (isRing && isCaster) {
    perfect.push(m(`${kind}_rar`, '(16-19)% increased Rarity of Items found', "Hoarder's", 1, 'Prefix', ['dmg']));
    perfect.push(m(`${kind}_sp1`, '+1 to Level of all Spell Skills', 'of Jordan', 1, 'Suffix', ['caster', 'gem']));
    perfect.push(m(`${kind}_crit`, '(30-35)% increased Spell Critical Hit Chance', 'of Unmaking', 1, 'Suffix', ['caster', 'crit']));
  }
  if (isBelt && isMinion) {
    perfect.push(m(`${kind}_mn2`, '+2 to Level of all Minion Skills', 'of the Despot', 1, 'Suffix', ['minion', 'gem']));
  }

  return {
    perfect,
    great: [
      m(`${kind}_life`, '+(75-90) to maximum Life', 'Fecund', 1, 'Prefix', ['life']),
      m(`${kind}_res_all`, '+(15-18)% to all Elemental Resistances', 'of the Span', 1, 'Suffix', ['res']),
      m(`${kind}_chaos`, '+(24-28)% to Chaos Resistance', 'of the Lost', 1, 'Suffix', ['res', 'chaos']),
      ...(isRing ? [m(`${kind}_phys_f`, 'Adds (9-14) to (16-24) Physical Damage to Attacks', 'Flaring', 1, 'Prefix', ['ph dmg', 'phys', 'att'])] : []),
      ...(isBelt ? [m(`${kind}_fl_rec`, '(35-42)% increased Flask Life Recovery', 'Saturated', 1, 'Prefix', ['life'])] : [])
    ],
    good: [
      m(`${kind}_mana`, '+(80-100) to maximum Mana', 'Zircon', 2, 'Prefix', ['mana']),
      m(`${kind}_attr`, '+(28-35) to Strength / Dexterity / Intelligence', 'of the Virtuoso', 2, 'Suffix', ['attr']),
      m(`${kind}_res_g`, '+(30-36)% to Elemental Resistance', 'of the Hearth', 3, 'Suffix', ['res'])
    ],
    neutral: [],
    bad: [
      m(`${kind}_l_life`, '+(10-18) to maximum Life', 'Hale', 8, 'Prefix', ['life']),
      m(`${kind}_l_res`, '+(6-10)% to Elemental Resistance', 'of the Whelp', 8, 'Suffix', ['res']),
      m(`${kind}_l_mana`, '+(10-15) to Mana', 'Beryl', 8, 'Prefix', ['mana'])
    ]
  };
}

function buildJewelMods(label: string, isTimeLost: boolean): Record<ModTierKey, ModEntry[]> {
  return {
    perfect: [],
    great: isTimeLost
      ? [
          m(`${label}_lg`, 'Adds Large Radius to Jewel', 'Grand', null, 'Prefix', ['def']),
          m(`${label}_md`, 'Adds Medium Radius to Jewel', 'Greater', null, 'Prefix', ['def']),
          m(`${label}_pot`, 'Small Passive Skills in Radius have (25-35)% increased Effect', 'of Potency', null, 'Suffix', ['dmg']),
          m(`${label}_not`, 'Notable Passive Skills in Radius also grant relevant Damage / Speed', 'of Mastery', null, 'Suffix', ['dmg', 'speed'])
        ]
      : [
          m(`${label}_crit_d`, '+(12-16)% to Critical Damage Bonus', 'of Destruction', null, 'Suffix', ['crit']),
          m(`${label}_dmg`, '(12-16)% increased Damage', 'Empowering', null, 'Prefix', ['dmg']),
          m(`${label}_spd`, '(4-6)% increased Attack / Cast Speed', 'of Speed', null, 'Suffix', ['speed']),
          m(`${label}_crit_c`, '(12-16)% increased Critical Hit Chance', 'of Unmaking', null, 'Suffix', ['crit'])
        ],
    good: [
      m(`${label}_es`, '(15-20)% increased maximum Energy Shield', 'Resplendent', null, 'Prefix', ['es', 'def']),
      m(`${label}_res`, '+(8-10)% to all Elemental Resistances', 'of the Span', null, 'Suffix', ['res']),
      m(`${label}_pen`, 'Damage Penetrates (6-8)% Resistance', 'Piercing', null, 'Prefix', ['dmg'])
    ],
    neutral: [
      m(`${label}_attr_n`, '+(8-12) to Attributes', 'of Supremacy', null, 'Suffix', ['attr']),
      m(`${label}_acc_n`, '(15-22)% increased Accuracy Rating', 'of Precision', null, 'Suffix', ['att']),
      m(`${label}_mana_n`, '(10-14)% increased Mana Regeneration', 'of Inspiration', null, 'Suffix', ['mana'])
    ],
    bad: [
      m(`${label}_thorns_b`, 'Reflects Physical Damage to Attackers', 'Barbed', null, 'Prefix', ['phys']),
      m(`${label}_stun_b`, '(8-12)% increased Stun Threshold', 'Steadfast', null, 'Prefix', ['def'])
    ]
  };
}

export const MOD_CATEGORY_GROUPS: ModCategoryGroup[] = [
  {
    key: 'attack_weapons',
    label: 'Attack Weapons',
    subCategories: [
      {
        key: 'melee_phys',
        label: 'Melee Physical',
        title: 'Physical Attack Weapons',
        mainSlots: 'One Hand Weapons, Weapons',
        otherSlots: 'Maces, Spears',
        tags: ['Physical Damage', 'Physical', 'Critical', 'Speed', 'Attack'],
        excludedTags: ['Caster Damage', 'Caster'],
        badTags: ['Chaos'],
        hasTwoHandToggle: true,
        mods: MELEE_PHYS_MODS
      },
      {
        key: 'ranged_phys',
        label: 'Ranged Physical',
        title: 'Ranged Physical Attack Weapons',
        mainSlots: 'Bows, Ranged',
        otherSlots: 'Two Hand Weapons, Weapons, Traps',
        tags: ['Physical Damage', 'Physical', 'Critical', 'Speed', 'Attack'],
        excludedTags: ['Caster Damage', 'Caster'],
        badTags: ['Chaos'],
        mods: RANGED_PHYS_MODS
      }
    ]
  },
  {
    key: 'caster_weapons',
    label: 'Caster Weapons',
    subCategories: [
      { key: 'cw_fire', label: 'Fire', title: 'Fire Caster Weapons', mainSlots: 'Wands, Focus', otherSlots: 'Staves', tags: ['Caster', 'Fire', 'Gem', 'Critical', 'Speed'], mods: buildCasterMods('fire', 'fire', 'Fire', 'Infernal', 'Immolating', 'Blazing', 'Flamebound', '(25-32)% increased Flammability Magnitude') },
      { key: 'cw_cold', label: 'Cold', title: 'Cold Caster Weapons', mainSlots: 'Wands, Focus', otherSlots: 'Staves', tags: ['Caster', 'Cold', 'Gem', 'Critical', 'Speed'], mods: buildCasterMods('cold', 'cold', 'Cold', "Winter's", 'Glacial', 'Frostbitten', 'Frostbound', '(25-32)% increased Freeze Buildup') },
      { key: 'cw_light', label: 'Lightning', title: 'Lightning Caster Weapons', mainSlots: 'Wands, Focus', otherSlots: 'Staves', tags: ['Caster', 'Lightning', 'Gem', 'Critical', 'Speed'], mods: buildCasterMods('light', 'lightning', 'Lightning', 'Thunderous', 'Storming', 'Electric', 'Stormbound', '(25-32)% increased Shock Chance') },
      { key: 'cw_chaos', label: 'Chaos', title: 'Chaos Caster Weapons', mainSlots: 'Wands, Focus', otherSlots: 'Staves', tags: ['Caster', 'Chaos', 'Gem', 'Critical', 'Speed'], mods: buildCasterMods('chaos', 'chaos', 'Chaos', 'Apocalyptic', 'Annihilating', 'Cataclysmic', 'Malicious', '(25-32)% increased Withered Effect') },
      { key: 'cw_phys', label: 'Physical Caster', title: 'Physical Caster Weapons', mainSlots: 'Wands, Focus', otherSlots: 'Staves', tags: ['Caster', 'Physical', 'Gem', 'Critical', 'Speed'], mods: buildCasterMods('pc', 'phys', 'Physical', 'Ravaging', 'Desolating', 'Tormenting', 'Ruthless', '(20-25)% increased Physical Spell Damage') },
      { key: 'cw_minion', label: 'Minion', title: 'Minion Caster Weapons', mainSlots: 'Sceptres', tags: ['Minion', 'Gem', 'Damage', 'Speed'], mods: MINION_WEAPON_MODS }
    ]
  },
  {
    key: 'quivers',
    label: 'Quivers',
    subCategories: [
      {
        key: 'phys_quivers',
        label: 'Physical Quivers',
        title: 'Physical Quivers',
        mainSlots: 'Quivers',
        tags: ['Attack', 'Critical', 'Damage', 'Physical Damage', 'Physical', 'Speed', 'Life'],
        excludedTags: ['Caster Damage', 'Caster', 'Regen'],
        badTags: ['Chaos', 'Resistance'],
        mods: QUIVER_MODS
      }
    ]
  },
  {
    key: 'life_armour',
    label: 'Life Armour',
    subCategories: [
      'Life Boots',
      'Life Helmets',
      'Life Gloves',
      'Life Body Armours',
      'Life Shields'
    ].map((lbl) => ({
      key: lbl.toLowerCase().replace(/\s+/g, '_'),
      label: lbl,
      title: lbl,
      mainSlots: lbl.replace(/^Life\s+/, ''),
      tags: ['Life', 'Defence', 'Resistance', 'Attribute'],
      mods: buildArmourMods(lbl, true)
    }))
  },
  {
    key: 'es_armour',
    label: 'Energy Shield Armour',
    subCategories: [
      'ES Boots',
      'ES Helmets',
      'ES Gloves',
      'ES Body Armours',
      'ES Shields'
    ].map((lbl) => ({
      key: lbl.toLowerCase().replace(/\s+/g, '_'),
      label: lbl,
      title: lbl,
      mainSlots: lbl.replace(/^ES\s+/, ''),
      tags: ['Energy Shield', 'Defence', 'Resistance', 'Intelligence'],
      badTags: ['Life'],
      mods: buildArmourMods(lbl, false)
    }))
  },
  {
    key: 'jewellery',
    label: 'Jewellery',
    subCategories: [
      'Attack Amulets',
      'Caster Amulets',
      'Minion Amulets',
      'Attack Rings',
      'Caster Rings',
      'Minion Rings',
      'Belts',
      'Caster Belts',
      'Minion Belts'
    ].map((lbl) => ({
      key: lbl.toLowerCase().replace(/\s+/g, '_'),
      label: lbl,
      title: lbl,
      mainSlots: lbl.includes('Amulet') ? 'Amulets' : lbl.includes('Ring') ? 'Rings' : 'Belts',
      tags: ['Life', 'Resistance', 'Attribute', 'Damage'],
      mods: buildJewelleryMods(lbl)
    }))
  },
  {
    key: 'jewels',
    label: 'Jewels',
    subCategories: ['Melee Jewels', 'Ranged Jewels', 'Caster Jewels', 'Minion Jewels'].map((lbl) => ({
      key: lbl.toLowerCase().replace(/\s+/g, '_'),
      label: lbl,
      title: lbl,
      mainSlots: 'Jewels',
      tags: ['Critical', 'Damage', 'Speed', 'Resistance'],
      showNeutralByDefault: true,
      mods: buildJewelMods(lbl, false)
    }))
  },
  {
    key: 'timelost_jewels',
    label: 'Time-Lost Jewels',
    subCategories: [
      'Melee Time-Lost Jewels',
      'Ranged Time-Lost Jewels',
      'Caster Time-Lost Jewels',
      'Minion Time-Lost Jewels'
    ].map((lbl) => ({
      key: lbl.toLowerCase().replace(/\s+/g, '_'),
      label: lbl,
      title: lbl,
      mainSlots: 'Time-Lost Jewels',
      tags: ['Radius', 'Small Passive', 'Notable', 'Damage'],
      showNeutralByDefault: true,
      mods: buildJewelMods(lbl, true)
    }))
  }
];
