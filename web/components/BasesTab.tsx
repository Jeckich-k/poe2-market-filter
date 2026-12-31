import React, { useEffect, useState } from 'react';
import { Save } from 'lucide-react';
import { runtime } from '../services/runtime';
import type {
  CustomBaseLists,
  GearRulesSettings,
  ItemLanguage,
  ItemOverrideRule,
  PublicAppConfig,
  StylePreset
} from '../types';
import { GearAndBasesEditor } from './GearAndBasesEditor';
import { SlotRulesPanel } from './SlotRulesPanel';

interface Props {
  config: PublicAppConfig;
  itemLang: ItemLanguage;
  busy: boolean;
  onSaveConfig: (patch: Record<string, unknown>) => Promise<void>;
  onGenerateFilter: () => Promise<void>;
  onSaveItemRule: (rule: ItemOverrideRule, remove?: boolean, applyNow?: boolean) => Promise<void>;
  onSavePresets: (presets: StylePreset[]) => Promise<void>;
  onOpenMarketBases: () => void;
}

const DEFAULT_GEAR_RULES: GearRulesSettings = {
  minGearItemLevel: 75,
  hideBelowItemLevel: true,
  minNormalItemLevel: 81,
  showAllNormal: false,
  minMagicItemLevel: 81,
  showAllMagic: false,
  minRareItemLevel: 75,
  minRareTierHighlight: 4,
  showAllRares: false,
  showMagicRareRings: true,
  minMagicRareRingIlvl: 75,
  minTopCraftingBaseIlvl: 84,
  minJewelleryCraftIlvl: 75,
  minBreachRingIlvl: 75,
  minSocketGearIlvl: 75,
  minQualityPercent: 20,
  minQualityIlvl: 75,
  showFlasks: true,
  minFlaskIlvl: 75,
  minTrialIlvl: 75,
  showChanceBases: true,
  chanceBeltBases: ['Heavy Belt', 'Utility Belt']
};

export const BasesTab: React.FC<Props> = ({
  config,
  itemLang,
  busy,
  onSaveConfig,
  onGenerateFilter,
  onSaveItemRule,
  onSavePresets,
  onOpenMarketBases
}) => {
  const [gearRules, setGearRules] = useState<GearRulesSettings>({
    ...DEFAULT_GEAR_RULES,
    ...(config.filter.gearRules ?? {})
  });
  const [baseLists, setBaseLists] = useState<CustomBaseLists>(config.filter.baseLists ?? {});
  const [catalogBases, setCatalogBases] = useState<string[]>([]);
  const [ruBaseNames, setRuBaseNames] = useState<Record<string, string>>({});

  useEffect(() => {
    setGearRules({
      ...DEFAULT_GEAR_RULES,
      ...(config.filter.gearRules ?? {})
    });
    setBaseLists(config.filter.baseLists ?? {});
  }, [config]);

  useEffect(() => {
    void runtime
      .getCatalogBases()
      .then((d) => {
        setCatalogBases(d.bases ?? []);
        setRuBaseNames(d.ruNames ?? {});
      })
      .catch(() => {});
  }, []);

  const handleSaveAndGenerate = async () => {
    await onSaveConfig({
      filter: {
        ...config.filter,
        gearRules,
        baseLists
      }
    });
    await onGenerateFilter();
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
      <div className="card-subtle" style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 10, padding: '10px 14px' }}>
        <div>
          <strong style={{ fontSize: '0.94rem' }}>Список баз предметов и настройки экипировки</strong>
          <div className="muted" style={{ fontSize: '0.8rem' }}>
            Здесь можно включать/отключать базы (кольца, амулеты, пояса, оружие, броня), добавлять свои,
            менять пороги ItemLevel, качество, сокеты, флаконы, шанс-базы и индивидуальный стиль каждой базы.
          </div>
        </div>
        <div className="row-actions">
          <button type="button" className="btn sm" onClick={onOpenMarketBases}>
            Каталог всех баз (с ценами)
          </button>
          <button type="button" className="btn primary sm" disabled={busy} onClick={() => void handleSaveAndGenerate()}>
            <Save size={14} />
            Сохранить и записать .filter
          </button>
        </div>
      </div>

      <SlotRulesPanel
        slotRules={gearRules.slotRules ?? {}}
        defaultIlvl={gearRules.minGearItemLevel}
        busy={busy}
        onChangeSlotRules={(next, autoApply) => {
          const nextGear = { ...gearRules, slotRules: next };
          setGearRules(nextGear);
          if (autoApply) {
            void onSaveConfig({
              filter: {
                ...config.filter,
                gearRules: nextGear,
                baseLists
              }
            }).then(() => onGenerateFilter());
          }
        }}
        onSaveAndGenerate={handleSaveAndGenerate}
      />

      <GearAndBasesEditor
        gearRules={gearRules}
        baseLists={baseLists}
        itemRules={config.filter.itemRules ?? {}}
        stylePresets={config.filter.stylePresets ?? []}
        catalogBases={catalogBases}
        ruBaseNames={ruBaseNames}
        itemLang={itemLang}
        busy={busy}
        onChangeGearRules={(patch) => setGearRules((prev) => ({ ...prev, ...patch }))}
        onChangeBaseLists={setBaseLists}
        onSaveItemRule={onSaveItemRule}
        onSavePresets={onSavePresets}
        onSaveAndGenerate={handleSaveAndGenerate}
      />
    </div>
  );
};
