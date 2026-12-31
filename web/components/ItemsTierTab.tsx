import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Check, ChevronDown, ChevronRight, Eye, FlaskConical, HelpCircle, List, Pencil, Save, Search, ShieldCheck, X } from 'lucide-react';
import { resolveEffectiveBaseLists } from '../../src/filter/goodGearBases';
import { runtime } from '../services/runtime';
import type {
  ChanceBasesHighlightConfig,
  CraftingHighlightConfig,
  CustomBaseLists,
  CustomItemStyle,
  ExceptionalHighlightConfig,
  FilterGroupKey,
  GearTierConfig,
  GearTierId,
  PublicAppConfig,
  QuestItemsHighlightConfig,
  RgbaColor,
  SelectedBaseHighlightConfig,
  StylePreset
} from '../types';
import { NormalBaseIcon } from './NormalBaseIcon';
import { StyleEditorModal, type StyleEditorModalResult } from './StyleEditorModal';
import { TierHeaderPreview, type TierPreviewStyle } from './TierHeaderPreview';
import { rgbaCss, upsertStylePreset } from './StyleEditor';
import { TopBasesModal } from './TopBasesModal';

interface Props {
  config: PublicAppConfig;
  busy: boolean;
  onSaveConfig: (patch: Record<string, unknown>) => Promise<void>;
  onSavePresets: (presets: StylePreset[]) => Promise<void>;
  onGenerateFilter: () => Promise<void>;
}

type ItemColKey = 'S' | 'A' | 'B' | 'C' | 'D' | 'E';
type TypeFilter = 'all' | 'fav_equipment' | 'other_equipment' | 'waystones' | 'other_items';
type SlotFilter = 'all' | 'gear' | 'jewellery' | 'jewels' | 'flasks' | 'charms';
type CategoryFilter = 'all' | 'regular' | 'rare_unid' | 'magic_unid' | 'crafting' | 'identified' | 'leveling' | 'salvaging';
type TieringMode = 'subtle' | 'tiered';

interface ItemRuleEntry {
  id: string;
  label: string;
  section: string;
  defaultCol: ItemColKey;
  rarityColor: 'normal' | 'magic' | 'rare';
  type: Exclude<TypeFilter, 'all'>;
  slot?: Exclude<SlotFilter, 'all'>;
  category: Exclude<CategoryFilter, 'all'>;
  groupKey?: FilterGroupKey;
  gearTierId?: GearTierId;
}

const COL_ORDER: ItemColKey[] = ['S', 'A', 'B', 'C', 'D', 'E'];

const COL_META: Record<
  ItemColKey,
  {
    label: string;
    headerBg: string;
    borderHex: string;
    dotHex: string;
    isEye?: boolean;
    defaultStyle: {
      fontSize: number;
      textColor: RgbaColor;
      borderColor: RgbaColor;
      backgroundColor: RgbaColor;
      playEffect?: string;
      minimapIcon?: { size: 0 | 1 | 2; color: string; shape: string };
      alertSound?: { id: number; volume: number };
    };
  }
> = {
  S: {
    label: 'S-Tier - Purple',
    headerBg: 'linear-gradient(180deg, rgba(108, 43, 152, 0.78), rgba(56, 20, 82, 0.82))',
    borderHex: '#9333ea',
    dotHex: '#c084fc',
    defaultStyle: {
      fontSize: 45,
      textColor: [255, 255, 255, 255],
      borderColor: [185, 85, 255, 255],
      backgroundColor: [64, 18, 96, 250],
      playEffect: 'Purple',
      minimapIcon: { size: 0, color: 'Purple', shape: 'Star' },
      alertSound: { id: 6, volume: 300 }
    }
  },
  A: {
    label: 'A-Tier - Red',
    headerBg: 'linear-gradient(180deg, rgba(138, 34, 34, 0.8), rgba(74, 16, 16, 0.84))',
    borderHex: '#dc2626',
    dotHex: '#f87171',
    defaultStyle: {
      fontSize: 42,
      textColor: [255, 255, 255, 255],
      borderColor: [240, 70, 70, 255],
      backgroundColor: [108, 22, 22, 248],
      playEffect: 'Red',
      minimapIcon: { size: 0, color: 'Red', shape: 'Diamond' },
      alertSound: { id: 1, volume: 280 }
    }
  },
  B: {
    label: 'B-Tier - Orange',
    headerBg: 'linear-gradient(180deg, rgba(148, 76, 14, 0.82), rgba(80, 38, 6, 0.85))',
    borderHex: '#ea580c',
    dotHex: '#fb923c',
    defaultStyle: {
      fontSize: 40,
      textColor: [255, 245, 220, 255],
      borderColor: [245, 140, 40, 250],
      backgroundColor: [95, 46, 10, 246],
      playEffect: 'Orange',
      minimapIcon: { size: 1, color: 'Orange', shape: 'Circle' },
      alertSound: { id: 2, volume: 250 }
    }
  },
  C: {
    label: 'C-Tier - Yellow',
    headerBg: 'linear-gradient(180deg, rgba(118, 108, 18, 0.82), rgba(64, 58, 8, 0.85))',
    borderHex: '#ca8a04',
    dotHex: '#facc15',
    defaultStyle: {
      fontSize: 38,
      textColor: [255, 245, 165, 255],
      borderColor: [215, 190, 40, 235],
      backgroundColor: [56, 48, 10, 238],
      playEffect: 'Yellow Temp',
      minimapIcon: { size: 2, color: 'Yellow', shape: 'Diamond' },
      alertSound: { id: 2, volume: 190 }
    }
  },
  D: {
    label: 'D-Tier - White',
    headerBg: 'linear-gradient(180deg, rgba(112, 118, 128, 0.78), rgba(56, 60, 68, 0.82))',
    borderHex: '#94a3b8',
    dotHex: '#e2e8f0',
    defaultStyle: {
      fontSize: 35,
      textColor: [235, 238, 245, 255],
      borderColor: [185, 190, 200, 210],
      backgroundColor: [28, 30, 36, 225],
      playEffect: '',
      minimapIcon: undefined,
      alertSound: undefined
    }
  },
  E: {
    label: 'E-Tier - Visible',
    headerBg: 'linear-gradient(180deg, rgba(58, 62, 72, 0.85), rgba(32, 34, 40, 0.88))',
    borderHex: '#4b5563',
    dotHex: '#cbd5e1',
    isEye: true,
    defaultStyle: {
      fontSize: 30,
      textColor: [200, 205, 215, 230],
      borderColor: [95, 100, 115, 160],
      backgroundColor: [14, 16, 20, 210],
      playEffect: '',
      minimapIcon: undefined,
      alertSound: undefined
    }
  }
};

const DEFAULT_RULES: ItemRuleEntry[] = [
  // S-TIER
  { id: 's_fg_exc', label: 'Excellent Exceptional', section: 'Favourite Gear', defaultCol: 'S', rarityColor: 'normal', type: 'fav_equipment', slot: 'gear', category: 'crafting', groupKey: 'crafting_bases' },
  { id: 's_og_id', label: 'Excellent Identified', section: 'Other Gear', defaultCol: 'S', rarityColor: 'rare', type: 'other_equipment', slot: 'gear', category: 'identified' },
  { id: 's_oj_id', label: 'Excellent Identified', section: 'Other Jewellery', defaultCol: 'S', rarityColor: 'rare', type: 'other_equipment', slot: 'jewellery', category: 'identified' },

  // A-TIER
  { id: 'a_fg_mt5', label: 'Magic, T5', section: 'Favourite Gear', defaultCol: 'A', rarityColor: 'magic', type: 'fav_equipment', slot: 'gear', category: 'magic_unid', gearTierId: 'T5' },
  { id: 'a_fg_mt4', label: 'Magic, T4', section: 'Favourite Gear', defaultCol: 'A', rarityColor: 'magic', type: 'fav_equipment', slot: 'gear', category: 'magic_unid', gearTierId: 'T4' },
  { id: 'a_fj_rt5', label: 'Rare, T5', section: 'Favourite Jewellery', defaultCol: 'A', rarityColor: 'rare', type: 'fav_equipment', slot: 'jewellery', category: 'rare_unid', gearTierId: 'T5' },
  { id: 'a_fj_rt4', label: 'Rare, T4', section: 'Favourite Jewellery', defaultCol: 'A', rarityColor: 'rare', type: 'fav_equipment', slot: 'jewellery', category: 'rare_unid', gearTierId: 'T4' },
  { id: 'a_fj_mt5', label: 'Magic, T5', section: 'Favourite Jewellery', defaultCol: 'A', rarityColor: 'magic', type: 'fav_equipment', slot: 'jewellery', category: 'magic_unid', gearTierId: 'T5' },
  { id: 'a_fj_mt4', label: 'Magic, T4', section: 'Favourite Jewellery', defaultCol: 'A', rarityColor: 'magic', type: 'fav_equipment', slot: 'jewellery', category: 'magic_unid', gearTierId: 'T4' },
  { id: 'a_og_es', label: 'Excellent Exceptional Socketed', section: 'Other Gear', defaultCol: 'A', rarityColor: 'normal', type: 'other_equipment', slot: 'gear', category: 'salvaging', groupKey: 'multi_socket' },
  { id: 'a_og_eq', label: 'Excellent Exceptional Quality', section: 'Other Gear', defaultCol: 'A', rarityColor: 'normal', type: 'other_equipment', slot: 'gear', category: 'salvaging', groupKey: 'high_quality' },
  { id: 'a_og_spec', label: 'Special Gear', section: 'Other Gear', defaultCol: 'A', rarityColor: 'normal', type: 'other_equipment', slot: 'gear', category: 'crafting' },
  { id: 'a_og_cid', label: 'Excellent Custom Identified', section: 'Other Gear', defaultCol: 'A', rarityColor: 'rare', type: 'other_equipment', slot: 'gear', category: 'identified' },
  { id: 'a_oj_cb', label: 'Excellent Crafting Bases', section: 'Other Jewellery', defaultCol: 'A', rarityColor: 'normal', type: 'other_equipment', slot: 'jewellery', category: 'crafting', groupKey: 'crafting_bases' },
  { id: 'a_oj_spec', label: 'Excellent Special', section: 'Other Jewellery', defaultCol: 'A', rarityColor: 'normal', type: 'other_equipment', slot: 'jewellery', category: 'crafting' },
  { id: 'a_oj_anoint', label: 'Anointed Amulets', section: 'Other Jewellery', defaultCol: 'A', rarityColor: 'normal', type: 'other_equipment', slot: 'jewellery', category: 'crafting' },
  { id: 'a_ojw_id', label: 'Excellent Identified', section: 'Other Jewels', defaultCol: 'A', rarityColor: 'rare', type: 'other_equipment', slot: 'jewels', category: 'identified', groupKey: 'jewels' },

  // B-TIER
  { id: 'b_fg_rt5', label: 'Rare, T5', section: 'Favourite Gear', defaultCol: 'B', rarityColor: 'rare', type: 'fav_equipment', slot: 'gear', category: 'rare_unid', gearTierId: 'T5' },
  { id: 'b_og_mt5', label: 'Magic, T5', section: 'Other Gear', defaultCol: 'B', rarityColor: 'magic', type: 'other_equipment', slot: 'gear', category: 'magic_unid', gearTierId: 'T5' },
  { id: 'b_og_gid', label: 'Good Identified', section: 'Other Gear', defaultCol: 'B', rarityColor: 'rare', type: 'other_equipment', slot: 'gear', category: 'identified' },
  { id: 'b_og_gcid', label: 'Good Custom Identified', section: 'Other Gear', defaultCol: 'B', rarityColor: 'rare', type: 'other_equipment', slot: 'gear', category: 'identified' },
  { id: 'b_oj_rt5', label: 'Rare, T5', section: 'Other Jewellery', defaultCol: 'B', rarityColor: 'rare', type: 'other_equipment', slot: 'jewellery', category: 'rare_unid' },
  { id: 'b_oj_mt5', label: 'Magic, T5', section: 'Other Jewellery', defaultCol: 'B', rarityColor: 'magic', type: 'other_equipment', slot: 'jewellery', category: 'magic_unid' },
  { id: 'b_oj_gspec', label: 'Good Special', section: 'Other Jewellery', defaultCol: 'B', rarityColor: 'normal', type: 'other_equipment', slot: 'jewellery', category: 'crafting' },
  { id: 'b_oj_gid', label: 'Good Identified', section: 'Other Jewellery', defaultCol: 'B', rarityColor: 'rare', type: 'other_equipment', slot: 'jewellery', category: 'identified' },
  { id: 'b_map_rw', label: 'Rare Waystones', section: 'Maps', defaultCol: 'B', rarityColor: 'rare', type: 'waystones', category: 'regular', groupKey: 'waystones' },

  // C-TIER
  { id: 'c_fg_rt4', label: 'Rare, T4', section: 'Favourite Gear', defaultCol: 'C', rarityColor: 'rare', type: 'fav_equipment', slot: 'gear', category: 'rare_unid', gearTierId: 'T4' },
  { id: 'c_fg_rt3', label: 'Rare, T3', section: 'Favourite Gear', defaultCol: 'C', rarityColor: 'rare', type: 'fav_equipment', slot: 'gear', category: 'rare_unid', gearTierId: 'T3' },
  { id: 'c_fg_rt2', label: 'Rare, T2', section: 'Favourite Gear', defaultCol: 'C', rarityColor: 'rare', type: 'fav_equipment', slot: 'gear', category: 'rare_unid', gearTierId: 'T2' },
  { id: 'c_fg_mt3', label: 'Magic, T3', section: 'Favourite Gear', defaultCol: 'C', rarityColor: 'magic', type: 'fav_equipment', slot: 'gear', category: 'magic_unid', gearTierId: 'T3' },
  { id: 'c_fg_mt2', label: 'Magic, T2', section: 'Favourite Gear', defaultCol: 'C', rarityColor: 'magic', type: 'fav_equipment', slot: 'gear', category: 'magic_unid', gearTierId: 'T2' },
  { id: 'c_fj_rt3', label: 'Rare, T3', section: 'Favourite Jewellery', defaultCol: 'C', rarityColor: 'rare', type: 'fav_equipment', slot: 'jewellery', category: 'rare_unid' },
  { id: 'c_fj_rt2', label: 'Rare, T2', section: 'Favourite Jewellery', defaultCol: 'C', rarityColor: 'rare', type: 'fav_equipment', slot: 'jewellery', category: 'rare_unid' },
  { id: 'c_fj_mt3', label: 'Magic, T3', section: 'Favourite Jewellery', defaultCol: 'C', rarityColor: 'magic', type: 'fav_equipment', slot: 'jewellery', category: 'magic_unid' },
  { id: 'c_fj_mt2', label: 'Magic, T2', section: 'Favourite Jewellery', defaultCol: 'C', rarityColor: 'magic', type: 'fav_equipment', slot: 'jewellery', category: 'magic_unid' },
  { id: 'c_fjw_rare', label: 'Rare', section: 'Favourite Jewels', defaultCol: 'C', rarityColor: 'rare', type: 'fav_equipment', slot: 'jewels', category: 'regular', groupKey: 'jewels' },
  { id: 'c_og_rt5', label: 'Rare, T5', section: 'Other Gear', defaultCol: 'C', rarityColor: 'rare', type: 'other_equipment', slot: 'gear', category: 'rare_unid' },
  { id: 'c_ojw_gid', label: 'Good Identified', section: 'Other Jewels', defaultCol: 'C', rarityColor: 'rare', type: 'other_equipment', slot: 'jewels', category: 'identified' },
  { id: 'c_of_mt5', label: 'Magic, T5', section: 'Other Flasks', defaultCol: 'C', rarityColor: 'magic', type: 'other_equipment', slot: 'flasks', category: 'magic_unid' },
  { id: 'c_map_ow', label: 'Other Waystones', section: 'Maps', defaultCol: 'C', rarityColor: 'normal', type: 'waystones', category: 'regular', groupKey: 'waystones' },
  { id: 'c_oi_hgold', label: 'Huge Gold Stacks', section: 'Other Items', defaultCol: 'C', rarityColor: 'rare', type: 'other_items', category: 'regular', groupKey: 'gold' },
  { id: 'c_oi_hver', label: 'Huge Verisium Stacks', section: 'Other Items', defaultCol: 'C', rarityColor: 'normal', type: 'other_items', category: 'regular' },

  // D-TIER
  { id: 'd_fg_ge', label: 'Good Exceptional', section: 'Favourite Gear', defaultCol: 'D', rarityColor: 'normal', type: 'fav_equipment', slot: 'gear', category: 'crafting' },
  { id: 'd_fg_eil', label: 'Excellent iLevel', section: 'Favourite Gear', defaultCol: 'D', rarityColor: 'normal', type: 'fav_equipment', slot: 'gear', category: 'crafting' },
  { id: 'd_fj_eil', label: 'Excellent iLevel', section: 'Favourite Jewellery', defaultCol: 'D', rarityColor: 'normal', type: 'fav_equipment', slot: 'jewellery', category: 'crafting' },
  { id: 'd_og_ges', label: 'Good Exceptional Socketed', section: 'Other Gear', defaultCol: 'D', rarityColor: 'normal', type: 'other_equipment', slot: 'gear', category: 'salvaging' },
  { id: 'd_og_geq', label: 'Good Exceptional Quality', section: 'Other Gear', defaultCol: 'D', rarityColor: 'normal', type: 'other_equipment', slot: 'gear', category: 'salvaging' },
  { id: 'd_og_lr', label: 'Leveling Rares', section: 'Other Gear', defaultCol: 'D', rarityColor: 'rare', type: 'other_equipment', slot: 'gear', category: 'leveling' },
  { id: 'd_og_lm', label: 'Leveling Magics', section: 'Other Gear', defaultCol: 'D', rarityColor: 'magic', type: 'other_equipment', slot: 'gear', category: 'leveling' },
  { id: 'd_oj_gcb', label: 'Good Crafting Bases', section: 'Other Jewellery', defaultCol: 'D', rarityColor: 'normal', type: 'other_equipment', slot: 'jewellery', category: 'crafting' },
  { id: 'd_oi_trial', label: 'Trial Items', section: 'Other Items', defaultCol: 'D', rarityColor: 'normal', type: 'other_items', category: 'regular', groupKey: 'relics' },
  { id: 'd_oi_lgold', label: 'Large Gold Stacks', section: 'Other Items', defaultCol: 'D', rarityColor: 'rare', type: 'other_items', category: 'regular', groupKey: 'gold' },
  { id: 'd_oi_lver', label: 'Large Verisium Stacks', section: 'Other Items', defaultCol: 'D', rarityColor: 'normal', type: 'other_items', category: 'regular' },

  // E-TIER
  { id: 'e_fg_rn', label: 'Regular, Normal', section: 'Favourite Gear', defaultCol: 'E', rarityColor: 'normal', type: 'fav_equipment', slot: 'gear', category: 'regular' },
  { id: 'e_fg_rm', label: 'Regular, Magic', section: 'Favourite Gear', defaultCol: 'E', rarityColor: 'magic', type: 'fav_equipment', slot: 'gear', category: 'regular' },
  { id: 'e_fg_rr', label: 'Regular, Rare', section: 'Favourite Gear', defaultCol: 'E', rarityColor: 'rare', type: 'fav_equipment', slot: 'gear', category: 'regular', groupKey: 'rares' },
  { id: 'e_fg_gil', label: 'Good iLevel', section: 'Favourite Gear', defaultCol: 'E', rarityColor: 'normal', type: 'fav_equipment', slot: 'gear', category: 'crafting' },
  { id: 'e_fg_lrt5', label: 'Low Tier, Rare, T5', section: 'Favourite Gear', defaultCol: 'E', rarityColor: 'rare', type: 'fav_equipment', slot: 'gear', category: 'rare_unid' },
  { id: 'e_fg_lrt4', label: 'Low Tier, Rare, T4', section: 'Favourite Gear', defaultCol: 'E', rarityColor: 'rare', type: 'fav_equipment', slot: 'gear', category: 'rare_unid' },
  { id: 'e_fg_lrt3', label: 'Low Tier, Rare, T3', section: 'Favourite Gear', defaultCol: 'E', rarityColor: 'rare', type: 'fav_equipment', slot: 'gear', category: 'rare_unid' },
  { id: 'e_fg_lmt5', label: 'Low Tier, Magic, T5', section: 'Favourite Gear', defaultCol: 'E', rarityColor: 'magic', type: 'fav_equipment', slot: 'gear', category: 'magic_unid' },
  { id: 'e_fg_lmt4', label: 'Low Tier, Magic, T4', section: 'Favourite Gear', defaultCol: 'E', rarityColor: 'magic', type: 'fav_equipment', slot: 'gear', category: 'magic_unid' },
  { id: 'e_fg_lmt3', label: 'Low Tier, Magic, T3', section: 'Favourite Gear', defaultCol: 'E', rarityColor: 'magic', type: 'fav_equipment', slot: 'gear', category: 'magic_unid' },
  { id: 'e_fj_rn', label: 'Regular, Normal', section: 'Favourite Jewellery', defaultCol: 'E', rarityColor: 'normal', type: 'fav_equipment', slot: 'jewellery', category: 'regular' },
  { id: 'e_fj_rm', label: 'Regular, Magic', section: 'Favourite Jewellery', defaultCol: 'E', rarityColor: 'magic', type: 'fav_equipment', slot: 'jewellery', category: 'regular' },
  { id: 'e_fj_rr', label: 'Regular, Rare', section: 'Favourite Jewellery', defaultCol: 'E', rarityColor: 'rare', type: 'fav_equipment', slot: 'jewellery', category: 'regular' },
  { id: 'e_fj_gil', label: 'Good iLevel', section: 'Favourite Jewellery', defaultCol: 'E', rarityColor: 'normal', type: 'fav_equipment', slot: 'jewellery', category: 'crafting' },
  { id: 'e_fjw_mag', label: 'Magic', section: 'Favourite Jewels', defaultCol: 'E', rarityColor: 'magic', type: 'fav_equipment', slot: 'jewels', category: 'regular' },
  { id: 'e_ff_q', label: 'Quality', section: 'Favourite Flasks', defaultCol: 'E', rarityColor: 'normal', type: 'fav_equipment', slot: 'flasks', category: 'salvaging' },
  { id: 'e_ff_hil', label: 'High iLevel', section: 'Favourite Flasks', defaultCol: 'E', rarityColor: 'normal', type: 'fav_equipment', slot: 'flasks', category: 'crafting' },
  { id: 'e_ff_rn', label: 'Regular, Normal', section: 'Favourite Flasks', defaultCol: 'E', rarityColor: 'normal', type: 'fav_equipment', slot: 'flasks', category: 'regular' },
  { id: 'e_ff_rm', label: 'Regular, Magic', section: 'Favourite Flasks', defaultCol: 'E', rarityColor: 'magic', type: 'fav_equipment', slot: 'flasks', category: 'regular' },
  { id: 'e_oe_id', label: 'All Identified Items', section: 'Other Equipment', defaultCol: 'E', rarityColor: 'rare', type: 'other_equipment', category: 'identified' },
  { id: 'e_og_rt4', label: 'Rare, T4', section: 'Other Gear', defaultCol: 'E', rarityColor: 'rare', type: 'other_equipment', slot: 'gear', category: 'rare_unid' },
  { id: 'e_og_rt3', label: 'Rare, T3', section: 'Other Gear', defaultCol: 'E', rarityColor: 'rare', type: 'other_equipment', slot: 'gear', category: 'rare_unid' },
  { id: 'e_og_rt2', label: 'Rare, T2', section: 'Other Gear', defaultCol: 'E', rarityColor: 'rare', type: 'other_equipment', slot: 'gear', category: 'rare_unid' },
  { id: 'e_og_mt4', label: 'Magic, T4', section: 'Other Gear', defaultCol: 'E', rarityColor: 'magic', type: 'other_equipment', slot: 'gear', category: 'magic_unid' },
  { id: 'e_og_mt3', label: 'Magic, T3', section: 'Other Gear', defaultCol: 'E', rarityColor: 'magic', type: 'other_equipment', slot: 'gear', category: 'magic_unid' },
  { id: 'e_og_mt2', label: 'Magic, T2', section: 'Other Gear', defaultCol: 'E', rarityColor: 'magic', type: 'other_equipment', slot: 'gear', category: 'magic_unid' },
  { id: 'e_og_il82', label: 'iLevel 82+', section: 'Other Gear', defaultCol: 'E', rarityColor: 'normal', type: 'other_equipment', slot: 'gear', category: 'crafting' },
  { id: 'e_og_il81', label: 'iLevel 81', section: 'Other Gear', defaultCol: 'E', rarityColor: 'normal', type: 'other_equipment', slot: 'gear', category: 'crafting' },
  { id: 'e_og_norm', label: 'Normal', section: 'Other Gear', defaultCol: 'E', rarityColor: 'normal', type: 'other_equipment', slot: 'gear', category: 'regular', groupKey: 'normal_magic' },
  { id: 'e_og_mag', label: 'Magic', section: 'Other Gear', defaultCol: 'E', rarityColor: 'magic', type: 'other_equipment', slot: 'gear', category: 'regular', groupKey: 'normal_magic' },
  { id: 'e_og_rare', label: 'Rare', section: 'Other Gear', defaultCol: 'E', rarityColor: 'rare', type: 'other_equipment', slot: 'gear', category: 'regular', groupKey: 'rares' },
  { id: 'e_og_boots', label: 'Magic & Rare Boots', section: 'Other Gear', defaultCol: 'E', rarityColor: 'rare', type: 'other_equipment', slot: 'gear', category: 'leveling' },
  { id: 'e_og_sock', label: 'Socketed', section: 'Other Gear', defaultCol: 'E', rarityColor: 'normal', type: 'other_equipment', slot: 'gear', category: 'salvaging', groupKey: 'multi_socket' },
  { id: 'e_og_qmw', label: 'Quality Martial Weapons', section: 'Other Gear', defaultCol: 'E', rarityColor: 'normal', type: 'other_equipment', slot: 'gear', category: 'salvaging', groupKey: 'high_quality' },
  { id: 'e_og_qcw', label: 'Quality Caster Weapons', section: 'Other Gear', defaultCol: 'E', rarityColor: 'normal', type: 'other_equipment', slot: 'gear', category: 'salvaging', groupKey: 'high_quality' },
  { id: 'e_og_qa', label: 'Quality Armour', section: 'Other Gear', defaultCol: 'E', rarityColor: 'normal', type: 'other_equipment', slot: 'gear', category: 'salvaging', groupKey: 'high_quality' },
  { id: 'e_oj_rt4', label: 'Rare, T4', section: 'Other Jewellery', defaultCol: 'E', rarityColor: 'rare', type: 'other_equipment', slot: 'jewellery', category: 'rare_unid' },
  { id: 'e_oj_rt3', label: 'Rare, T3', section: 'Other Jewellery', defaultCol: 'E', rarityColor: 'rare', type: 'other_equipment', slot: 'jewellery', category: 'rare_unid' },
  { id: 'e_oj_rt2', label: 'Rare, T2', section: 'Other Jewellery', defaultCol: 'E', rarityColor: 'rare', type: 'other_equipment', slot: 'jewellery', category: 'rare_unid' },
  { id: 'e_oj_mt4', label: 'Magic, T4', section: 'Other Jewellery', defaultCol: 'E', rarityColor: 'magic', type: 'other_equipment', slot: 'jewellery', category: 'magic_unid' },
  { id: 'e_oj_mt3', label: 'Magic, T3', section: 'Other Jewellery', defaultCol: 'E', rarityColor: 'magic', type: 'other_equipment', slot: 'jewellery', category: 'magic_unid' },
  { id: 'e_oj_mt2', label: 'Magic, T2', section: 'Other Jewellery', defaultCol: 'E', rarityColor: 'magic', type: 'other_equipment', slot: 'jewellery', category: 'magic_unid' },
  { id: 'e_oj_rspec', label: 'Remaining Special', section: 'Other Jewellery', defaultCol: 'E', rarityColor: 'normal', type: 'other_equipment', slot: 'jewellery', category: 'crafting' },
  { id: 'e_of_q', label: 'Quality', section: 'Other Flasks', defaultCol: 'E', rarityColor: 'normal', type: 'other_equipment', slot: 'flasks', category: 'salvaging' },
  { id: 'e_of_mt4', label: 'Magic, T4', section: 'Other Flasks', defaultCol: 'E', rarityColor: 'magic', type: 'other_equipment', slot: 'flasks', category: 'magic_unid' },
  { id: 'e_of_mt3', label: 'Magic, T3', section: 'Other Flasks', defaultCol: 'E', rarityColor: 'magic', type: 'other_equipment', slot: 'flasks', category: 'magic_unid' },
  { id: 'e_of_mt2', label: 'Magic, T2', section: 'Other Flasks', defaultCol: 'E', rarityColor: 'magic', type: 'other_equipment', slot: 'flasks', category: 'magic_unid' },
  { id: 'e_oc_q', label: 'Quality', section: 'Other Charms', defaultCol: 'E', rarityColor: 'normal', type: 'other_equipment', slot: 'charms', category: 'salvaging' },
  { id: 'e_oc_hil', label: 'High iLevel', section: 'Other Charms', defaultCol: 'E', rarityColor: 'normal', type: 'other_equipment', slot: 'charms', category: 'crafting' },
  { id: 'e_oi_ngold', label: 'Normal Gold Stacks', section: 'Other Items', defaultCol: 'E', rarityColor: 'rare', type: 'other_items', category: 'regular', groupKey: 'gold' },
  { id: 'e_oi_nver', label: 'Normal Verisium Stacks', section: 'Other Items', defaultCol: 'E', rarityColor: 'normal', type: 'other_items', category: 'regular' }
];

const TYPE_OPTIONS: Array<{ key: TypeFilter; label: string }> = [
  { key: 'all', label: 'All' },
  { key: 'fav_equipment', label: 'Favourite Equipment' },
  { key: 'other_equipment', label: 'Other Equipment' },
  { key: 'waystones', label: 'Waystones' },
  { key: 'other_items', label: 'Other Items' }
];

const SLOT_OPTIONS: Array<{ key: SlotFilter; label: string }> = [
  { key: 'all', label: 'All' },
  { key: 'gear', label: 'Gear' },
  { key: 'jewellery', label: 'Jewellery' },
  { key: 'jewels', label: 'Jewels' },
  { key: 'flasks', label: 'Flasks' },
  { key: 'charms', label: 'Charms' }
];

const CATEGORY_OPTIONS: Array<{ key: CategoryFilter; label: string }> = [
  { key: 'all', label: 'All' },
  { key: 'regular', label: 'Regular' },
  { key: 'rare_unid', label: 'Rare Unidentified' },
  { key: 'magic_unid', label: 'Magic Unidentified' },
  { key: 'crafting', label: 'Crafting' },
  { key: 'identified', label: 'Identified' },
  { key: 'leveling', label: 'Leveling' },
  { key: 'salvaging', label: 'Salvaging' }
];

const PINS_KEY = 'poe2_items_tab_pins_v1';
const MODE_KEY = 'poe2_items_tab_mode_v1';

interface SavedStyle {
  hidden: boolean;
  customStyle: CustomItemStyle;
}

function loadJson<T>(key: string, fallback: T): T {
  try {
    const raw = window.localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

const SimpleDropdown: React.FC<{
  label: string;
  value: string;
  options: Array<{ key: string; label: string }>;
  onChange: (key: string) => void;
  minWidth?: number;
}> = ({ label, value, options, onChange, minWidth = 130 }) => {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onOutside = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    window.addEventListener('mousedown', onOutside);
    return () => window.removeEventListener('mousedown', onOutside);
  }, [open]);

  const currentLabel = options.find((o) => o.key === value)?.label ?? 'All';

  return (
    <div className="ut-cat-dd-wrap" ref={ref}>
      <span className="tl-type-label">{label}</span>
      <button
        type="button"
        className={`ut-cat-dd-trigger ${open ? 'is-open' : ''}`}
        style={{ minWidth }}
        onClick={() => setOpen((v) => !v)}
      >
        <span>{currentLabel}</span>
        <ChevronDown size={13} />
      </button>
      {open && (
        <div className="ut-cat-dd-menu" style={{ minWidth: Math.max(minWidth, 165) }}>
          {options.map((opt) => (
            <button
              key={opt.key}
              type="button"
              className={`ut-cat-dd-opt ${value === opt.key ? 'is-selected' : ''}`}
              onClick={() => {
                onChange(opt.key);
                setOpen(false);
              }}
            >
              {opt.label}
            </button>
          ))}
        </div>
      )}
    </div>
  );
};

type ModalTarget =
  | { kind: 'col'; colKey: ItemColKey }
  | { kind: 'gearTier'; tierId: GearTierId }
  | { kind: 'baseRarity'; rarity: 'normal' | 'magic' }
  | { kind: 'crafting' }
  | { kind: 'quest' }
  | { kind: 'chance' }
  | { kind: 'exceptional' };

const DEFAULT_NORMAL_HIGHLIGHT: SelectedBaseHighlightConfig = {
  enabled: true,
  minItemLevel: 80,
  onlySelectedBases: true,
  customStyle: {
    fontSize: 38,
    textColor: [242, 244, 248, 255],
    borderColor: [255, 215, 75, 255],
    backgroundColor: [30, 36, 48, 242],
    playEffect: 'White Temp',
    minimapIcon: { size: 1, color: 'White', shape: 'Square' },
    alertSound: { id: 2, volume: 220 }
  }
};

const DEFAULT_MAGIC_HIGHLIGHT: SelectedBaseHighlightConfig = {
  enabled: true,
  minItemLevel: 80,
  onlySelectedBases: true,
  customStyle: {
    fontSize: 38,
    textColor: [136, 170, 255, 255],
    borderColor: [90, 170, 255, 255],
    backgroundColor: [16, 30, 68, 242],
    playEffect: 'Blue Temp',
    minimapIcon: { size: 1, color: 'Blue', shape: 'Diamond' },
    alertSound: { id: 2, volume: 220 }
  }
};

const DEFAULT_CRAFTING_HIGHLIGHT: CraftingHighlightConfig = {
  enabled: false,
  minItemLevel: 81,
  minDefencePercentile: 90,
  onlySelectedBases: false,
  customStyle: {
    fontSize: 41,
    textColor: [230, 255, 220, 255],
    borderColor: [50, 235, 130, 255],
    backgroundColor: [18, 82, 46, 248],
    playEffect: 'Green',
    minimapIcon: { size: 1, color: 'Green', shape: 'Star' },
    alertSound: { id: 2, volume: 240 }
  }
};

const DEFAULT_QUEST_HIGHLIGHT: QuestItemsHighlightConfig = {
  enabled: true,
  customStyle: {
    fontSize: 42,
    textColor: [110, 255, 140, 255],
    borderColor: [34, 197, 94, 255],
    backgroundColor: [10, 56, 26, 250],
    playEffect: 'Green',
    minimapIcon: { size: 0, color: 'Green', shape: 'Star' },
    alertSound: { id: 2, volume: 220 }
  }
};

const DEFAULT_CHANCE_HIGHLIGHT: ChanceBasesHighlightConfig = {
  enabled: true,
  minUniqueDivine: 0,
  onlySelectedBases: false,
  customStyle: {
    fontSize: 42,
    textColor: [255, 255, 255, 255],
    borderColor: [255, 55, 55, 255],
    backgroundColor: [185, 20, 20, 252],
    playEffect: 'Red',
    minimapIcon: { size: 0, color: 'Red', shape: 'Star' },
    alertSound: { id: 1, volume: 280 }
  }
};

const DEFAULT_EXCEPTIONAL_HIGHLIGHT: ExceptionalHighlightConfig = {
  enabled: true,
  minItemLevel: 0,
  minQuality: 21,
  onlySelectedBases: false,
  customStyle: {
    fontSize: 43,
    textColor: [255, 255, 255, 255],
    borderColor: [192, 132, 252, 255],
    backgroundColor: [88, 28, 135, 252],
    playEffect: 'Purple',
    minimapIcon: { size: 0, color: 'Purple', shape: 'Star' },
    alertSound: { id: 6, volume: 280 }
  }
};

export const ItemsTierTab: React.FC<Props> = ({
  config,
  busy,
  onSaveConfig,
  onSavePresets,
  onGenerateFilter
}) => {
  const [query, setQuery] = useState('');
  const [typeFilter, setTypeFilter] = useState<TypeFilter>('all');
  const [slotFilter, setSlotFilter] = useState<SlotFilter>('all');
  const [categoryFilter, setCategoryFilter] = useState<CategoryFilter>('all');
  const [mode, setMode] = useState<TieringMode>(() => loadJson(MODE_KEY, 'subtle'));

  const [pins] = useState<Record<string, ItemColKey>>(() => loadJson(PINS_KEY, {}));
  const colStyles = config.filter.tierListStyles?.items ?? {};

  const [headerPreview, setHeaderPreview] = useState<{ style: TierPreviewStyle; rect: DOMRect } | null>(null);
  const [modalTarget, setModalTarget] = useState<ModalTarget | null>(null);

  // Gear Tiers selector (T5 / T4 / T3 / T2 + Only Selected Tiers mode)
  const DEFAULT_GEAR_TIERS: GearTierConfig[] = [
    {
      id: 'T5',
      label: 'T5 — Топ моды',
      minUnidentifiedTier: 5,
      minItemLevel: 75,
      action: 'Show',
      onlyGoodBases: false,
      fontSize: 43,
      textColor: [255, 250, 120, 255],
      borderColor: [255, 235, 40, 255],
      backgroundColor: [135, 110, 10, 250],
      playEffect: 'Yellow',
      minimapIcon: { size: 0, color: 'Yellow', shape: 'Star' },
      alertSound: { id: 1, volume: 300 }
    },
    {
      id: 'T4',
      label: 'T4 — Высокие моды',
      minUnidentifiedTier: 4,
      minItemLevel: 75,
      action: 'Show',
      onlyGoodBases: false,
      fontSize: 40,
      textColor: [255, 240, 100, 255],
      borderColor: [235, 205, 30, 245],
      backgroundColor: [95, 78, 10, 246],
      playEffect: 'Yellow',
      minimapIcon: { size: 1, color: 'Yellow', shape: 'Diamond' },
      alertSound: { id: 2, volume: 250 }
    },
    {
      id: 'T3',
      label: 'T3 — Хорошие моды',
      minUnidentifiedTier: 3,
      minItemLevel: 75,
      action: 'Show',
      onlyGoodBases: true,
      fontSize: 38,
      textColor: [245, 225, 110, 255],
      borderColor: [180, 155, 35, 225],
      backgroundColor: [60, 50, 10, 238],
      playEffect: 'Yellow Temp',
      minimapIcon: { size: 2, color: 'Yellow', shape: 'Diamond' },
      alertSound: { id: 2, volume: 180 }
    },
    {
      id: 'T2',
      label: 'T2 — Средние моды',
      minUnidentifiedTier: 2,
      minItemLevel: 65,
      action: 'Show',
      onlyGoodBases: true,
      fontSize: 35,
      textColor: [220, 205, 115, 255],
      borderColor: [110, 98, 40, 180],
      backgroundColor: [24, 22, 8, 225],
      playEffect: '',
      minimapIcon: null,
      alertSound: { id: 2, volume: 0 }
    }
  ];

  const [draftGearTiers, setDraftGearTiers] = useState<GearTierConfig[]>(
    config.filter.gearTiers && config.filter.gearTiers.length > 0
      ? config.filter.gearTiers
      : DEFAULT_GEAR_TIERS
  );
  const [onlySelectedTiers, setOnlySelectedTiers] = useState<boolean>(
    Boolean(config.filter.gearRules?.onlySelectedGearTiers)
  );
  const [selectedNormalBases, setSelectedNormalBases] = useState<string[]>(
    config.filter.gearRules?.selectedNormalBases ?? []
  );
  const [normalPickerOpen, setNormalPickerOpen] = useState(true);
  const [normalCatalog, setNormalCatalog] = useState<Array<{ baseType: string; ruName?: string; group: string }>>([]);
  const [normalSearch, setNormalSearch] = useState('');
  const [onlySelectedBasesView, setOnlySelectedBasesView] = useState(false);
  const [topBasesModalOpen, setTopBasesModalOpen] = useState(false);
  const effectiveTopBases = useMemo(
    () => resolveEffectiveBaseLists(config.filter.baseLists),
    [config.filter.baseLists]
  );

  const [normalHighlight, setNormalHighlight] = useState<SelectedBaseHighlightConfig>(
    config.filter.gearRules?.normalBaseHighlight ?? DEFAULT_NORMAL_HIGHLIGHT
  );
  const [magicHighlight, setMagicHighlight] = useState<SelectedBaseHighlightConfig>(
    config.filter.gearRules?.magicBaseHighlight ?? DEFAULT_MAGIC_HIGHLIGHT
  );
  const [craftingHighlight, setCraftingHighlight] = useState<CraftingHighlightConfig>(
    config.filter.gearRules?.craftingHighlight ?? DEFAULT_CRAFTING_HIGHLIGHT
  );
  const [questHighlight, setQuestHighlight] = useState<QuestItemsHighlightConfig>(
    config.filter.gearRules?.questItemsHighlight ?? DEFAULT_QUEST_HIGHLIGHT
  );
  const [chanceHighlight, setChanceHighlight] = useState<ChanceBasesHighlightConfig>(
    config.filter.gearRules?.chanceBasesHighlight ?? {
      ...DEFAULT_CHANCE_HIGHLIGHT,
      enabled: config.filter.gearRules?.showChanceBases ?? true,
      minUniqueDivine: config.filter.gearRules?.minChanceUniqueDivine ?? 0
    }
  );
  const [exceptionalHighlight, setExceptionalHighlight] = useState<ExceptionalHighlightConfig>(
    config.filter.gearRules?.exceptionalHighlight ?? DEFAULT_EXCEPTIONAL_HIGHLIGHT
  );
  const [showLifeFlasks, setShowLifeFlasks] = useState<boolean>(
    config.filter.gearRules?.showLifeFlasks ?? Boolean(config.filter.gearRules?.showFlasks ?? true)
  );
  const [showManaFlasks, setShowManaFlasks] = useState<boolean>(
    config.filter.gearRules?.showManaFlasks ?? Boolean(config.filter.gearRules?.showFlasks ?? true)
  );
  const [minFlaskIlvl, setMinFlaskIlvl] = useState<number>(
    config.filter.gearRules?.minFlaskIlvl ?? 75
  );

  useEffect(() => {
    if (config.filter.gearTiers && config.filter.gearTiers.length > 0) {
      setDraftGearTiers(config.filter.gearTiers);
    }
  }, [config.filter.gearTiers]);

  useEffect(() => {
    setOnlySelectedTiers(Boolean(config.filter.gearRules?.onlySelectedGearTiers));
    setSelectedNormalBases(config.filter.gearRules?.selectedNormalBases ?? []);
    if (config.filter.gearRules?.normalBaseHighlight) {
      setNormalHighlight(config.filter.gearRules.normalBaseHighlight);
    }
    if (config.filter.gearRules?.magicBaseHighlight) {
      setMagicHighlight(config.filter.gearRules.magicBaseHighlight);
    }
    if (config.filter.gearRules?.craftingHighlight) {
      setCraftingHighlight(config.filter.gearRules.craftingHighlight);
    }
    if (config.filter.gearRules?.questItemsHighlight) {
      setQuestHighlight(config.filter.gearRules.questItemsHighlight);
    }
    if (config.filter.gearRules?.chanceBasesHighlight) {
      setChanceHighlight(config.filter.gearRules.chanceBasesHighlight);
    }
    if (config.filter.gearRules?.exceptionalHighlight) {
      setExceptionalHighlight(config.filter.gearRules.exceptionalHighlight);
    }
    setShowLifeFlasks(
      config.filter.gearRules?.showLifeFlasks ?? Boolean(config.filter.gearRules?.showFlasks ?? true)
    );
    setShowManaFlasks(
      config.filter.gearRules?.showManaFlasks ?? Boolean(config.filter.gearRules?.showFlasks ?? true)
    );
    setMinFlaskIlvl(config.filter.gearRules?.minFlaskIlvl ?? 75);
  }, [
    config.filter.gearRules?.onlySelectedGearTiers,
    config.filter.gearRules?.selectedNormalBases,
    config.filter.gearRules?.normalBaseHighlight,
    config.filter.gearRules?.magicBaseHighlight,
    config.filter.gearRules?.craftingHighlight,
    config.filter.gearRules?.questItemsHighlight,
    config.filter.gearRules?.chanceBasesHighlight,
    config.filter.gearRules?.exceptionalHighlight,
    config.filter.gearRules?.showFlasks,
    config.filter.gearRules?.showLifeFlasks,
    config.filter.gearRules?.showManaFlasks,
    config.filter.gearRules?.minFlaskIlvl
  ]);

  useEffect(() => {
    if (!normalPickerOpen || normalCatalog.length > 0) return;
    void runtime
      .getCatalogBases({ group: 'all', limit: 1200 })
      .then((data) => {
        const list = (data.items ?? []).map((x: { baseType: string; ruName?: string; group: string }) => ({
          baseType: x.baseType,
          ruName: x.ruName,
          group: x.group
        }));
        setNormalCatalog(list);
      })
      .catch(() => {});
  }, [normalPickerOpen, normalCatalog.length]);

  const baseColumns = useMemo(() => {
    const q = normalSearch.trim().toLowerCase();
    const selSet = new Set(selectedNormalBases.map((b) => b.toLowerCase()));
    const weapon: Array<{ baseType: string; ruName?: string; group: string }> = [];
    const armour: Array<{ baseType: string; ruName?: string; group: string }> = [];
    const accessory: Array<{ baseType: string; ruName?: string; group: string }> = [];

    for (const row of normalCatalog) {
      if (onlySelectedBasesView && !selSet.has(row.baseType.toLowerCase())) continue;
      if (q && !`${row.baseType} ${row.ruName ?? ''}`.toLowerCase().includes(q)) continue;
      if (row.group === 'weapon') weapon.push(row);
      else if (row.group === 'armour') armour.push(row);
      else if (row.group === 'accessory') accessory.push(row);
    }

    const byName = (a: { baseType: string }, b: { baseType: string }) =>
      a.baseType.localeCompare(b.baseType);
    weapon.sort(byName);
    armour.sort(byName);
    accessory.sort(byName);

    return { weapon, armour, accessory };
  }, [normalCatalog, normalSearch, onlySelectedBasesView, selectedNormalBases]);

  const saveGearSettings = async (
    nextTiers: GearTierConfig[],
    nextOnlySelected: boolean,
    nextNormalBases: string[],
    nextNormalHl: SelectedBaseHighlightConfig = normalHighlight,
    nextMagicHl: SelectedBaseHighlightConfig = magicHighlight,
    nextFlasks: { showLife: boolean; showMana: boolean; minIlvl: number } = {
      showLife: showLifeFlasks,
      showMana: showManaFlasks,
      minIlvl: minFlaskIlvl
    },
    nextCraftingHl: CraftingHighlightConfig = craftingHighlight,
    nextQuestHl: QuestItemsHighlightConfig = questHighlight,
    nextChanceHl: ChanceBasesHighlightConfig = chanceHighlight,
    nextExceptionalHl: ExceptionalHighlightConfig = exceptionalHighlight
  ) => {
    setDraftGearTiers(nextTiers);
    setOnlySelectedTiers(nextOnlySelected);
    setSelectedNormalBases(nextNormalBases);
    setNormalHighlight(nextNormalHl);
    setMagicHighlight(nextMagicHl);
    setCraftingHighlight(nextCraftingHl);
    setQuestHighlight(nextQuestHl);
    setChanceHighlight(nextChanceHl);
    setExceptionalHighlight(nextExceptionalHl);
    setShowLifeFlasks(nextFlasks.showLife);
    setShowManaFlasks(nextFlasks.showMana);
    setMinFlaskIlvl(nextFlasks.minIlvl);
    await onSaveConfig({
      filter: {
        ...config.filter,
        useTierListMode: true,
        gearTiers: nextTiers,
        gearRules: {
          ...(config.filter.gearRules ?? {}),
          onlySelectedGearTiers: nextOnlySelected,
          selectedNormalBases: nextNormalBases,
          normalBaseHighlight: nextNormalHl,
          magicBaseHighlight: nextMagicHl,
          craftingHighlight: nextCraftingHl,
          questItemsHighlight: nextQuestHl,
          chanceBasesHighlight: nextChanceHl,
          exceptionalHighlight: nextExceptionalHl,
          showChanceBases: nextChanceHl.enabled,
          showLifeFlasks: nextFlasks.showLife,
          showManaFlasks: nextFlasks.showMana,
          showFlasks: nextFlasks.showLife || nextFlasks.showMana,
          minFlaskIlvl: nextFlasks.minIlvl
        }
      }
    });
    await onGenerateFilter();
  };

  const toggleNormalBase = (baseType: string) => {
    const exists = selectedNormalBases.some((x) => x.toLowerCase() === baseType.toLowerCase());
    const next = exists
      ? selectedNormalBases.filter((x) => x.toLowerCase() !== baseType.toLowerCase())
      : [...selectedNormalBases, baseType];
    void saveGearSettings(draftGearTiers, onlySelectedTiers, next);
  };

  const applyGearTierPreset = (showIds: GearTierId[]) => {
    const set = new Set(showIds);
    const nextTiers = draftGearTiers.map((gt) => ({
      ...gt,
      action: set.has(gt.id) ? ('Show' as const) : ('Hide' as const)
    }));
    void saveGearSettings(nextTiers, true, selectedNormalBases);
  };

  const handleSaveGearAndBases = async () => {
    await saveGearSettings(draftGearTiers, onlySelectedTiers, selectedNormalBases);
  };

  const saveColStyles = async (next: Partial<Record<ItemColKey, SavedStyle>>) => {
    await onSaveConfig({
      filter: {
        ...config.filter,
        useTierListMode: true,
        tierListStyles: {
          ...(config.filter.tierListStyles ?? {}),
          items: next
        }
      }
    });
    await onGenerateFilter();
  };

  const filteredEntries = useMemo(() => {
    const q = query.trim().toLowerCase();
    return DEFAULT_RULES.filter((e) => {
      if (typeFilter !== 'all' && e.type !== typeFilter) return false;
      if (slotFilter !== 'all' && e.slot !== slotFilter) return false;
      if (categoryFilter !== 'all' && e.category !== categoryFilter) return false;
      if (q && !`${e.label} ${e.section}`.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [query, typeFilter, slotFilter, categoryFilter]);

  const columns = useMemo(() => {
    const map: Record<ItemColKey, Array<{ section: string; items: ItemRuleEntry[] }>> = {
      S: [],
      A: [],
      B: [],
      C: [],
      D: [],
      E: []
    };
    const temp = new Map<ItemColKey, Map<string, ItemRuleEntry[]>>();
    for (const c of COL_ORDER) temp.set(c, new Map());

    for (const entry of filteredEntries) {
      const col = pins[entry.id] ?? entry.defaultCol;
      const secMap = temp.get(col)!;
      const arr = secMap.get(entry.section) ?? [];
      arr.push(entry);
      secMap.set(entry.section, arr);
    }

    for (const c of COL_ORDER) {
      const secMap = temp.get(c)!;
      map[c] = Array.from(secMap.entries()).map(([section, items]) => ({ section, items }));
    }
    return map;
  }, [filteredEntries, pins]);

  const handleApplyModal = async (res: StyleEditorModalResult) => {
    if (!modalTarget) return;
    if (modalTarget.kind === 'exceptional') {
      const nextCfg: ExceptionalHighlightConfig = {
        ...exceptionalHighlight,
        enabled: !res.hidden,
        customStyle: {
          fontSize: res.fullStyle.fontSize,
          textColor: res.fullStyle.textColor,
          borderColor: res.fullStyle.borderColor,
          backgroundColor: res.fullStyle.backgroundColor,
          playEffect: res.fullStyle.playEffect ?? '',
          minimapIcon: res.fullStyle.minimapIcon ?? null,
          alertSound: res.fullStyle.alertSound ?? null,
          disableDropSound: res.fullStyle.disableDropSound
        }
      };
      await saveGearSettings(
        draftGearTiers,
        onlySelectedTiers,
        selectedNormalBases,
        normalHighlight,
        magicHighlight,
        undefined,
        craftingHighlight,
        questHighlight,
        chanceHighlight,
        nextCfg
      );
      setModalTarget(null);
      return;
    }
    if (modalTarget.kind === 'quest') {
      const nextCfg: QuestItemsHighlightConfig = {
        enabled: !res.hidden,
        customStyle: {
          fontSize: res.fullStyle.fontSize,
          textColor: res.fullStyle.textColor,
          borderColor: res.fullStyle.borderColor,
          backgroundColor: res.fullStyle.backgroundColor,
          playEffect: res.fullStyle.playEffect ?? '',
          minimapIcon: res.fullStyle.minimapIcon ?? null,
          alertSound: res.fullStyle.alertSound ?? null,
          disableDropSound: res.fullStyle.disableDropSound
        }
      };
      await saveGearSettings(
        draftGearTiers,
        onlySelectedTiers,
        selectedNormalBases,
        normalHighlight,
        magicHighlight,
        undefined,
        craftingHighlight,
        nextCfg,
        chanceHighlight
      );
      setModalTarget(null);
      return;
    }
    if (modalTarget.kind === 'chance') {
      const nextCfg: ChanceBasesHighlightConfig = {
        ...chanceHighlight,
        enabled: !res.hidden,
        customStyle: {
          fontSize: res.fullStyle.fontSize,
          textColor: res.fullStyle.textColor,
          borderColor: res.fullStyle.borderColor,
          backgroundColor: res.fullStyle.backgroundColor,
          playEffect: res.fullStyle.playEffect ?? '',
          minimapIcon: res.fullStyle.minimapIcon ?? null,
          alertSound: res.fullStyle.alertSound ?? null,
          disableDropSound: res.fullStyle.disableDropSound
        }
      };
      await saveGearSettings(
        draftGearTiers,
        onlySelectedTiers,
        selectedNormalBases,
        normalHighlight,
        magicHighlight,
        undefined,
        craftingHighlight,
        questHighlight,
        nextCfg
      );
      setModalTarget(null);
      return;
    }
    if (modalTarget.kind === 'crafting') {
      const nextCfg: CraftingHighlightConfig = {
        ...craftingHighlight,
        enabled: !res.hidden,
        customStyle: {
          fontSize: res.fullStyle.fontSize,
          textColor: res.fullStyle.textColor,
          borderColor: res.fullStyle.borderColor,
          backgroundColor: res.fullStyle.backgroundColor,
          playEffect: res.fullStyle.playEffect ?? '',
          minimapIcon: res.fullStyle.minimapIcon ?? null,
          alertSound: res.fullStyle.alertSound ?? null,
          disableDropSound: res.fullStyle.disableDropSound
        }
      };
      await saveGearSettings(
        draftGearTiers,
        onlySelectedTiers,
        selectedNormalBases,
        normalHighlight,
        magicHighlight,
        undefined,
        nextCfg
      );
      setModalTarget(null);
      return;
    }
    if (modalTarget.kind === 'baseRarity') {
      const isNormal = modalTarget.rarity === 'normal';
      const baseDef = isNormal ? DEFAULT_NORMAL_HIGHLIGHT : DEFAULT_MAGIC_HIGHLIGHT;
      const cur = isNormal ? normalHighlight : magicHighlight;
      const nextCfg: SelectedBaseHighlightConfig = {
        enabled: !res.hidden,
        minItemLevel: cur.minItemLevel,
        onlySelectedBases: cur.onlySelectedBases ?? true,
        customStyle: {
          fontSize: res.fullStyle.fontSize,
          textColor: res.fullStyle.textColor,
          borderColor: res.fullStyle.borderColor,
          backgroundColor: res.fullStyle.backgroundColor,
          playEffect: res.fullStyle.playEffect ?? '',
          minimapIcon: res.fullStyle.minimapIcon ?? null,
          alertSound: res.fullStyle.alertSound ?? null,
          disableDropSound: res.fullStyle.disableDropSound
        }
      };
      if (isNormal) {
        await saveGearSettings(draftGearTiers, onlySelectedTiers, selectedNormalBases, nextCfg, magicHighlight);
      } else {
        await saveGearSettings(draftGearTiers, onlySelectedTiers, selectedNormalBases, normalHighlight, {
          ...nextCfg,
          enabled: !res.hidden && (nextCfg.customStyle.textColor ? true : baseDef.enabled)
        });
      }
      setModalTarget(null);
      return;
    }
    if (modalTarget.kind === 'gearTier') {
      const nextTiers = draftGearTiers.map((gt) =>
        gt.id === modalTarget.tierId
          ? {
              ...gt,
              action: res.hidden ? ('Hide' as const) : ('Show' as const),
              fontSize: res.fullStyle.fontSize,
              textColor: res.fullStyle.textColor,
              borderColor: res.fullStyle.borderColor,
              backgroundColor: res.fullStyle.backgroundColor,
              playEffect: res.fullStyle.playEffect ?? '',
              minimapIcon: res.fullStyle.minimapIcon ?? null,
              alertSound: res.fullStyle.alertSound ?? null
            }
          : gt
      );
      await saveGearSettings(nextTiers, onlySelectedTiers, selectedNormalBases);
      setModalTarget(null);
      return;
    }
    await saveColStyles({
      ...colStyles,
      [modalTarget.colKey]: { hidden: res.hidden, customStyle: res.customStyle }
    });
    setModalTarget(null);
  };

  const handleResetModal = async () => {
    if (!modalTarget) return;
    if (modalTarget.kind === 'exceptional') {
      await saveGearSettings(
        draftGearTiers,
        onlySelectedTiers,
        selectedNormalBases,
        normalHighlight,
        magicHighlight,
        undefined,
        craftingHighlight,
        questHighlight,
        chanceHighlight,
        DEFAULT_EXCEPTIONAL_HIGHLIGHT
      );
      setModalTarget(null);
      return;
    }
    if (modalTarget.kind === 'quest') {
      await saveGearSettings(
        draftGearTiers,
        onlySelectedTiers,
        selectedNormalBases,
        normalHighlight,
        magicHighlight,
        undefined,
        craftingHighlight,
        DEFAULT_QUEST_HIGHLIGHT,
        chanceHighlight
      );
      setModalTarget(null);
      return;
    }
    if (modalTarget.kind === 'chance') {
      await saveGearSettings(
        draftGearTiers,
        onlySelectedTiers,
        selectedNormalBases,
        normalHighlight,
        magicHighlight,
        undefined,
        craftingHighlight,
        questHighlight,
        DEFAULT_CHANCE_HIGHLIGHT
      );
      setModalTarget(null);
      return;
    }
    if (modalTarget.kind === 'crafting') {
      await saveGearSettings(
        draftGearTiers,
        onlySelectedTiers,
        selectedNormalBases,
        normalHighlight,
        magicHighlight,
        undefined,
        DEFAULT_CRAFTING_HIGHLIGHT
      );
      setModalTarget(null);
      return;
    }
    if (modalTarget.kind === 'baseRarity') {
      if (modalTarget.rarity === 'normal') {
        await saveGearSettings(draftGearTiers, onlySelectedTiers, selectedNormalBases, DEFAULT_NORMAL_HIGHLIGHT, magicHighlight);
      } else {
        await saveGearSettings(draftGearTiers, onlySelectedTiers, selectedNormalBases, normalHighlight, DEFAULT_MAGIC_HIGHLIGHT);
      }
      setModalTarget(null);
      return;
    }
    if (modalTarget.kind === 'gearTier') {
      const def = DEFAULT_GEAR_TIERS.find((t) => t.id === modalTarget.tierId);
      if (def) {
        const nextTiers = draftGearTiers.map((gt) => (gt.id === modalTarget.tierId ? def : gt));
        await saveGearSettings(nextTiers, onlySelectedTiers, selectedNormalBases);
      }
      setModalTarget(null);
      return;
    }
    const next = { ...colStyles };
    delete next[modalTarget.colKey];
    await saveColStyles(next);
    setModalTarget(null);
  };

  const modalProps = (() => {
    if (!modalTarget) return null;
    if (modalTarget.kind === 'exceptional') {
      const cs = exceptionalHighlight.customStyle;
      const def = DEFAULT_EXCEPTIONAL_HIGHLIGHT.customStyle;
      return {
        targetName: 'EXCEPTIONAL ПРЕДМЕТЫ (СОКЕТЫ / КАЧЕСТВО)',
        previewLabel: 'Exceptional Item (3S / 21%+)',
        subtitle: `3+ сокета / 2+ сокета (одноручки, броня, щиты, фокусы)${exceptionalHighlight.minQuality > 0 ? ` / Качество ≥ ${exceptionalHighlight.minQuality}%` : ''}`,
        initialHidden: !exceptionalHighlight.enabled,
        initialStyle: {
          fontSize: cs.fontSize ?? def.fontSize!,
          textColor: cs.textColor ?? def.textColor!,
          borderColor: cs.borderColor ?? def.borderColor!,
          backgroundColor: cs.backgroundColor ?? def.backgroundColor!,
          playEffect: cs.playEffect ?? def.playEffect,
          minimapIcon: cs.minimapIcon !== undefined ? cs.minimapIcon : def.minimapIcon ?? null,
          alertSound: cs.alertSound !== undefined ? cs.alertSound : def.alertSound ?? null,
          disableDropSound: cs.disableDropSound ?? false
        },
        initialOverrideFlags: null,
        hasCustomOverride: true
      };
    }
    if (modalTarget.kind === 'quest') {
      const cs = questHighlight.customStyle;
      const def = DEFAULT_QUEST_HIGHLIGHT.customStyle;
      return {
        targetName: 'КВЕСТОВЫЕ ПРЕДМЕТЫ (QUEST ITEMS)',
        previewLabel: 'Quest Item',
        subtitle: 'Зелёный цвет и зелёный луч по умолчанию (Quest Items / Instance Local Items / Wombgifts)',
        initialHidden: !questHighlight.enabled,
        initialStyle: {
          fontSize: cs.fontSize ?? def.fontSize!,
          textColor: cs.textColor ?? def.textColor!,
          borderColor: cs.borderColor ?? def.borderColor!,
          backgroundColor: cs.backgroundColor ?? def.backgroundColor!,
          playEffect: cs.playEffect ?? def.playEffect,
          minimapIcon: cs.minimapIcon !== undefined ? cs.minimapIcon : def.minimapIcon ?? null,
          alertSound: cs.alertSound !== undefined ? cs.alertSound : def.alertSound ?? null,
          disableDropSound: cs.disableDropSound ?? false
        },
        initialOverrideFlags: null,
        hasCustomOverride: true
      };
    }
    if (modalTarget.kind === 'chance') {
      const cs = chanceHighlight.customStyle;
      const def = DEFAULT_CHANCE_HIGHLIGHT.customStyle;
      return {
        targetName: 'БАЗЫ ПОД ORB OF CHANCE',
        previewLabel: 'Heavy Belt (Chance)',
        subtitle:
          chanceHighlight.minUniqueDivine > 0
            ? `Обычные базы, из которых можно получить уник от ${chanceHighlight.minUniqueDivine} Div`
            : 'Все обычные базы, в которые можно кинуть Orb of Chance',
        initialHidden: !chanceHighlight.enabled,
        initialStyle: {
          fontSize: cs.fontSize ?? def.fontSize!,
          textColor: cs.textColor ?? def.textColor!,
          borderColor: cs.borderColor ?? def.borderColor!,
          backgroundColor: cs.backgroundColor ?? def.backgroundColor!,
          playEffect: cs.playEffect ?? def.playEffect,
          minimapIcon: cs.minimapIcon !== undefined ? cs.minimapIcon : def.minimapIcon ?? null,
          alertSound: cs.alertSound !== undefined ? cs.alertSound : def.alertSound ?? null,
          disableDropSound: cs.disableDropSound ?? false
        },
        initialOverrideFlags: null,
        hasCustomOverride: true
      };
    }
    if (modalTarget.kind === 'crafting') {
      const cs = craftingHighlight.customStyle;
      const def = DEFAULT_CRAFTING_HIGHLIGHT.customStyle;
      return {
        targetName: 'ПРЕДМЕТЫ ДЛЯ КРАФТА (CRAFTING)',
        previewLabel: selectedNormalBases[0] ?? 'Utzaal Cuirass',
        subtitle: `Подсветка баз для крафта (ilvl ≥ ${craftingHighlight.minItemLevel}, BaseDef ≥ ${craftingHighlight.minDefencePercentile}%)`,
        initialHidden: !craftingHighlight.enabled,
        initialStyle: {
          fontSize: cs.fontSize ?? def.fontSize!,
          textColor: cs.textColor ?? def.textColor!,
          borderColor: cs.borderColor ?? def.borderColor!,
          backgroundColor: cs.backgroundColor ?? def.backgroundColor!,
          playEffect: cs.playEffect ?? def.playEffect,
          minimapIcon: cs.minimapIcon !== undefined ? cs.minimapIcon : def.minimapIcon ?? null,
          alertSound: cs.alertSound !== undefined ? cs.alertSound : def.alertSound ?? null,
          disableDropSound: cs.disableDropSound ?? false
        },
        initialOverrideFlags: null,
        hasCustomOverride: true
      };
    }
    if (modalTarget.kind === 'baseRarity') {
      const isNormal = modalTarget.rarity === 'normal';
      const hl = isNormal ? normalHighlight : magicHighlight;
      const def = isNormal ? DEFAULT_NORMAL_HIGHLIGHT : DEFAULT_MAGIC_HIGHLIGHT;
      const cs = hl.customStyle;
      const isOnlySel = hl.onlySelectedBases ?? true;
      return {
        targetName: isNormal ? 'ОБЫЧНЫЕ БАЗЫ (NORMAL)' : 'ВОЛШЕБНЫЕ БАЗЫ (MAGIC)',
        previewLabel: selectedNormalBases[0] ?? (isNormal ? 'Gold Ring (Normal)' : 'Gold Ring (Magic)'),
        subtitle: `Подсветка ${isOnlySel ? 'выбранных' : 'всех'} ${isNormal ? 'обычных (белых)' : 'волшебных (синих)'} баз (ilvl ≥ ${hl.minItemLevel})`,
        initialHidden: !hl.enabled,
        initialStyle: {
          fontSize: cs.fontSize ?? def.customStyle.fontSize!,
          textColor: cs.textColor ?? def.customStyle.textColor!,
          borderColor: cs.borderColor ?? def.customStyle.borderColor!,
          backgroundColor: cs.backgroundColor ?? def.customStyle.backgroundColor!,
          playEffect: cs.playEffect ?? def.customStyle.playEffect,
          minimapIcon: cs.minimapIcon !== undefined ? cs.minimapIcon : def.customStyle.minimapIcon ?? null,
          alertSound: cs.alertSound !== undefined ? cs.alertSound : def.customStyle.alertSound ?? null,
          disableDropSound: cs.disableDropSound ?? false
        },
        initialOverrideFlags: null,
        hasCustomOverride: true
      };
    }
    if (modalTarget.kind === 'gearTier') {
      const gt = draftGearTiers.find((t) => t.id === modalTarget.tierId);
      if (!gt) return null;
      return {
        targetName: `GEAR ${gt.id} (UNIDENTIFIED TIER ${gt.minUnidentifiedTier})`,
        previewLabel: `Storm Dagger (Tier ${gt.minUnidentifiedTier})`,
        subtitle: `Полный стиль для ${gt.id}: цвет, рамка, фон, размер, луч, иконка и звук (ilvl ≥ ${gt.minItemLevel})`,
        initialHidden: gt.action === 'Hide',
        initialStyle: {
          fontSize: gt.fontSize,
          textColor: gt.textColor,
          borderColor: gt.borderColor,
          backgroundColor: gt.backgroundColor,
          playEffect: gt.playEffect || undefined,
          minimapIcon: gt.minimapIcon ?? null,
          alertSound: gt.alertSound ?? null,
          disableDropSound: false
        },
        initialOverrideFlags: null,
        hasCustomOverride: true
      };
    }
    const meta = COL_META[modalTarget.colKey];
    const saved = colStyles[modalTarget.colKey];
    const cs = saved?.customStyle;
    return {
      targetName: meta.label.toUpperCase(),
      previewLabel: modalTarget.colKey === 'S' ? 'Excellent Exceptional' : 'Rare, T5',
      subtitle: `Стиль всего столбца ${meta.label}`,
      initialHidden: saved?.hidden ?? false,
      initialStyle: {
        fontSize: cs?.fontSize ?? meta.defaultStyle.fontSize,
        textColor: cs?.textColor ?? meta.defaultStyle.textColor,
        borderColor: cs?.borderColor ?? meta.defaultStyle.borderColor,
        backgroundColor: cs?.backgroundColor ?? meta.defaultStyle.backgroundColor,
        playEffect: cs?.playEffect !== undefined ? cs.playEffect : meta.defaultStyle.playEffect,
        minimapIcon:
          cs?.minimapIcon !== undefined ? cs.minimapIcon : meta.defaultStyle.minimapIcon ?? null,
        alertSound:
          cs?.alertSound !== undefined ? cs.alertSound : meta.defaultStyle.alertSound ?? null,
        disableDropSound: cs?.disableDropSound
      },
      initialOverrideFlags: cs ?? null,
      hasCustomOverride: Boolean(saved)
    };
  })();

  return (
    <div className="tl-root">
      {/* Toolbar (matching Screenshots 1, 4, 5, 6) */}
      <div className="tl-toolbar">
        <div className="tl-toolbar-left">
          <div className="tl-search-wrap">
            <Search size={14} className="tl-search-icon" />
            <input
              type="text"
              className="tl-search"
              placeholder="Search by name or type"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
            {query && (
              <button type="button" className="tl-search-clear" onClick={() => setQuery('')}>
                <X size={13} />
              </button>
            )}
          </div>

          <SimpleDropdown
            label="Type"
            value={typeFilter}
            options={TYPE_OPTIONS}
            minWidth={128}
            onChange={(v) => setTypeFilter(v as TypeFilter)}
          />

          <SimpleDropdown
            label="Equipment Slot"
            value={slotFilter}
            options={SLOT_OPTIONS}
            minWidth={120}
            onChange={(v) => setSlotFilter(v as SlotFilter)}
          />

          <SimpleDropdown
            label="Equipment Category"
            value={categoryFilter}
            options={CATEGORY_OPTIONS}
            minWidth={130}
            onChange={(v) => setCategoryFilter(v as CategoryFilter)}
          />
        </div>

        <div className="tl-toolbar-right">
          <div className="tl-mode-wrap">
            <span className="tl-mode-label">
              Change tiering Mode <HelpCircle size={12} className="tl-help-icon" />
            </span>
            <div className="it-mode-seg">
              <button
                type="button"
                className={mode === 'subtle' ? 'active' : ''}
                onClick={() => {
                  setMode('subtle');
                  try {
                    window.localStorage.setItem(MODE_KEY, JSON.stringify('subtle'));
                  } catch {
                    // ignore
                  }
                }}
              >
                Subtle
              </button>
              <button
                type="button"
                className={mode === 'tiered' ? 'active' : ''}
                onClick={() => {
                  setMode('tiered');
                  try {
                    window.localStorage.setItem(MODE_KEY, JSON.stringify('tiered'));
                  } catch {
                    // ignore
                  }
                }}
              >
                Tiered
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Gear Tier Visibility & Normal Bases Control Panel */}
      <div className="it-ctrl-card">
        <div className="it-ctrl-top">
          <div className="it-ctrl-left">
            <span className="it-ctrl-title">
              <ShieldCheck size={15} color="#f2ca74" />
              Выбор тиров шмоток на полу
            </span>
            <label className="it-only-toggle" title="Скрывать всё оружие и броню, кроме отмеченных тиров (T5–T2) и выбранных обычных баз">
              <input
                type="checkbox"
                checked={onlySelectedTiers}
                onChange={(e) => void saveGearSettings(draftGearTiers, e.target.checked, selectedNormalBases)}
              />
              <span>Только выбранные тиры (скрывать остальной шмот)</span>
            </label>
          </div>
          <div className="it-ctrl-presets">
            <button type="button" className="btn sm" onClick={() => applyGearTierPreset(['T5', 'T4'])}>
              Только T5–T4
            </button>
            <button type="button" className="btn sm" onClick={() => applyGearTierPreset(['T5', 'T4', 'T3'])}>
              T5–T3
            </button>
            <button type="button" className="btn sm" onClick={() => applyGearTierPreset(['T5', 'T4', 'T3', 'T2'])}>
              T5–T2
            </button>
            <button type="button" className="btn sm" onClick={() => applyGearTierPreset([])}>
              Скрыть все тиры
            </button>
            <button
              type="button"
              className="btn sm"
              onClick={() => setTopBasesModalOpen(true)}
              title="Посмотреть и настроить общий список топ-баз экипировки (кольца, амулеты/пояса, оружие, броня)"
            >
              <List size={13} />
              Топ базы ({effectiveTopBases.allEndgameGear.length})
            </button>
            <button type="button" className="btn primary sm" disabled={busy} onClick={() => void handleSaveGearAndBases()}>
              <Save size={13} />
              Применить к .filter
            </button>
          </div>
        </div>

        <div className="it-tiers-grid">
          {draftGearTiers.map((gt, idx) => {
            const active = gt.action === 'Show';
            const beamLabel = gt.playEffect?.trim() || 'Нет';
            const iconLabel = gt.minimapIcon ? `${gt.minimapIcon.color} ${gt.minimapIcon.shape}` : 'Нет';
            const soundLabel = gt.alertSound && gt.alertSound.volume > 0 ? `#${gt.alertSound.id} (${gt.alertSound.volume})` : 'Тихо';
            const previewFontPx = Math.max(11, Math.min(16, Math.round(gt.fontSize * 0.36)));

            return (
              <div key={gt.id} className={`it-tier-card ${active ? 'is-on' : 'is-off'}`}>
                <div className="it-tier-card-top">
                  <button
                    type="button"
                    className="it-tier-toggle"
                    onClick={() => {
                      const next = [...draftGearTiers];
                      next[idx] = { ...gt, action: active ? 'Hide' : 'Show' };
                      void saveGearSettings(next, active ? true : onlySelectedTiers, selectedNormalBases);
                    }}
                    title={active ? `Скрыть ${gt.id}` : `Показывать ${gt.id}`}
                  >
                    <span className="it-tier-check">{active ? <Check size={12} /> : null}</span>
                    <strong>{gt.id}</strong>
                    <span className="it-tier-sub">
                      {gt.label.replace(/^T\d\s*—\s*/i, '').replace(/\s*\(.*$/, '')}
                    </span>
                  </button>

                  <button
                    type="button"
                    className="btn sm it-tier-style-btn"
                    onClick={() => setModalTarget({ kind: 'gearTier', tierId: gt.id })}
                    title={`Настроить цвет, рамку, фон, луч, иконку и звук для ${gt.id}`}
                  >
                    <Pencil size={11} />
                    Цвет / Стиль
                  </button>
                </div>

                {/* Live in-game drop label preview */}
                <button
                  type="button"
                  className="it-tier-preview-box"
                  onClick={() => setModalTarget({ kind: 'gearTier', tierId: gt.id })}
                  title="Кликни, чтобы открыть полный редактор стиля (текст, рамка, фон, размер, луч, иконка, звук)"
                >
                  <span
                    className="it-tier-preview-pill"
                    style={{
                      fontSize: `${previewFontPx}px`,
                      color: rgbaCss(gt.textColor),
                      borderColor: rgbaCss(gt.borderColor),
                      backgroundColor: rgbaCss(gt.backgroundColor),
                      opacity: active ? 1 : 0.35,
                      textDecoration: active ? 'none' : 'line-through'
                    }}
                  >
                    Item (Tier {gt.minUnidentifiedTier})
                  </span>
                </button>

                <div className="it-tier-card-meta">
                  <span title="Луч света">Луч: <strong>{beamLabel}</strong></span>
                  <span title="Иконка на миникарте">Иконка: <strong>{iconLabel}</strong></span>
                  <span title="Звук дропа">Звук: <strong>{soundLabel}</strong></span>
                </div>

                <div className="it-tier-card-bottom">
                  <label className="it-tier-ilvl" title={`Минимальный ItemLevel для ${gt.id}`}>
                    <span>ilvl ≥</span>
                    <input
                      type="number"
                      min={1}
                      max={86}
                      value={gt.minItemLevel}
                      onChange={(e) => {
                        const next = [...draftGearTiers];
                        next[idx] = {
                          ...gt,
                          minItemLevel: Math.max(1, Math.min(86, Number(e.target.value) || 1))
                        };
                        setDraftGearTiers(next);
                      }}
                      onBlur={() => {
                        void saveGearSettings(draftGearTiers, onlySelectedTiers, selectedNormalBases);
                      }}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.currentTarget.blur();
                        }
                      }}
                    />
                  </label>

                  <div style={{ display: 'flex', flexDirection: 'column', gap: 4, alignItems: 'flex-end' }}>
                    <div style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                      <label
                        className="it-tier-good"
                        title={`Если включено — показывать этот тир только на базах из общего списка топ-баз (${effectiveTopBases.allEndgameGear.length} шт.)`}
                      >
                        <input
                          type="checkbox"
                          checked={gt.onlyGoodBases && !gt.onlySelectedBases}
                          onChange={(e) => {
                            const next = [...draftGearTiers];
                            next[idx] = {
                              ...gt,
                              onlyGoodBases: e.target.checked,
                              onlySelectedBases: e.target.checked ? false : gt.onlySelectedBases
                            };
                            void saveGearSettings(next, onlySelectedTiers, selectedNormalBases);
                          }}
                        />
                        <span>Только топ базы</span>
                      </label>
                      <button
                        type="button"
                        onClick={() => setTopBasesModalOpen(true)}
                        title={`Показать и настроить список топ-баз (${effectiveTopBases.allEndgameGear.length} шт.)`}
                        aria-label={`Показать и настроить список топ-баз (${effectiveTopBases.allEndgameGear.length} шт.)`}
                        style={{
                          background: 'transparent',
                          border: '1px solid rgba(148, 163, 184, 0.35)',
                          borderRadius: 4,
                          color: '#cbd5e1',
                          padding: '1px 5px',
                          fontSize: '0.68rem',
                          lineHeight: 1.3,
                          cursor: 'pointer'
                        }}
                      >
                        {effectiveTopBases.allEndgameGear.length}
                      </button>
                    </div>
                    <label className="it-tier-good" title="Если включено — применять этот тир ТОЛЬКО к выбранным ниже базам">
                      <input
                        type="checkbox"
                        checked={Boolean(gt.onlySelectedBases)}
                        onChange={(e) => {
                          const next = [...draftGearTiers];
                          next[idx] = {
                            ...gt,
                            onlySelectedBases: e.target.checked,
                            onlyGoodBases: e.target.checked ? false : gt.onlyGoodBases
                          };
                          void saveGearSettings(next, onlySelectedTiers, selectedNormalBases);
                        }}
                      />
                      <span>Только выбранные</span>
                    </label>
                  </div>
                </div>
              </div>
            );
          })}
        </div>

        {/* Life & Mana Flasks Toggle Bar */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            gap: 10,
            marginTop: 10,
            padding: '10px 12px',
            borderRadius: 8,
            border: '1px solid rgba(148, 163, 184, 0.2)',
            background: 'rgba(15, 23, 42, 0.55)'
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 14, flexWrap: 'wrap' }}>
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: '0.84rem', fontWeight: 600, color: '#e2e8f0' }}>
              <FlaskConical size={15} color="#fb7185" />
              Фласки ХП и МП
            </span>

            <label
              className="it-only-toggle"
              style={{ color: showLifeFlasks ? '#fca5a5' : undefined }}
              title="Показывать или скрывать фласки здоровья (Life Flasks)"
            >
              <input
                type="checkbox"
                checked={showLifeFlasks}
                onChange={(e) =>
                  void saveGearSettings(draftGearTiers, onlySelectedTiers, selectedNormalBases, normalHighlight, magicHighlight, {
                    showLife: e.target.checked,
                    showMana: showManaFlasks,
                    minIlvl: minFlaskIlvl
                  })
                }
              />
              <span>Фласки ХП (Life)</span>
            </label>

            <label
              className="it-only-toggle"
              style={{ color: showManaFlasks ? '#93c5fd' : undefined }}
              title="Показывать или скрывать фласки маны (Mana Flasks)"
            >
              <input
                type="checkbox"
                checked={showManaFlasks}
                onChange={(e) =>
                  void saveGearSettings(draftGearTiers, onlySelectedTiers, selectedNormalBases, normalHighlight, magicHighlight, {
                    showLife: showLifeFlasks,
                    showMana: e.target.checked,
                    minIlvl: minFlaskIlvl
                  })
                }
              />
              <span>Фласки МП (Mana)</span>
            </label>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <label className="it-tier-ilvl" title="Минимальный ItemLevel для отображения включённых фласок">
              <span>ilvl ≥</span>
              <input
                type="number"
                min={1}
                max={86}
                disabled={!showLifeFlasks && !showManaFlasks}
                value={minFlaskIlvl}
                onChange={(e) => setMinFlaskIlvl(Math.max(1, Math.min(86, Number(e.target.value) || 1)))}
                onBlur={(e) => {
                  const v = Math.max(1, Math.min(86, Number(e.target.value) || 1));
                  void saveGearSettings(draftGearTiers, onlySelectedTiers, selectedNormalBases, normalHighlight, magicHighlight, {
                    showLife: showLifeFlasks,
                    showMana: showManaFlasks,
                    minIlvl: v
                  });
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') e.currentTarget.blur();
                }}
              />
            </label>
            <span className="muted" style={{ fontSize: '0.73rem' }}>
              {showLifeFlasks && showManaFlasks
                ? 'Показываются ХП и МП'
                : showLifeFlasks
                  ? 'Только ХП (МП скрыты)'
                  : showManaFlasks
                    ? 'Только МП (ХП скрыты)'
                    : 'Все фласки скрыты'}
            </span>
          </div>
        </div>

        {/* Dedicated Crafting & Exceptional Items Highlight Cards */}
        <div className="it-rarity-hl-grid" style={{ marginTop: 10 }}>
        {(() => {
          const cs = craftingHighlight.customStyle;
          const def = DEFAULT_CRAFTING_HIGHLIGHT.customStyle;
          const txt = cs.textColor ?? def.textColor!;
          const brd = cs.borderColor ?? def.borderColor!;
          const bg = cs.backgroundColor ?? def.backgroundColor!;
          const fontPx = Math.max(11, Math.min(16, Math.round((cs.fontSize ?? 41) * 0.36)));
          const beam = cs.playEffect?.trim() || 'Нет';
          const ico = cs.minimapIcon ? `${cs.minimapIcon.color} ${cs.minimapIcon.shape}` : 'Нет';
          const snd = cs.alertSound && cs.alertSound.volume > 0 ? `#${cs.alertSound.id} (${cs.alertSound.volume})` : 'Тихо';
          const patchCraft = (patch: Partial<CraftingHighlightConfig>) => {
            const next = { ...craftingHighlight, ...patch };
            void saveGearSettings(
              draftGearTiers,
              onlySelectedTiers,
              selectedNormalBases,
              normalHighlight,
              magicHighlight,
              undefined,
              next
            );
          };

          const ecs = exceptionalHighlight.customStyle;
          const edef = DEFAULT_EXCEPTIONAL_HIGHLIGHT.customStyle;
          const etxt = ecs.textColor ?? edef.textColor!;
          const ebrd = ecs.borderColor ?? edef.borderColor!;
          const ebg = ecs.backgroundColor ?? edef.backgroundColor!;
          const efontPx = Math.max(11, Math.min(16, Math.round((ecs.fontSize ?? 43) * 0.36)));
          const ebeam = ecs.playEffect?.trim() || 'Нет';
          const eico = ecs.minimapIcon ? `${ecs.minimapIcon.color} ${ecs.minimapIcon.shape}` : 'Нет';
          const esnd = ecs.alertSound && ecs.alertSound.volume > 0 ? `#${ecs.alertSound.id} (${ecs.alertSound.volume})` : 'Тихо';
          const patchExc = (patch: Partial<ExceptionalHighlightConfig>) => {
            const next = { ...exceptionalHighlight, ...patch };
            void saveGearSettings(
              draftGearTiers,
              onlySelectedTiers,
              selectedNormalBases,
              normalHighlight,
              magicHighlight,
              undefined,
              craftingHighlight,
              questHighlight,
              chanceHighlight,
              next
            );
          };

          return (
            <>
            <div className={`it-tier-card ${craftingHighlight.enabled ? 'is-on' : 'is-off'}`}>
              <div className="it-tier-card-top">
                <button
                  type="button"
                  className="it-tier-toggle"
                  onClick={() => patchCraft({ enabled: !craftingHighlight.enabled })}
                  title="Включить или полностью скрыть подсветку предметов для крафта"
                >
                  <span className="it-tier-check">{craftingHighlight.enabled ? <Check size={12} /> : null}</span>
                  <strong>Предметы для крафта (BaseDefencePercentile)</strong>
                  <span className="it-tier-sub">
                    {craftingHighlight.onlySelectedBases
                      ? `Только выбранные (${selectedNormalBases.length})`
                      : 'Все базы защиты'}
                  </span>
                </button>
                <button
                  type="button"
                  className="btn sm it-tier-style-btn"
                  onClick={() => setModalTarget({ kind: 'crafting' })}
                >
                  <Pencil size={11} />
                  Цвет / Стиль
                </button>
              </div>

              <button
                type="button"
                className="it-tier-preview-box"
                onClick={() => setModalTarget({ kind: 'crafting' })}
              >
                <span
                  className="it-tier-preview-pill"
                  style={{
                    fontSize: `${fontPx}px`,
                    color: rgbaCss(txt),
                    borderColor: rgbaCss(brd),
                    backgroundColor: rgbaCss(bg),
                    opacity: craftingHighlight.enabled ? 1 : 0.35,
                    textDecoration: craftingHighlight.enabled ? 'none' : 'line-through'
                  }}
                >
                  {craftingHighlight.onlySelectedBases && selectedNormalBases[0]
                    ? selectedNormalBases[0]
                    : 'Utzaal Cuirass'} (Craft {craftingHighlight.minDefencePercentile > 0 ? `${craftingHighlight.minDefencePercentile}%+` : 'Any'})
                </span>
              </button>

              <div className="it-tier-card-meta">
                <span>Луч: <strong>{beam}</strong></span>
                <span>Иконка: <strong>{ico}</strong></span>
                <span>Звук: <strong>{snd}</strong></span>
              </div>

              <div className="it-tier-card-bottom" style={{ flexWrap: 'wrap', gap: 12 }}>
                <label className="it-tier-ilvl" title="Минимальный ItemLevel для предметов для крафта">
                  <span>ilvl ≥</span>
                  <input
                    type="number"
                    min={0}
                    max={86}
                    value={craftingHighlight.minItemLevel}
                    onChange={(e) => {
                      const v = Math.max(0, Math.min(86, Number(e.target.value) || 0));
                      setCraftingHighlight((p) => ({ ...p, minItemLevel: v }));
                    }}
                    onBlur={(e) => {
                      const v = Math.max(0, Math.min(86, Number(e.target.value) || 0));
                      patchCraft({ minItemLevel: v });
                    }}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') e.currentTarget.blur();
                    }}
                  />
                </label>

                <label className="it-tier-ilvl" title="Минимальный базовый ролл защиты (0 = любой ролл, без условия BaseDefencePercentile)">
                  <span>Def ≥ %</span>
                  <input
                    type="number"
                    min={0}
                    max={100}
                    value={craftingHighlight.minDefencePercentile}
                    onChange={(e) => {
                      const v = Math.max(0, Math.min(100, Number(e.target.value) || 0));
                      setCraftingHighlight((p) => ({ ...p, minDefencePercentile: v }));
                    }}
                    onBlur={(e) => {
                      const v = Math.max(0, Math.min(100, Number(e.target.value) || 0));
                      patchCraft({ minDefencePercentile: v });
                    }}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') e.currentTarget.blur();
                    }}
                  />
                </label>

                <label
                  className="it-tier-good"
                  title="Если включено — применять подсветку крафта ТОЛЬКО к выбранным ниже базам; если выключено — работает независимо на всех базах защиты"
                >
                  <input
                    type="checkbox"
                    checked={craftingHighlight.onlySelectedBases}
                    onChange={(e) => patchCraft({ onlySelectedBases: e.target.checked })}
                  />
                  <span>Только выбранные базы</span>
                </label>
              </div>
            </div>

            <div className={`it-tier-card ${exceptionalHighlight.enabled ? 'is-on' : 'is-off'}`}>
              <div className="it-tier-card-top">
                <button
                  type="button"
                  className="it-tier-toggle"
                  onClick={() => patchExc({ enabled: !exceptionalHighlight.enabled })}
                  title="Включить или скрыть подсветку Exceptional предметов (3+ сокета / 2+ сокета / >20% качества)"
                >
                  <span className="it-tier-check">{exceptionalHighlight.enabled ? <Check size={12} /> : null}</span>
                  <strong>Exceptional предметы (Сокеты / Качество)</strong>
                </button>
                <button
                  type="button"
                  className="btn sm it-tier-style-btn"
                  onClick={() => setModalTarget({ kind: 'exceptional' })}
                >
                  <Pencil size={11} />
                  Цвет / Стиль
                </button>
              </div>

              <button
                type="button"
                className="it-tier-preview-box"
                onClick={() => setModalTarget({ kind: 'exceptional' })}
              >
                <span
                  className="it-tier-preview-pill"
                  style={{
                    fontSize: `${efontPx}px`,
                    color: rgbaCss(etxt),
                    borderColor: rgbaCss(ebrd),
                    backgroundColor: rgbaCss(ebg),
                    opacity: exceptionalHighlight.enabled ? 1 : 0.35,
                    textDecoration: exceptionalHighlight.enabled ? 'none' : 'line-through'
                  }}
                >
                  Exceptional (3S / 2S{exceptionalHighlight.minQuality > 0 ? ` / ${exceptionalHighlight.minQuality}%+` : ''})
                </span>
              </button>

              <div className="it-tier-card-meta">
                <span>Луч: <strong>{ebeam}</strong></span>
                <span>Иконка: <strong>{eico}</strong></span>
                <span>Звук: <strong>{esnd}</strong></span>
              </div>

              <div className="it-tier-card-bottom" style={{ flexWrap: 'wrap', gap: 10 }}>
                <label className="it-tier-ilvl" title="Минимальный ItemLevel (0 = любой уровень)">
                  <span>ilvl ≥</span>
                  <input
                    type="number"
                    min={0}
                    max={86}
                    value={exceptionalHighlight.minItemLevel}
                    onChange={(e) => {
                      const v = Math.max(0, Math.min(86, Number(e.target.value) || 0));
                      setExceptionalHighlight((p) => ({ ...p, minItemLevel: v }));
                    }}
                    onBlur={(e) => {
                      const v = Math.max(0, Math.min(86, Number(e.target.value) || 0));
                      patchExc({ minItemLevel: v });
                    }}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') e.currentTarget.blur();
                    }}
                  />
                </label>

                <label className="it-tier-ilvl" title="Минимальное качество в % (21 = Exceptional >20%, 0 = только сокеты)">
                  <span>Qual ≥ %</span>
                  <input
                    type="number"
                    min={0}
                    max={30}
                    value={exceptionalHighlight.minQuality}
                    onChange={(e) => {
                      const v = Math.max(0, Math.min(30, Number(e.target.value) || 0));
                      setExceptionalHighlight((p) => ({ ...p, minQuality: v }));
                    }}
                    onBlur={(e) => {
                      const v = Math.max(0, Math.min(30, Number(e.target.value) || 0));
                      patchExc({ minQuality: v });
                    }}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') e.currentTarget.blur();
                    }}
                  />
                </label>

                <label
                  className="it-tier-good"
                  title="Если включено — красить только Exceptional версии выбранных ниже баз"
                >
                  <input
                    type="checkbox"
                    checked={exceptionalHighlight.onlySelectedBases}
                    onChange={(e) => patchExc({ onlySelectedBases: e.target.checked })}
                  />
                  <span>Только выбранные базы</span>
                </label>
              </div>
            </div>
            </>
          );
        })()}
        </div>

        {/* Quest Items (Green + Green Beam) & Chance Bases (Red) Highlight Cards */}
        <div className="it-rarity-hl-grid" style={{ marginTop: 10 }}>
          {(() => {
            const qcs = questHighlight.customStyle;
            const qdef = DEFAULT_QUEST_HIGHLIGHT.customStyle;
            const qtxt = qcs.textColor ?? qdef.textColor!;
            const qbrd = qcs.borderColor ?? qdef.borderColor!;
            const qbg = qcs.backgroundColor ?? qdef.backgroundColor!;
            const qFont = Math.max(11, Math.min(16, Math.round((qcs.fontSize ?? 42) * 0.36)));
            const qBeam = qcs.playEffect?.trim() || 'Нет';
            const qIco = qcs.minimapIcon ? `${qcs.minimapIcon.color} ${qcs.minimapIcon.shape}` : 'Нет';
            const qSnd = qcs.alertSound && qcs.alertSound.volume > 0 ? `#${qcs.alertSound.id} (${qcs.alertSound.volume})` : 'Тихо';
            const patchQuest = (patch: Partial<QuestItemsHighlightConfig>) => {
              const next = { ...questHighlight, ...patch };
              void saveGearSettings(
                draftGearTiers,
                onlySelectedTiers,
                selectedNormalBases,
                normalHighlight,
                magicHighlight,
                undefined,
                craftingHighlight,
                next,
                chanceHighlight
              );
            };

            const ccs = chanceHighlight.customStyle;
            const cdef = DEFAULT_CHANCE_HIGHLIGHT.customStyle;
            const ctxt = ccs.textColor ?? cdef.textColor!;
            const cbrd = ccs.borderColor ?? cdef.borderColor!;
            const cbg = ccs.backgroundColor ?? cdef.backgroundColor!;
            const cFont = Math.max(11, Math.min(16, Math.round((ccs.fontSize ?? 42) * 0.36)));
            const cBeam = ccs.playEffect?.trim() || 'Нет';
            const cIco = ccs.minimapIcon ? `${ccs.minimapIcon.color} ${ccs.minimapIcon.shape}` : 'Нет';
            const cSnd = ccs.alertSound && ccs.alertSound.volume > 0 ? `#${ccs.alertSound.id} (${ccs.alertSound.volume})` : 'Тихо';
            const patchChance = (patch: Partial<ChanceBasesHighlightConfig>) => {
              const next = { ...chanceHighlight, ...patch };
              void saveGearSettings(
                draftGearTiers,
                onlySelectedTiers,
                selectedNormalBases,
                normalHighlight,
                magicHighlight,
                undefined,
                craftingHighlight,
                questHighlight,
                next
              );
            };

            return (
              <>
                <div className={`it-tier-card ${questHighlight.enabled ? 'is-on' : 'is-off'}`}>
                  <div className="it-tier-card-top">
                    <button
                      type="button"
                      className="it-tier-toggle"
                      onClick={() => patchQuest({ enabled: !questHighlight.enabled })}
                      title="Включить или скрыть подсветку квестовых предметов (по умолчанию зелёная с зелёным лучом)"
                    >
                      <span className="it-tier-check">{questHighlight.enabled ? <Check size={12} /> : null}</span>
                      <strong>Квестовые предметы (Quest Items)</strong>
                    </button>
                    <button
                      type="button"
                      className="btn sm it-tier-style-btn"
                      onClick={() => setModalTarget({ kind: 'quest' })}
                    >
                      <Pencil size={11} />
                      Цвет / Стиль
                    </button>
                  </div>

                  <button
                    type="button"
                    className="it-tier-preview-box"
                    onClick={() => setModalTarget({ kind: 'quest' })}
                  >
                    <span
                      className="it-tier-preview-pill"
                      style={{
                        fontSize: `${qFont}px`,
                        color: rgbaCss(qtxt),
                        borderColor: rgbaCss(qbrd),
                        backgroundColor: rgbaCss(qbg),
                        opacity: questHighlight.enabled ? 1 : 0.35,
                        textDecoration: questHighlight.enabled ? 'none' : 'line-through'
                      }}
                    >
                      Quest Item
                    </span>
                  </button>

                  <div className="it-tier-card-meta">
                    <span>Луч: <strong>{qBeam}</strong></span>
                    <span>Иконка: <strong>{qIco}</strong></span>
                    <span>Звук: <strong>{qSnd}</strong></span>
                  </div>

                  <div className="it-tier-card-bottom">
                    <span className="muted" style={{ fontSize: '0.73rem' }}>
                      {questHighlight.enabled
                        ? 'Всегда зелёным с лучом (даже в строгом режиме)'
                        : 'Осторожно: квестовые предметы скрыты'}
                    </span>
                  </div>
                </div>

                <div className={`it-tier-card ${chanceHighlight.enabled ? 'is-on' : 'is-off'}`}>
                  <div className="it-tier-card-top">
                    <button
                      type="button"
                      className="it-tier-toggle"
                      onClick={() => patchChance({ enabled: !chanceHighlight.enabled })}
                      title="Включить или скрыть подсветку баз под Orb of Chance (по умолчанию красная)"
                    >
                      <span className="it-tier-check">{chanceHighlight.enabled ? <Check size={12} /> : null}</span>
                      <strong>Базы под Orb of Chance (Красные)</strong>
                    </button>
                    <button
                      type="button"
                      className="btn sm it-tier-style-btn"
                      onClick={() => setModalTarget({ kind: 'chance' })}
                    >
                      <Pencil size={11} />
                      Цвет / Стиль
                    </button>
                  </div>

                  <button
                    type="button"
                    className="it-tier-preview-box"
                    onClick={() => setModalTarget({ kind: 'chance' })}
                  >
                    <span
                      className="it-tier-preview-pill"
                      style={{
                        fontSize: `${cFont}px`,
                        color: rgbaCss(ctxt),
                        borderColor: rgbaCss(cbrd),
                        backgroundColor: rgbaCss(cbg),
                        opacity: chanceHighlight.enabled ? 1 : 0.35,
                        textDecoration: chanceHighlight.enabled ? 'none' : 'line-through'
                      }}
                    >
                      Chance Base (Normal)
                    </span>
                  </button>

                  <div className="it-tier-card-meta">
                    <span>Луч: <strong>{cBeam}</strong></span>
                    <span>Иконка: <strong>{cIco}</strong></span>
                    <span>Звук: <strong>{cSnd}</strong></span>
                  </div>

                  <div className="it-tier-card-bottom" style={{ flexWrap: 'wrap', gap: 10 }}>
                    <label className="it-tier-ilvl" title="Минимальная цена уника в Divine (0 = ВСЕ базы, в которые можно кинуть Orb of Chance)">
                      <span>от Div ≥</span>
                      <input
                        type="number"
                        min={0}
                        max={1000}
                        step={0.1}
                        value={chanceHighlight.minUniqueDivine}
                        onChange={(e) => {
                          const v = Math.max(0, Number(e.target.value) || 0);
                          setChanceHighlight((p) => ({ ...p, minUniqueDivine: v }));
                        }}
                        onBlur={(e) => {
                          const v = Math.max(0, Number(e.target.value) || 0);
                          patchChance({ minUniqueDivine: v });
                        }}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') e.currentTarget.blur();
                        }}
                      />
                    </label>

                    <label
                      className="it-tier-good"
                      title="Если включено — красить только те chanceable базы, которые есть в выбранном списке ниже"
                    >
                      <input
                        type="checkbox"
                        checked={chanceHighlight.onlySelectedBases}
                        onChange={(e) => patchChance({ onlySelectedBases: e.target.checked })}
                      />
                      <span>Только выбранные базы</span>
                    </label>
                  </div>
                </div>
              </>
            );
          })()}
        </div>

        {/* Selected Normal & Magic Bases Picker (3 columns with icons + independent Normal/Magic style cards) */}
        <div className="it-normal-section">
          <div className="it-normal-head-row">
            <button
              type="button"
              className="it-normal-header"
              onClick={() => setNormalPickerOpen((v) => !v)}
            >
              <ChevronRight size={14} style={{ transform: normalPickerOpen ? 'rotate(90deg)' : 'none', transition: 'transform 0.14s' }} />
              <span>Выбранные базы для подсветки (Normal и Magic)</span>
              <span className="it-normal-badge tabular">{selectedNormalBases.length}</span>
            </button>
            {selectedNormalBases.length > 0 && (
              <button
                type="button"
                className="btn sm"
                onClick={() => void saveGearSettings(draftGearTiers, onlySelectedTiers, [])}
              >
                Очистить ({selectedNormalBases.length})
              </button>
            )}
          </div>

          {/* Independent Normal & Magic Style/Level Editor Cards */}
          <div className="it-rarity-hl-grid">
            {([
              ['normal', 'Обычные базы (Normal)', normalHighlight, DEFAULT_NORMAL_HIGHLIGHT],
              ['magic', 'Волшебные базы (Magic / Синие)', magicHighlight, DEFAULT_MAGIC_HIGHLIGHT]
            ] as const).map(([key, title, hl, def]) => {
              const cs = hl.customStyle;
              const txt = cs.textColor ?? def.customStyle.textColor!;
              const brd = cs.borderColor ?? def.customStyle.borderColor!;
              const bg = cs.backgroundColor ?? def.customStyle.backgroundColor!;
              const fontPx = Math.max(11, Math.min(16, Math.round((cs.fontSize ?? 38) * 0.36)));
              const beam = cs.playEffect?.trim() || 'Нет';
              const ico = cs.minimapIcon ? `${cs.minimapIcon.color} ${cs.minimapIcon.shape}` : 'Нет';
              const snd = cs.alertSound && cs.alertSound.volume > 0 ? `#${cs.alertSound.id} (${cs.alertSound.volume})` : 'Тихо';

              const patchHl = (patch: Partial<SelectedBaseHighlightConfig>) => {
                const next = { ...hl, ...patch };
                if (key === 'normal') {
                  void saveGearSettings(draftGearTiers, onlySelectedTiers, selectedNormalBases, next, magicHighlight);
                } else {
                  void saveGearSettings(draftGearTiers, onlySelectedTiers, selectedNormalBases, normalHighlight, next);
                }
              };

              return (
                <div key={key} className={`it-tier-card ${hl.enabled ? 'is-on' : 'is-off'} ${key === 'magic' ? 'is-magic' : ''}`}>
                  <div className="it-tier-card-top">
                    <button
                      type="button"
                      className="it-tier-toggle"
                      onClick={() => patchHl({ enabled: !hl.enabled })}
                    >
                      <span className="it-tier-check">{hl.enabled ? <Check size={12} /> : null}</span>
                      <strong>{title}</strong>
                    </button>
                    <button
                      type="button"
                      className="btn sm it-tier-style-btn"
                      onClick={() => setModalTarget({ kind: 'baseRarity', rarity: key })}
                    >
                      <Pencil size={11} />
                      Цвет / Стиль
                    </button>
                  </div>

                  <button
                    type="button"
                    className="it-tier-preview-box"
                    onClick={() => setModalTarget({ kind: 'baseRarity', rarity: key })}
                  >
                    <span
                      className="it-tier-preview-pill"
                      style={{
                        fontSize: `${fontPx}px`,
                        color: rgbaCss(txt),
                        borderColor: rgbaCss(brd),
                        backgroundColor: rgbaCss(bg),
                        opacity: hl.enabled ? 1 : 0.35,
                        textDecoration: hl.enabled ? 'none' : 'line-through'
                      }}
                    >
                      {selectedNormalBases[0] ?? 'Selected Base'} ({key === 'normal' ? 'Normal' : 'Magic'})
                    </span>
                  </button>

                  <div className="it-tier-card-meta">
                    <span>Луч: <strong>{beam}</strong></span>
                    <span>Иконка: <strong>{ico}</strong></span>
                    <span>Звук: <strong>{snd}</strong></span>
                  </div>

                  <div className="it-tier-card-bottom" style={{ flexWrap: 'wrap', gap: 10 }}>
                    <label className="it-tier-ilvl">
                      <span>ilvl ≥</span>
                      <input
                        type="number"
                        min={0}
                        max={86}
                        value={hl.minItemLevel}
                        onChange={(e) => {
                          const v = Math.max(0, Math.min(86, Number(e.target.value) || 0));
                          if (key === 'normal') setNormalHighlight((p) => ({ ...p, minItemLevel: v }));
                          else setMagicHighlight((p) => ({ ...p, minItemLevel: v }));
                        }}
                        onBlur={(e) => {
                          const v = Math.max(0, Math.min(86, Number(e.target.value) || 0));
                          const next = { ...hl, minItemLevel: v };
                          if (key === 'normal') {
                            void saveGearSettings(draftGearTiers, onlySelectedTiers, selectedNormalBases, next, magicHighlight);
                          } else {
                            void saveGearSettings(draftGearTiers, onlySelectedTiers, selectedNormalBases, normalHighlight, next);
                          }
                        }}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            e.currentTarget.blur();
                          }
                        }}
                      />
                    </label>
                    <label
                      className="it-tier-good"
                      title="Если включено — применять ТОЛЬКО к выбранным ниже базам; если выключено — ко всем предметам этой редкости независимо от списка баз"
                    >
                      <input
                        type="checkbox"
                        checked={hl.onlySelectedBases ?? true}
                        onChange={(e) => patchHl({ onlySelectedBases: e.target.checked })}
                      />
                      <span>Только выбранные базы</span>
                    </label>
                    <span className="muted" style={{ fontSize: '0.73rem' }}>
                      {(hl.onlySelectedBases ?? true)
                        ? `Только из ${selectedNormalBases.length}`
                        : 'Все базы'}
                      {hl.minItemLevel > 0 ? ` · ${hl.minItemLevel}+` : ''}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>

          {selectedNormalBases.length > 0 && !onlySelectedTiers && (
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: 10,
                flexWrap: 'wrap',
                marginTop: 8,
                padding: '8px 12px',
                borderRadius: 8,
                border: '1px solid rgba(245, 158, 11, 0.45)',
                background: 'rgba(120, 53, 15, 0.25)',
                fontSize: '0.8rem',
                color: '#fde68a'
              }}
            >
              <span>
                Сейчас режим «Только выбранные тиры» <strong>выключен</strong> — кроме твоих {selectedNormalBases.length} баз подсвечивается и остальной шмот.
              </span>
              <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                <button
                  type="button"
                  className="btn sm"
                  disabled={busy}
                  onClick={() => void saveGearSettings(draftGearTiers, true, selectedNormalBases)}
                >
                  Скрыть остальной шмот
                </button>
                <button
                  type="button"
                  className="btn primary sm"
                  disabled={busy}
                  onClick={() => applyGearTierPreset([])}
                >
                  Только эти {selectedNormalBases.length} баз (скрыть T5–T2)
                </button>
              </div>
            </div>
          )}

          {selectedNormalBases.length > 0 && onlySelectedTiers && (
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: 10,
                flexWrap: 'wrap',
                marginTop: 8,
                padding: '7px 12px',
                borderRadius: 8,
                border: '1px solid rgba(34, 197, 94, 0.35)',
                background: 'rgba(20, 83, 45, 0.2)',
                fontSize: '0.78rem',
                color: '#bbf7d0'
              }}
            >
              <span>
                Строгий режим включён: подсвечиваются <strong>только выбранные {selectedNormalBases.length} баз</strong>
                {draftGearTiers.some((t) => t.action === 'Show')
                  ? ` + отмеченные тиры (${draftGearTiers.filter((t) => t.action === 'Show').map((t) => t.id).join(', ')}).`
                  : ' (все тиры T5–T2 скрыты).'}
              </span>
              {draftGearTiers.some((t) => t.action === 'Show') && (
                <button
                  type="button"
                  className="btn sm"
                  disabled={busy}
                  onClick={() => applyGearTierPreset([])}
                >
                  Скрыть и T5–T2
                </button>
              )}
            </div>
          )}

          {selectedNormalBases.length > 0 && (
            <div className="it-selected-chips">
              {selectedNormalBases.map((base) => (
                <button
                  key={base}
                  type="button"
                  className="it-base-chip selected"
                  onClick={() => toggleNormalBase(base)}
                  title="Нажми, чтобы убрать базу"
                >
                  <NormalBaseIcon subtype={base} size={14} />
                  <span>{base}</span>
                  <X size={11} />
                </button>
              ))}
            </div>
          )}

          {normalPickerOpen && (
            <div className="it-normal-picker">
              <div className="it-normal-toolbar">
                <div className="tl-search-wrap" style={{ flex: '1 1 260px' }}>
                  <Search size={13} className="tl-search-icon" />
                  <input
                    type="text"
                    className="tl-search"
                    placeholder="Поиск базы (на русском или английском)..."
                    value={normalSearch}
                    onChange={(e) => setNormalSearch(e.target.value)}
                  />
                  {normalSearch && (
                    <button type="button" className="tl-search-clear" onClick={() => setNormalSearch('')}>
                      <X size={13} />
                    </button>
                  )}
                </div>
                <label className="it-only-toggle">
                  <input
                    type="checkbox"
                    checked={onlySelectedBasesView}
                    onChange={(e) => setOnlySelectedBasesView(e.target.checked)}
                  />
                  <span>Только выбранные ({selectedNormalBases.length})</span>
                </label>
              </div>

              {/* 3-Column List with Icons: Weapon / Armour / Jewellery */}
              <div className="it-bases-3col">
                {([
                  ['weapon', 'Оружие (Weapon)', baseColumns.weapon],
                  ['armour', 'Броня (Armour)', baseColumns.armour],
                  ['accessory', 'Бижутерия (Jewellery)', baseColumns.accessory]
                ] as const).map(([colKey, colTitle, rows]) => (
                  <div key={colKey} className="it-base-col">
                    <div className="it-base-col-head">
                      <span>{colTitle}</span>
                      <span className="it-base-col-count tabular">{rows.length}</span>
                    </div>
                    <div className="it-base-col-list">
                      {rows.length === 0 ? (
                        <div className="it-base-col-empty">
                          {normalCatalog.length === 0 ? 'Загрузка...' : 'Пусто'}
                        </div>
                      ) : (
                        rows.map((row) => {
                          const isSelected = selectedNormalBases.some(
                            (b) => b.toLowerCase() === row.baseType.toLowerCase()
                          );
                          return (
                            <button
                              key={row.baseType}
                              type="button"
                              className={`it-base-row ${isSelected ? 'selected' : ''}`}
                              onClick={() => toggleNormalBase(row.baseType)}
                            >
                              <span className="it-base-row-icon">
                                <NormalBaseIcon subtype={row.baseType} size={18} />
                              </span>
                              <span className="it-base-row-text">
                                <span className="it-base-row-en">{row.baseType}</span>
                                {row.ruName && row.ruName !== row.baseType && (
                                  <span className="it-base-row-ru">{row.ruName}</span>
                                )}
                              </span>
                              <span className="it-base-row-check">
                                {isSelected && <Check size={13} />}
                              </span>
                            </button>
                          );
                        })
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* 6-Column Items Board */}
      <div className="it-board">
        {COL_ORDER.map((colKey) => {
          const meta = COL_META[colKey];
          const sections = columns[colKey];
          const savedCol = colStyles[colKey];
          const isHiddenCol = Boolean(savedCol?.hidden);
          const colTextColor = savedCol?.customStyle.textColor
            ? rgbaCss(savedCol.customStyle.textColor)
            : undefined;

          return (
            <section key={colKey} className="tl-col">
              <button
                type="button"
                className="tl-col-header"
                style={{
                  background: meta.headerBg,
                  borderBottomColor: meta.borderHex
                }}
                onClick={() => {
                  setHeaderPreview(null);
                  setModalTarget({ kind: 'col', colKey });
                }}
                onMouseEnter={(e) => {
                  const cs = savedCol?.customStyle;
                  const sample = sections[0]?.items[0]?.label ?? (colKey === 'S' ? 'Excellent Exceptional' : 'Rare, T5');
                  setHeaderPreview({
                    rect: e.currentTarget.getBoundingClientRect(),
                    style: {
                      label: sample,
                      hidden: isHiddenCol,
                      fontSize: cs?.fontSize ?? meta.defaultStyle.fontSize,
                      textColor: cs?.textColor ?? meta.defaultStyle.textColor,
                      borderColor: cs?.borderColor ?? meta.defaultStyle.borderColor,
                      backgroundColor: cs?.backgroundColor ?? meta.defaultStyle.backgroundColor,
                      playEffect: cs?.playEffect !== undefined ? cs.playEffect : meta.defaultStyle.playEffect
                    }
                  });
                }}
                onMouseLeave={() => setHeaderPreview(null)}
                title={`Изменить стиль ${meta.label.toUpperCase()}`}
              >
                <span className="tl-col-title">
                  {meta.label}
                  {meta.isEye ? (
                    <Eye size={13} style={{ color: '#e2e8f0' }} />
                  ) : (
                    <span
                      className="ut-diamond"
                      style={{
                        backgroundColor: meta.dotHex,
                        boxShadow: `0 0 8px ${meta.dotHex}`
                      }}
                    />
                  )}
                </span>
                <Pencil size={11} className="tl-edit-hint" />
              </button>

              <div className="tl-col-body">
                {sections.length === 0 ? (
                  <div className="tl-empty">Пусто</div>
                ) : (
                  sections.map((sec) => (
                    <div key={sec.section} className="ut-cat-block">
                      <div className="ut-cat-title">{sec.section}</div>
                      <div className="it-items-list">
                        {sec.items.map((entry) => (
                          <div
                            key={entry.id}
                            className={`it-item tl-item-readonly rarity-${entry.rarityColor} ${isHiddenCol ? 'is-hidden' : ''}`}
                          >
                            <span
                              className="it-item-label"
                              style={colTextColor ? { color: colTextColor } : undefined}
                            >
                              {entry.label}
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>
                  ))
                )}
              </div>
            </section>
          );
        })}
      </div>

      {/* Tier Header Live Drop Preview */}
      {headerPreview && (
        <TierHeaderPreview style={headerPreview.style} anchorRect={headerPreview.rect} />
      )}

      {/* Change Style Modal */}
      {modalTarget && modalProps && (
        <StyleEditorModal
          open
          targetName={modalProps.targetName}
          targetKind="tier"
          previewLabel={modalProps.previewLabel}
          subtitle={modalProps.subtitle}
          initialHidden={modalProps.initialHidden}
          initialStyle={modalProps.initialStyle}
          initialOverrideFlags={modalProps.initialOverrideFlags}
          hasCustomOverride={modalProps.hasCustomOverride}
          presets={config.filter.stylePresets ?? []}
          busy={busy}
          onClose={() => setModalTarget(null)}
          onApply={handleApplyModal}
          onReset={modalProps.hasCustomOverride ? handleResetModal : undefined}
          onSavePreset={async (preset) => {
            await onSavePresets(upsertStylePreset(config.filter.stylePresets ?? [], preset));
          }}
        />
      )}
      {/* Top Bases Viewer / Editor Modal */}
      <TopBasesModal
        open={topBasesModalOpen}
        baseLists={config.filter.baseLists ?? {}}
        gearTiers={draftGearTiers}
        catalog={normalCatalog}
        busy={busy}
        onClose={() => setTopBasesModalOpen(false)}
        onSave={async (next: CustomBaseLists) => {
          await onSaveConfig({
            filter: {
              ...config.filter,
              baseLists: next
            }
          });
        }}
      />
    </div>
  );
};
