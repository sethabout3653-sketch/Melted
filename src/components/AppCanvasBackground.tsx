import React from 'react';
import { ThemeConfig, BG_GRADIENT_PRESETS } from '../hooks/useThemeConfig';

interface AppCanvasBackgroundProps {
  themeConfig: ThemeConfig;
  isDark: boolean;
}

/**
 * Magic UI-style ambient backdrop: subtle glacial aurora mesh + crisp micro dot grid
 * so frosted glass bars, docks, and cards have visible luminous depth behind them.
 */
const AmbientGridAndGlow: React.FC<{ isDark: boolean }> = ({ isDark }) => {
  const isPerfLite =
    typeof document !== 'undefined' && document.documentElement.classList.contains('perf-lite');

  return (
    <div aria-hidden="true" className="absolute inset-0 pointer-events-none overflow-hidden [contain:strict]">
      {/* Subtle architectural dot pattern masked smoothly toward edges */}
      <div
        className="absolute inset-0 pointer-events-none"
        style={{
          backgroundImage: isDark
            ? 'radial-gradient(rgba(255, 255, 255, 0.068) 1px, transparent 1px)'
            : 'radial-gradient(rgba(15, 23, 42, 0.07) 1px, transparent 1px)',
          backgroundSize: '28px 28px',
          maskImage: 'radial-gradient(ellipse 85% 75% at 50% 22%, #000 32%, transparent 100%)',
          WebkitMaskImage: 'radial-gradient(ellipse 85% 75% at 50% 22%, #000 32%, transparent 100%)',
        }}
      />

      {/* Zero-blur multi-stop aurora mesh (pure radial gradients — zero GPU blur cost) */}
      {!isPerfLite && (
        <div
          className="absolute inset-0 pointer-events-none"
          style={{
            background: isDark
              ? `radial-gradient(ellipse 56% 42% at 16% -4%, color-mix(in srgb, var(--brand-blue) 22%, transparent) 0%, color-mix(in srgb, var(--brand-blue) 7%, transparent) 44%, transparent 74%),
                 radial-gradient(ellipse 46% 36% at 86% 6%, rgba(99, 102, 241, 0.14) 0%, rgba(99, 102, 241, 0.04) 45%, transparent 72%),
                 radial-gradient(ellipse 58% 34% at 50% 104%, color-mix(in srgb, var(--brand-blue) 12%, transparent) 0%, transparent 70%)`
              : `radial-gradient(ellipse 58% 42% at 14% -4%, color-mix(in srgb, var(--brand-blue) 14%, transparent) 0%, color-mix(in srgb, var(--brand-blue) 4%, transparent) 46%, transparent 74%),
                 radial-gradient(ellipse 46% 36% at 88% 8%, rgba(14, 165, 233, 0.10) 0%, transparent 72%),
                 radial-gradient(ellipse 58% 34% at 52% 104%, color-mix(in srgb, var(--brand-blue) 8%, transparent) 0%, transparent 72%)`,
          }}
        />
      )}

      {/* Layered Frosted glass geometric panes & ice crystal silhouettes behind UI */}
      {!isPerfLite && (
        <>
          {/* Upper-left tilted frosted glass facet */}
          <div
            className="absolute -top-24 -left-16 w-[420px] h-[420px] rounded-[64px] rotate-[18deg] border transition-colors duration-300"
            style={{
              background: isDark
                ? 'linear-gradient(135deg, rgba(255,255,255,0.032) 0%, color-mix(in srgb, var(--brand-blue) 8%, transparent) 45%, transparent 100%)'
                : 'linear-gradient(135deg, rgba(255,255,255,0.55) 0%, color-mix(in srgb, var(--brand-blue) 7%, transparent) 50%, transparent 100%)',
              borderColor: isDark ? 'rgba(255, 255, 255, 0.05)' : 'rgba(15, 23, 42, 0.05)',
            }}
          />

          {/* Upper-right translucent frost prism */}
          <div
            className="absolute top-[10%] -right-24 w-[380px] h-[380px] rounded-[72px] -rotate-[14deg] border transition-colors duration-300"
            style={{
              background: isDark
                ? 'linear-gradient(225deg, color-mix(in srgb, var(--brand-blue) 10%, transparent) 0%, rgba(255,255,255,0.02) 48%, transparent 100%)'
                : 'linear-gradient(225deg, color-mix(in srgb, var(--brand-blue) 9%, transparent) 0%, rgba(255,255,255,0.48) 52%, transparent 100%)',
              borderColor: isDark ? 'rgba(255, 255, 255, 0.045)' : 'rgba(15, 23, 42, 0.045)',
            }}
          />

          {/* Lower-left ice shard plane */}
          <div
            className="absolute -bottom-28 left-[12%] w-[340px] h-[340px] rounded-[56px] rotate-[32deg] border transition-colors duration-300"
            style={{
              background: isDark
                ? 'linear-gradient(45deg, rgba(255,255,255,0.025) 0%, transparent 72%)'
                : 'linear-gradient(45deg, rgba(255,255,255,0.42) 0%, transparent 72%)',
              borderColor: isDark ? 'rgba(255, 255, 255, 0.038)' : 'rgba(15, 23, 42, 0.04)',
            }}
          />

          {/* Subtle crystalline frost halo ring */}
          <div
            className="absolute top-[28%] left-[52%] -translate-x-1/2 w-[780px] h-[780px] rounded-full border"
            style={{
              borderColor: isDark ? 'rgba(255, 255, 255, 0.03)' : 'rgba(14, 165, 233, 0.06)',
              maskImage: 'radial-gradient(circle, transparent 42%, #000 68%, transparent 96%)',
              WebkitMaskImage: 'radial-gradient(circle, transparent 42%, #000 68%, transparent 96%)',
            }}
          />

          {/* Subtle crystalline snowflake geometric wireframes */}
          <svg
            viewBox="0 0 120 120"
            className="absolute top-[16%] right-[11%] w-36 h-36 select-none"
            style={{
              color: isDark ? 'rgba(224, 242, 254, 0.055)' : 'rgba(14, 165, 233, 0.085)',
            }}
            fill="none"
            stroke="currentColor"
            strokeWidth="1.2"
            strokeLinecap="round"
          >
            <line x1="60" y1="8" x2="60" y2="112" />
            <line x1="15" y1="34" x2="105" y2="86" />
            <line x1="105" y1="34" x2="15" y2="86" />
            <path d="M51 20 L60 29 L69 20 M51 100 L60 91 L69 100" />
            <path d="M22 46 L33 45 L30 34 M98 74 L87 75 L90 86" />
            <path d="M90 34 L87 45 L98 46 M30 86 L33 75 L22 74" />
            <polygon points="60,44 74,52 74,68 60,76 46,68 46,52" />
          </svg>

          <svg
            viewBox="0 0 120 120"
            className="absolute bottom-[14%] left-[7%] w-28 h-28 rotate-12 select-none"
            style={{
              color: isDark ? 'rgba(224, 242, 254, 0.045)' : 'rgba(14, 165, 233, 0.07)',
            }}
            fill="none"
            stroke="currentColor"
            strokeWidth="1.2"
            strokeLinecap="round"
          >
            <line x1="60" y1="12" x2="60" y2="108" />
            <line x1="18" y1="36" x2="102" y2="84" />
            <line x1="102" y1="36" x2="18" y2="84" />
            <polygon points="60,46 72,53 72,67 60,74 48,67 48,53" />
          </svg>
        </>
      )}
    </div>
  );
};

export const AppCanvasBackground: React.FC<AppCanvasBackgroundProps> = React.memo(({ themeConfig, isDark }) => {
  const { bgMode, bgSolidColor, bgGradientPreset, bgImageUrl, bgBlur, bgOverlayOpacity } = themeConfig;

  if (bgMode === 'solid') {
    const isDefaultNavy =
      bgSolidColor === '#0a1128' || bgSolidColor === '#090d16';
    return (
      <div
        className="fixed inset-0 pointer-events-none z-0 overflow-hidden transition-colors duration-300"
        style={{
          backgroundColor: isDark
            ? isDefaultNavy
              ? 'var(--brand-navy-bg)'
              : bgSolidColor || '#09090b'
            : '#f6f8fc',
        }}
      >
        <AmbientGridAndGlow isDark={isDark} />
      </div>
    );
  }

  if (bgMode === 'gradient') {
    const preset = BG_GRADIENT_PRESETS.find((g) => g.id === bgGradientPreset) || BG_GRADIENT_PRESETS[0];
    return (
      <div
        className="fixed inset-0 pointer-events-none z-0 overflow-hidden transition-opacity duration-300"
        style={{ background: preset.css }}
      >
        <AmbientGridAndGlow isDark={isDark} />
      </div>
    );
  }

  if (bgMode === 'image' && bgImageUrl) {
    return (
      <div className="fixed inset-0 pointer-events-none z-0 overflow-hidden">
        {/* Background Image with optional blur */}
        <div
          className="absolute inset-0 bg-cover bg-center bg-no-repeat transition-[filter,transform] duration-300"
          style={
            typeof document !== 'undefined' && document.documentElement.classList.contains('perf-lite')
              ? { backgroundImage: `url(${bgImageUrl})` }
              : {
                  backgroundImage: `url(${bgImageUrl})`,
                  filter: bgBlur > 0 ? `blur(${bgBlur}px)` : 'none',
                  transform: bgBlur > 0 ? 'scale(1.05)' : 'none',
                }
          }
        />
        {/* Scrim Overlay for 100% text readability */}
        <div
          className="absolute inset-0 bg-white dark:bg-slate-950 transition-opacity duration-300"
          style={{ opacity: bgOverlayOpacity }}
        />
      </div>
    );
  }

  return null;
});
