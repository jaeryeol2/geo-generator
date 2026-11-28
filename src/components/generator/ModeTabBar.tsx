'use client';

import { CompassIcon, RefreshCwIcon } from '@/components/ui/icons';
import { getEngineTabStyle } from '@/lib/diagnostic/diagnostic-helpers';
import { GeneratorMode } from '@/types/product';

interface ModeTabBarProps {
  activeMode: GeneratorMode;
  onModeChange: (mode: GeneratorMode) => void;
}

const MODE_TABS: ReadonlyArray<{
  id: GeneratorMode;
  name: string;
  icon: typeof CompassIcon;
}> = [
  { id: 'diagnose', name: '진단 + 제작 (신규프로젝트)', icon: CompassIcon },
  { id: 'optimize', name: '제작만 (운영용)', icon: RefreshCwIcon },
];

export function ModeTabBar({
  activeMode,
  onModeChange,
}: Readonly<ModeTabBarProps>) {
  return (
    <div className="bg-white dark:bg-zinc-900 p-2 rounded-apple-lg border border-zinc-200 dark:border-zinc-800 flex items-center gap-1.5">
      {MODE_TABS.map((tab) => {
        const isActive = activeMode === tab.id;
        const Icon = tab.icon;
        return (
          <button
            key={tab.id}
            type="button"
            onClick={() => onModeChange(tab.id)}
            className={`flex items-center gap-2 px-4 py-2 rounded-pill text-sm font-bold transition-all active:scale-95 ${getEngineTabStyle(
              true,
              isActive,
            )}`}
          >
            <Icon size={16} className="shrink-0" />
            <span>{tab.name}</span>
          </button>
        );
      })}
    </div>
  );
}
