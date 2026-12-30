import type { BaseListCategory, CustomBaseLists } from '../config/types.js';

/**
 * Curated endgame-viable PoE 2 (1.0.1+) base types for Jewellery, Weapons, and Armour/Offhands.
 * Every BaseType matches official Trade2 catalog entries verbatim.
 */

export const GOOD_RING_BASES: readonly string[] = [
  'Breach Ring',
  'Refined Breach Ring',
  'Amethyst Ring',
  'Prismatic Ring',
  'Emerald Ring',
  'Sapphire Ring',
  'Ruby Ring',
  'Topaz Ring',
  'Gold Ring',
  'Pearl Ring',
  'Unset Ring',
  'Two-Stone Ring',
  'Abyssal Signet',
  'Biostatic Ring',
  'Vitalic Ring',
  'Mnemonic Ring',
  'Kinetic Ring',
  'Oneiric Ring',
  'Grasping Ring',
  'Dusk Ring',
  'Gloam Ring',
  'Penumbra Ring',
  'Tenebrous Ring'
];

export const GOOD_AMULET_BELT_BASES: readonly string[] = [
  // Amulets
  'Stellar Amulet',
  'Gold Amulet',
  'Solar Amulet',
  'Amber Amulet',
  'Jade Amulet',
  'Lapis Amulet',
  'Bloodstone Amulet',
  'Enriched Bloodstone Amulet',
  'Enriched Crimson Amulet',
  'Azure Amulet',
  'Lunar Amulet',
  'Pearlescent Amulet',
  'Dusk Amulet',
  'Gloam Amulet',
  'Penumbra Amulet',
  'Tenebrous Amulet',
  // Belts
  'Heavy Belt',
  'Utility Belt',
  'Fine Belt',
  'Ornate Belt',
  'Mail Belt',
  'Double Belt',
  'Plate Belt',
  'Stalking Belt',
  'Invoking Belt',
  'Sinew Belt',
  'Forking Belt',
  'Loaded Belt'
];

export const GOOD_JEWELLERY_BASES: readonly string[] = [
  ...GOOD_RING_BASES,
  ...GOOD_AMULET_BELT_BASES
];

export const GOOD_WEAPON_BASES: readonly string[] = [
  // Wands & Sceptres
  'Siphoning Wand',
  'Attuned Wand',
  'Volatile Wand',
  'Galvanic Wand',
  'Acrid Wand',
  'Frigid Wand',
  'Searing Wand',
  'Twisted Wand',
  'Dueling Wand',
  'Rattling Sceptre',
  'Omen Sceptre',
  'Stoic Sceptre',
  'Shrine Sceptre',
  'Chronal Sceptre',
  // Bows & Crossbows
  'Warbow',
  'Greatbow',
  'Gemini Bow',
  'Dualstring Bow',
  'Twin Bow',
  'Warmonger Bow',
  'Obliterator Bow',
  'Militant Bow',
  'Zealot Bow',
  'Fanatic Bow',
  'Artillery Bow',
  'Guardian Bow',
  'Gemini Crossbow',
  'Twin Crossbow',
  'Dyad Crossbow',
  'Bombard Crossbow',
  'Cannonade Crossbow',
  'Siege Crossbow',
  'Desolate Crossbow',
  'Blackfire Crossbow',
  'Infernal Crossbow',
  'Trarthan Cannon',
  // Quarterstaves & Staves
  'Razor Quarterstaff',
  'Bladed Quarterstaff',
  'Slicing Quarterstaff',
  'Bolting Quarterstaff',
  'Arcing Quarterstaff',
  'Crackling Quarterstaff',
  'Sinister Quarterstaff',
  'Barbarous Quarterstaff',
  'Aeonic Quarterstaff',
  'Aegis Quarterstaff',
  'Skullcrusher Quarterstaff',
  'Warding Quarterstaff',
  'Chiming Staff',
  'Reflecting Staff',
  'Permafrost Staff',
  'Reaping Staff',
  'Rending Staff',
  'Gelid Staff',
  'Voltaic Staff',
  'Pyrophyte Staff',
  // Spears, Daggers, Swords, Maces, Talismans
  'Grand Spear',
  'Crossblade Spear',
  'Guardian Spear',
  'Broad Spear',
  'Massive Spear',
  'Soaring Spear',
  'Flying Spear',
  'Stalking Spear',
  'Hunting Spear',
  'Helix Spear',
  'Seaglass Spear',
  'Midnight Dirk',
  'Bloodletting Dagger',
  'Ritual Dagger',
  'Plate Piercer',
  'Winged Dagger',
  'Obsidian Dagger',
  'Cinquedea',
  'Storm Dagger',
  'Vampiric Sword',
  'Sanctuary Sword',
  'Mortuary Sword',
  'Commander Sword',
  'Imperial Sword',
  'Slaughter Blade',
  'Regalia Longsword',
  'Holy Longsword',
  'Dread Longsword',
  'Tyrant Blade',
  'Twilight Longsword',
  'Khanda',
  'Marauding Mace',
  'Fortified Hammer',
  'Morning Star',
  'Ruination Maul',
  'Disintegrating Maul',
  'Crumbling Maul',
  'Aberrant Sledge',
  'Pointed Maul',
  'Sacred Maul',
  'Heavy Greathammer',
  'Massive Greathammer',
  'Giant Maul',
  'Anvil Maul',
  'Kalguuran Forgehammer',
  'Execratus Hammer',
  'Battle Pick',
  'Strife Pick',
  'Bandit Mace',
  'Brigand Mace',
  'Crown Mace',
  'Construct Hammer',
  'Structured Hammer',
  'Barbed Spear',
  'Jagged Spear',
  'Spiked Spear',
  'Covetous Blade',
  'Cursed Blade',
  'Arming Longsword',
  'Bleak Crossbow',
  'Construct Crossbow',
  'Wildwood Talisman',
  'Voltfang Talisman',
  'Thunder Talisman',
  'Cruel Talisman',
  'Vicious Talisman',
  'Maji Talisman',
  'Fury Talisman',
  'Alpha Talisman',
  'Ashbark Talisman'
];

export const GOOD_ARMOUR_BASES: readonly string[] = [
  // Body Armours
  'Sleek Jacket',
  'Corsair Coat',
  'Exquisite Vest',
  'Adorned Coat',
  'Swiftstalker Coat',
  'Wyrmscale Coat',
  'Assassin Garb',
  'Ascetic Garb',
  "Falconer's Jacket",
  'Scoundrel Jacket',
  'Clandestine Jacket',
  'Austere Garb',
  "Hawker's Jacket",
  'Elementalist Robe',
  'Ceremonial Robe',
  'Heavy Plate',
  'Stone Cuirass',
  'Knight Armour',
  'Death Mail',
  'Ancient Mail',
  'Gilded Vestments',
  'Tideseer Mantle',
  'Vile Robe',
  'Enlightened Robe',
  "Cursespeaker's Robe",
  'Luxurious Robe',
  'Flowing Raiment',
  'Sacramental Robe',
  'Conqueror Plate',
  'Abyssal Cuirass',
  'Glorious Plate',
  'Juggernaut Plate',
  'Utzaal Cuirass',
  'Vaal Cuirass',
  'Heroic Armour',
  'Overclad Armour',
  'Explorer Armour',
  'Trailblazer Armour',
  'Lamellar Mail',
  'Grand Regalia',
  'Sacrificial Regalia',
  'Ancestral Mail',
  'Thane Mail',
  'Zenith Vestments',
  'Templar Vestments',
  'Heartcarver Mantle',
  'Death Mantle',
  'Seastorm Mantle',
  // Boots
  'Dragonscale Boots',
  'Drakeskin Boots',
  'Embroidered Boots',
  'Quickslip Shoes',
  'Steelpoint Shoes',
  'Daggerfoot Shoes',
  'Velour Shoes',
  'Bladed Shoes',
  'Featherweight Boots',
  'Dunerunner Sandals',
  'Sandsworn Sandals',
  'Sekhema Sandals',
  'Elaborate Sandals',
  'Lionheart Greaves',
  'Vaal Greaves',
  'Monument Greaves',
  'Totemic Greaves',
  'Bastion Sabatons',
  'Fortress Sabatons',
  'Blacksteel Sabatons',
  'Bold Sabatons',
  'Grand Cuisses',
  'Warlock Leggings',
  'Cryptic Leggings',
  'Ancient Leggings',
  // Gloves
  'Adorned Wraps',
  'Vaal Wraps',
  'Furtive Wraps',
  'Utility Wraps',
  'Opulent Gloves',
  'Intricate Gloves',
  'Sirenscale Gloves',
  'Embroidered Gloves',
  'Adorned Gloves',
  'Ancient Mitts',
  'Ornate Mitts',
  'Moulded Mitts',
  'Vaal Mitts',
  'Titan Mitts',
  'Destroyer Mitts',
  'Commander Gauntlets',
  'Zealot Gauntlets',
  'Cultist Gauntlets',
  'Blacksteel Gauntlets',
  'Burnished Gauntlets',
  'Ornate Gauntlets',
  'Grand Manchettes',
  'Kalguuran Cuffs',
  'Adherent Cuffs',
  'Righteous Cuffs',
  'Signet Cuffs',
  // Helmets
  'Corsair Cap',
  'Freebooter Cap',
  'Leatherbound Hood',
  'Velvet Cap',
  'Viper Cap',
  'Faridun Mask',
  'Soaring Mask',
  'Death Mask',
  'Shaded Mask',
  'Skycrown Tiara',
  'Sorcerous Tiara',
  'Kamasan Tiara',
  'Jade Tiara',
  'Ancestral Tiara',
  'Noble Circlet',
  'Commander Greathelm',
  'Imperial Greathelm',
  'Fierce Greathelm',
  'Sentinel Greathelm',
  'Cassis Helm',
  'Champion Helm',
  'Gladiatorial Helm',
  'Grand Visage',
  'Ancient Visor',
  'Divine Crown',
  'Spiritbone Crown',
  'Cryptic Crown',
  'Lavish Crown',
  'Archon Crown',
  'Tenebrous Crown',
  'Gallant Helm',
  'Decorated Helm',
  'Paragon Greathelm',
  'Warrior Greathelm',
  'Heavy Crown',
  'Inquisitor Crown',
  'Grinning Mask',
  'Jungle Tiara',
  'Vermeil Circlet',
  // Foci, Shields & Quivers
  'Crystal Focus',
  'Arrayed Focus',
  'Leyline Focus',
  'Voodoo Focus',
  'Cultist Focus',
  'Hallowed Focus',
  'Sacred Focus',
  'Runed Focus',
  'Aegis Buckler',
  'Array Buckler',
  'Bladeguard Buckler',
  'Ancient Buckler',
  'Laminate Buckler',
  'Desert Buckler',
  'Bulwark Tower Shield',
  'Fortress Tower Shield',
  'Heraldric Tower Shield',
  'Noble Tower Shield',
  'Vaal Tower Shield',
  'Crucible Tower Shield',
  'Stratified Targe',
  'Carved Targe',
  'Mosaic Targe',
  'Soaring Targe',
  'Baroque Targe',
  'Venerable Defender',
  'Blacksteel Crest Shield',
  'Seer Crest Shield',
  'Stoic Crest Shield',
  'Vaal Crest Shield',
  'Glacial Fortress',
  'Visceral Quiver',
  'Primed Quiver',
  'Penetrating Quiver',
  'Serrated Quiver',
  'Volant Quiver',
  'Toxic Quiver'
];

export const GOOD_ENDGAME_GEAR_BASES: readonly string[] = [
  ...GOOD_JEWELLERY_BASES,
  ...GOOD_WEAPON_BASES,
  ...GOOD_ARMOUR_BASES
];

export const DEFAULT_BASE_LISTS: Record<BaseListCategory, readonly string[]> = {
  rings: GOOD_RING_BASES,
  amuletsBelts: GOOD_AMULET_BELT_BASES,
  weapons: GOOD_WEAPON_BASES,
  armour: GOOD_ARMOUR_BASES
};

function applyBaseOverride(defaults: readonly string[], override?: { added?: string[]; removed?: string[] }): string[] {
  const removedSet = new Set((override?.removed ?? []).map((b) => b.trim().toLowerCase()).filter(Boolean));
  const seen = new Set<string>();
  const out: string[] = [];

  for (const b of defaults) {
    const clean = b.trim();
    const key = clean.toLowerCase();
    if (!clean || removedSet.has(key) || seen.has(key)) continue;
    seen.add(key);
    out.push(clean);
  }

  for (const b of override?.added ?? []) {
    const clean = b.trim();
    const key = clean.toLowerCase();
    if (!clean || removedSet.has(key) || seen.has(key)) continue;
    seen.add(key);
    out.push(clean);
  }

  return out;
}

export interface ResolvedBaseLists {
  rings: string[];
  amuletsBelts: string[];
  jewellery: string[];
  weapons: string[];
  armour: string[];
  weaponsAndArmour: string[];
  allEndgameGear: string[];
}

export function resolveEffectiveBaseLists(overrides?: CustomBaseLists): ResolvedBaseLists {
  const rings = applyBaseOverride(GOOD_RING_BASES, overrides?.rings);
  const amuletsBelts = applyBaseOverride(GOOD_AMULET_BELT_BASES, overrides?.amuletsBelts);
  const weapons = applyBaseOverride(GOOD_WEAPON_BASES, overrides?.weapons);
  const armour = applyBaseOverride(GOOD_ARMOUR_BASES, overrides?.armour);

  const amulets = amuletsBelts.filter((b) => /amulet/i.test(b));
  const beltsAndOther = amuletsBelts.filter((b) => !/amulet/i.test(b));
  const jewellery = Array.from(new Set([...amulets, ...rings, ...beltsAndOther]));
  const weaponsAndArmour = Array.from(new Set([...weapons, ...armour]));
  const allEndgameGear = Array.from(new Set([...jewellery, ...weaponsAndArmour]));

  return { rings, amuletsBelts, jewellery, weapons, armour, weaponsAndArmour, allEndgameGear };
}
