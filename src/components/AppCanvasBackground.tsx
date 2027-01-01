import React from 'react';
import { ThemeConfig, BG_GRADIENT_PRESETS } from '../hooks/useThemeConfig';

interface AppCanvasBackgroundProps {
  themeConfig: ThemeConfig;
  isDark: boolean;
}

/**
 * Default serene Frosted ambient backdrop: soft glacial aurora glows + delicate
 * translucent frost panes (zero continuous JS animation loops behind windows).
 */
const FrostedAmbientBackdrop: React.FC<{ isDark: boolean }> = ({ isDark }) => {
  const isPerfLite =
    typeof document !== 'undefined' && document.documentElement.classList.contains('perf-lite');

  return (
    <div aria-hidden="true" className="absolute inset-0 pointer-events-none overflow-hidden [contain:strict]">
      {/* Soft zero-blur multi-stop aurora wash following active accent color */}
      <div
        className="absolute inset-0 pointer-events-none"
        style={{
          background: isDark
            ? `radial-gradient(ellipse 62% 48% at 14% -4%, color-mix(in srgb, var(--brand-blue) 22%, transparent) 0%, color-mix(in srgb, var(--brand-blue) 6%, transparent) 44%, transparent 74%),
               radial-gradient(ellipse 50% 42% at 86% 8%, rgba(99, 102, 241, 0.14) 0%, rgba(99, 102, 241, 0.04) 45%, transparent 72%),
               radial-gradient(ellipse 60% 38% at 50% 106%, color-mix(in srgb, var(--brand-blue) 12%, transparent) 0%, transparent 70%)`
            : `radial-gradient(ellipse 64% 48% at 14% -4%, color-mix(in srgb, var(--brand-blue) 14%, transparent) 0%, color-mix(in srgb, var(--brand-blue) 4%, transparent) 46%, transparent 74%),
               radial-gradient(ellipse 50% 40% at 88% 8%, rgba(14, 165, 233, 0.10) 0%, transparent 72%),
               radial-gradient(ellipse 60% 36% at 52% 106%, color-mix(in srgb, var(--brand-blue) 8%, transparent) 0%, transparent 72%)`,
        }}
      />

      {/* Crisp static Frosted glass silhouettes — zero per-frame JS/GPU overhead */}
      {!isPerfLite && (
        <>
          <div
            className="absolute -top-24 -left-16 w-[440px] h-[440px] rounded-[68px] border"
            style={{
              transform: 'rotate(18deg)',
              background: isDark
                ? 'linear-gradient(135deg, rgba(255,255,255,0.032) 0%, color-mix(in srgb, var(--brand-blue) 8%, transparent) 45%, transparent 100%)'
                : 'linear-gradient(135deg, rgba(255,255,255,0.58) 0%, color-mix(in srgb, var(--brand-blue) 7%, transparent) 50%, transparent 100%)',
              borderColor: isDark ? 'rgba(255, 255, 255, 0.045)' : 'rgba(15, 23, 42, 0.045)',
            }}
          />

          <div
            className="absolute top-[10%] -right-24 w-[400px] h-[400px] rounded-[72px] border"
            style={{
              transform: 'rotate(-14deg)',
              background: isDark
                ? 'linear-gradient(225deg, color-mix(in srgb, var(--brand-blue) 10%, transparent) 0%, rgba(255,255,255,0.02) 48%, transparent 100%)'
                : 'linear-gradient(225deg, color-mix(in srgb, var(--brand-blue) 9%, transparent) 0%, rgba(255,255,255,0.48) 52%, transparent 100%)',
              borderColor: isDark ? 'rgba(255, 255, 255, 0.04)' : 'rgba(15, 23, 42, 0.04)',
            }}
          />

          <div
            className="absolute -bottom-28 left-[14%] w-[360px] h-[360px] rounded-[58px] border"
            style={{
              transform: 'rotate(30deg)',
              background: isDark
                ? 'linear-gradient(45deg, rgba(255,255,255,0.024) 0%, transparent 72%)'
                : 'linear-gradient(45deg, rgba(255,255,255,0.42) 0%, transparent 72%)',
              borderColor: isDark ? 'rgba(255, 255, 255, 0.035)' : 'rgba(15, 23, 42, 0.035)',
            }}
          />

          <div
            className="absolute top-[24%] left-[50%] -translate-x-1/2 w-[780px] h-[780px] rounded-full border"
            style={{
              borderColor: isDark ? 'rgba(255, 255, 255, 0.028)' : 'rgba(14, 165, 233, 0.055)',
              maskImage: 'radial-gradient(circle, transparent 42%, #000 68%, transparent 96%)',
              WebkitMaskImage: 'radial-gradient(circle, transparent 42%, #000 68%, transparent 96%)',
            }}
          />

          <svg
            viewBox="0 0 120 120"
            className="absolute top-[16%] right-[11%] w-36 h-36 select-none"
            style={{
              color: isDark ? 'rgba(224, 242, 254, 0.05)' : 'rgba(14, 165, 233, 0.08)',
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
        </>
      )}
    </div>
  );
};

export const AppCanvasBackground: React.FC<AppCanvasBackgroundProps> = React.memo(({ themeConfig, isDark }) => {
  const { bgMode, bgSolidColor, bgGradientPreset, bgImageUrl, bgBlur, bgOverlayOpacity } = themeConfig;

  if (bgMode === 'solid') {
    const isDefaultNavy = bgSolidColor === '#0a1128' || bgSolidColor === '#090d16';
    return (
      <div
        className="fixed inset-0 pointer-events-none z-0 overflow-hidden transition-colors duration-300"
        style={{
          backgroundColor: isDark
            ? isDefaultNavy
              ? 'var(--brand-navy-bg, #090d16)'
              : bgSolidColor || '#09090b'
            : '#f3f6fb',
        }}
      >
        <FrostedAmbientBackdrop isDark={isDark} />
      </div>
    );
  }

  if (bgMode === 'drape') {
    // The live pleated curtain is rendered inside the desktop surface so the
    // cursor can actually push and grab the fabric. This layer is just its base
    // color for the edges and for the moment before the cloth settles.
    return (
      <div
        className="fixed inset-0 pointer-events-none z-0 overflow-hidden"
        style={{ backgroundColor: isDark ? '#09090b' : '#f4f4f5' }}
      />
    );
  }

  if (bgMode === 'gradient') {
    const preset = BG_GRADIENT_PRESETS.find((g) => g.id === bgGradientPreset) || BG_GRADIENT_PRESETS[0];
    return (
      <div
        className="fixed inset-0 pointer-events-none z-0 overflow-hidden transition-opacity duration-300"
        style={{ background: preset.css }}
      >
        <FrostedAmbientBackdrop isDark={isDark} />
      </div>
    );
  }

  if (bgMode === 'image' && bgImageUrl) {
    const isPerfLite =
      typeof document !== 'undefined' && document.documentElement.classList.contains('perf-lite');
    const safeOpacity = Math.max(0, Number(bgOverlayOpacity) || 0);
    const fitSize = themeConfig.bgFit === 'cover' ? 'cover' : themeConfig.bgFit === 'contain' ? 'contain' : '100% 100%';

    return (
      <div className="fixed inset-0 pointer-events-none z-0 overflow-hidden">
        <div
          className="absolute inset-0 bg-center bg-no-repeat transition-[background-size,filter] duration-200"
          style={{
            backgroundImage: `url(${bgImageUrl})`,
            backgroundSize: fitSize,
            filter: bgBlur > 0 ? `blur(${bgBlur}px)` : 'none',
          }}
        />
        {safeOpacity > 0 && (
          <div
            className="absolute inset-0 bg-white dark:bg-slate-950 transition-opacity duration-300"
            style={{ opacity: safeOpacity }}
          />
        )}
      </div>
    );
  }

  return (
    <div
      className="fixed inset-0 pointer-events-none z-0 overflow-hidden"
      style={{ backgroundColor: isDark ? '#090d16' : '#f3f6fb' }}
    >
      <FrostedAmbientBackdrop isDark={isDark} />
    </div>
  );
});
