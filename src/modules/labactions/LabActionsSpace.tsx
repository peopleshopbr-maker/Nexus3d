import React, { useState, useMemo } from 'react';
import { Box, Layers, Film, Download } from 'lucide-react';
import { Tabs } from '../../components/ui';
import { useI18n } from '../../i18n/I18nContext';

type LabSubTabId = 'model' | 'action' | 'adjust' | 'export';

interface LabSubTab {
  id: LabSubTabId;
  label: string;
  icon: React.ReactNode;
}

const LAB_SUB_TABS: LabSubTab[] = [
  { id: 'model', label: 'Modelo', icon: <Box className="w-3.5 h-3.5" /> },
  { id: 'action', label: 'Ação', icon: <Film className="w-3.5 h-3.5" /> },
  { id: 'adjust', label: 'Ajuste', icon: <Layers className="w-3.5 h-3.5" /> },
  { id: 'export', label: 'Exportar', icon: <Download className="w-3.5 h-3.5" /> },
];

export const LabActionsSpace: React.FC = () => {
  const { t } = useI18n();
  const [activeSubTab, setActiveSubTab] = useState<LabSubTabId>('model');

  const subTabs = useMemo(() => LAB_SUB_TABS.map(({ id, label }) => ({
    id,
    label: t(`lab.tab.${id}` as any) || label,
  })), [t]);

  const renderSubTabContent = () => {
    switch (activeSubTab) {
      case 'model':
        return <LabModelTab />;
      case 'action':
        return <LabActionTab />;
      case 'adjust':
        return <LabAdjustTab />;
      case 'export':
        return <LabExportTab />;
    }
  };

  return (
    <div className="flex flex-col h-full min-h-0 bg-[#0C0F14]">
      <div className="flex items-center gap-1 px-3 h-9 shrink-0 border-b border-[#263140] bg-[#10151E]">
        <Tabs
          items={subTabs}
          active={activeSubTab}
          onChange={setActiveSubTab}
          className="flex-1"
        />
      </div>
      <div className="flex-1 min-h-0 overflow-hidden">
        {renderSubTabContent()}
      </div>
    </div>
  );
};

const LabModelTab: React.FC = () => (
  <div className="flex h-full min-h-0 p-3 gap-3 text-[#8793A4]">
    <div className="flex-1 flex items-center justify-center">
      <span>Lab Model Tab — Character, Props, MoGraph, Import</span>
    </div>
  </div>
);

const LabActionTab: React.FC = () => (
  <div className="flex h-full min-h-0 p-3 gap-3 text-[#8793A4]">
    <div className="flex-1 flex items-center justify-center">
      <span>Lab Action Tab — Animation Clips, NLA Strips, Retarget</span>
    </div>
  </div>
);

const LabAdjustTab: React.FC = () => (
  <div className="flex h-full min-h-0 p-3 gap-3 text-[#8793A4]">
    <div className="flex-1 flex items-center justify-center">
      <span>Lab Adjust Tab — Pose Editor, Foot Lock, IK, Masks</span>
    </div>
  </div>
);

const LabExportTab: React.FC = () => (
  <div className="flex h-full min-h-0 p-3 gap-3 text-[#8793A4]">
    <div className="flex-1 flex items-center justify-center">
      <span>Lab Export Tab — GLB/FBX/Studio ZIP, Validation, Blender 5.3+</span>
    </div>
  </div>
);
