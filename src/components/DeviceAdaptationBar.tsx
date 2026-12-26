import React from 'react';
import { LayoutGroup, motion } from 'motion/react';
import { Gamepad2, MessageSquare, Heart, Shuffle } from 'lucide-react';
import { DeviceAdaptationInfo } from '../hooks/useDeviceAdaptation';
import { snappySpring, gentleSpring } from '../utils/animations';

interface DeviceAdaptationBarProps {
  deviceInfo: DeviceAdaptationInfo;
  currentTab: 'games' | 'chat';
  onTabChange: (tab: 'games' | 'chat') => void;
  favoritesCount: number;
  showFavoritesOnly: boolean;
  onToggleFavoritesOnly: () => void;
  onRandomGame: () => void;
  onlineCount?: number;
  isConnected?: boolean;
}

export const DeviceAdaptationBar: React.FC<DeviceAdaptationBarProps> = ({
  deviceInfo,
  currentTab,
  onTabChange,
  favoritesCount,
  showFavoritesOnly,
  onToggleFavoritesOnly,
  onRandomGame,
  onlineCount = 0,
  isConnected = false,
}) => {
  const { isMobile } = deviceInfo;

  if (!isMobile) return null;

  const activeKey =
    currentTab === 'chat'
      ? 'chat'
      : showFavoritesOnly
      ? 'saved'
      : 'games';

  const items = [
    {
      id: 'games',
      label: 'Games',
      icon: Gamepad2,
      active: activeKey === 'games',
      count: 0,
      onClick: () => onTabChange('games'),
    },
    {
      id: 'chat',
      label: 'Chat',
      icon: MessageSquare,
      active: activeKey === 'chat',
      count: onlineCount,
      offline: onlineCount > 0 && !isConnected,
      onClick: () => onTabChange('chat'),
    },
    {
      id: 'saved',
      label: 'Saved',
      icon: Heart,
      active: activeKey === 'saved',
      count: favoritesCount,
      filled: showFavoritesOnly,
      onClick: () => {
        if (currentTab !== 'games') onTabChange('games');
        onToggleFavoritesOnly();
      },
    },
    {
      id: 'random',
      label: 'Shuffle',
      icon: Shuffle,
      active: false,
      count: 0,
      onClick: () => {
        if (currentTab !== 'games') onTabChange('games');
        onRandomGame();
      },
    },
  ];

  return (
    <motion.nav
      aria-label="Mobile Navigation"
      initial={{ y: 24, opacity: 0 }}
      animate={{ y: 0, opacity: 1 }}
      transition={gentleSpring}
      className="fixed bottom-0 inset-x-0 z-40 frost-bar border-t border-slate-200/80 dark:border-white/[0.07] px-2 pt-1.5 pb-[max(0.5rem,env(safe-area-inset-bottom))]"
    >
      <LayoutGroup id="mobile-bottom-nav">
        <div className="flex items-center justify-around gap-1">
          {items.map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.id}
                type="button"
                onClick={item.onClick}
                aria-current={item.active ? 'page' : undefined}
                className={`press relative flex-1 flex flex-col items-center justify-center gap-0.5 py-1.5 px-2 rounded-xl cursor-pointer touch-manipulation transition-colors duration-150 ${
                  item.active
                    ? 'text-slate-950 dark:text-white'
                    : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                {item.active && (
                  <motion.span
                    layoutId="mobile-bottom-nav-active"
                    transition={snappySpring}
                    className="pointer-events-none absolute inset-x-2 inset-y-0 rounded-xl bg-slate-900/[0.06] dark:bg-white/[0.09]"
                  />
                )}
                <div className="relative z-10">
                  <Icon
                    className={`w-[19px] h-[19px] ${
                      item.active ? 'text-[var(--brand-blue)]' : ''
                    } ${item.filled ? 'fill-current' : ''}`}
                  />
                  {item.count > 0 && (
                    <span
                      className={`absolute -top-1 -right-2.5 text-[10px] font-semibold tabular-nums leading-none ${
                        item.offline ? 'text-rose-500' : 'text-[var(--brand-blue)]'
                      }`}
                    >
                      {item.count}
                    </span>
                  )}
                </div>
                <span className="relative z-10 text-[11px] font-medium leading-tight">
                  {item.label}
                </span>
              </button>
            );
          })}
        </div>
      </LayoutGroup>
    </motion.nav>
  );
};
