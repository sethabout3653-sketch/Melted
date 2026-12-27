import React from 'react';
import { motion, useReducedMotion } from 'motion/react';
import { ThemeConfig, BG_GRADIENT_PRESETS } from '../hooks/useThemeConfig';

interface AppCanvasBackgroundProps {
  themeConfig: ThemeConfig;
  isDark: boolean;
}

/**
 * Default serene Frosted ambient backdrop: soft glacial aurora glows + delicate
 * translucent frost panes (zero dotted grid noise behind macOS windows).
 */
const FrostedAmbientBackdrop: React.FC<{ isDark: boolean }> = ({ isDark }) => {
  const isPerfLite =
    typeof document !== 'undefined' && document.documentElement.classList.contains('perf-lite');
  const prefersReduced = useReducedMotion();
  const motionOn = !isPerfLite && !prefersReduced;

  return (
    <div aria-hidden="true" className="absolute inset-0 pointer-events-none overflow-hidden [contain:strict]">
      {/* Soft zero-blur multi-stop aurora wash following active accent color */}
      <motion.div
        className="absolute inset-0 pointer-events-none will-change-[opacity,transform]"
        animate={motionOn ? { opacity: [0.86, 1, 0.86], scale: [1, 1.025, 1] } : undefined}
        transition={{ duration: 14, repeat: Infinity, ease: 'easeInOut' }}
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

      {/* Delicate Frosted layered glass silhouettes — slow glacial drift */}
      {!isPerfLite && (
        <>
          <motion.div
            className="absolute -top-24 -left-16 w-[440px] h-[440px] rounded-[68px] border will-change-transform"
            animate={motionOn ? { y: [0, -16, 0], x: [0, 12, 0], rotate: [18, 22, 18] } : undefined}
            initial={{ rotate: 18 }}
            transition={{ duration: 18, repeat: Infinity, ease: 'easeInOut' }}
            style={{
              background: isDark
                ? 'linear-gradient(135deg, rgba(255,255,255,0.032) 0%, color-mix(in srgb, var(--brand-blue) 8%, transparent) 45%, transparent 100%)'
                : 'linear-gradient(135deg, rgba(255,255,255,0.58) 0%, color-mix(in srgb, var(--brand-blue) 7%, transparent) 50%, transparent 100%)',
              borderColor: isDark ? 'rgba(255, 255, 255, 0.045)' : 'rgba(15, 23, 42, 0.045)',
            }}
          />

          <motion.div
            className="absolute top-[10%] -right-24 w-[400px] h-[400px] rounded-[72px] border will-change-transform"
            animate={motionOn ? { y: [0, 14, 0], x: [0, -10, 0], rotate: [-14, -10, -14] } : undefined}
            initial={{ rotate: -14 }}
            transition={{ duration: 22, repeat: Infinity, ease: 'easeInOut' }}
            style={{
              background: isDark
                ? 'linear-gradient(225deg, color-mix(in srgb, var(--brand-blue) 10%, transparent) 0%, rgba(255,255,255,0.02) 48%, transparent 100%)'
                : 'linear-gradient(225deg, color-mix(in srgb, var(--brand-blue) 9%, transparent) 0%, rgba(255,255,255,0.48) 52%, transparent 100%)',
              borderColor: isDark ? 'rgba(255, 255, 255, 0.04)' : 'rgba(15, 23, 42, 0.04)',
            }}
          />

          <motion.div
            className="absolute -bottom-28 left-[14%] w-[360px] h-[360px] rounded-[58px] border will-change-transform"
            animate={motionOn ? { y: [0, 12, 0], x: [0, 8, 0], rotate: [30, 34, 30] } : undefined}
            initial={{ rotate: 30 }}
            transition={{ duration: 20, repeat: Infinity, ease: 'easeInOut' }}
            style={{
              background: isDark
                ? 'linear-gradient(45deg, rgba(255,255,255,0.024) 0%, transparent 72%)'
                : 'linear-gradient(45deg, rgba(255,255,255,0.42) 0%, transparent 72%)',
              borderColor: isDark ? 'rgba(255, 255, 255, 0.035)' : 'rgba(15, 23, 42, 0.035)',
            }}
          />

          {/* Subtle crystalline frost halo */}
          <motion.div
            className="absolute top-[24%] left-[50%] -translate-x-1/2 w-[780px] h-[780px] rounded-full border"
            animate={motionOn ? { opacity: [0.7, 1, 0.7] } : undefined}
            transition={{ duration: 9, repeat: Infinity, ease: 'easeInOut' }}
            style={{
              borderColor: isDark ? 'rgba(255, 255, 255, 0.028)' : 'rgba(14, 165, 233, 0.055)',
              maskImage: 'radial-gradient(circle, transparent 42%, #000 68%, transparent 96%)',
              WebkitMaskImage: 'radial-gradient(circle, transparent 42%, #000 68%, transparent 96%)',
            }}
          />

          {/* Delicate snowflake wireframe marks — slow crystalline rotation */}
          <motion.svg
            viewBox="0 0 120 120"
            className="absolute top-[16%] right-[11%] w-36 h-36 select-none will-change-transform"
            initial={{ opacity: 0 }}
            animate={
              motionOn
                ? { opacity: 1, rotate: [0, 360] }
                : { opacity: 1 }
            }
            transition={
              motionOn
                ? {
                    opacity: { duration: 1.2, ease: 'easeOut' },
                    rotate: { duration: 120, repeat: Infinity, ease: 'linear' },
                  }
                : undefined
            }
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
          </motion.svg>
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
    return (
      <div className="fixed inset-0 pointer-events-none z-0 overflow-hidden">
        <motion.div
          className="absolute inset-0 bg-cover bg-center bg-no-repeat will-change-transform"
          initial={false}
          animate={
            isPerfLite
              ? undefined
              : { scale: [bgBlur > 0 ? 1.05 : 1.02, bgBlur > 0 ? 1.1 : 1.07, bgBlur > 0 ? 1.05 : 1.02] }
          }
          transition={{ duration: 28, repeat: Infinity, ease: 'easeInOut' }}
          style={
            isPerfLite
              ? { backgroundImage: `url(${bgImageUrl})` }
              : {
                  backgroundImage: `url(${bgImageUrl})`,
                  filter: bgBlur > 0 ? `blur(${bgBlur}px)` : 'none',
                }
          }
        />
        <div
          className="absolute inset-0 bg-white dark:bg-slate-950 transition-opacity duration-300"
          style={{ opacity: bgOverlayOpacity }}
        />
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
