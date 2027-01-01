import React, { useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { 
  Type, 
  Upload, 
  Check, 
  RotateCcw, 
  AlertCircle, 
  FileText,
  Calculator
} from 'lucide-react';
import { useFontConfig } from '../hooks/useFontConfig';
import { FontPresetId, ModernCleanBodyFont, ModernCleanHeadingWeight } from '../services/fontStorage';
import { frostInlineReveal, popSpring } from '../utils/animations';
import { SpotlightCard } from './aceternity';

interface FontSettingsSectionProps {
  className?: string;
}

export const FontSettingsSection: React.FC<FontSettingsSectionProps> = ({ className = '' }) => {
  const {
    fontConfig,
    updateFontConfig,
    uploadCustomFontFile,
    resetToDefaultFont,
    isApplying,
  } = useFontConfig();

  const [uploadError, setUploadError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const fontFileInputRef = useRef<HTMLInputElement | null>(null);

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setUploadError(null);
    setSuccessMessage(null);

    const lower = file.name.toLowerCase();
    if (!lower.endsWith('.ttf') && !lower.endsWith('.otf')) {
      setUploadError('Please choose a valid .ttf or .otf font file.');
      e.target.value = '';
      return;
    }

    try {
      await uploadCustomFontFile(file);
      setSuccessMessage(`Custom font "${file.name}" applied successfully!`);
      setTimeout(() => setSuccessMessage(null), 3500);
    } catch (err: any) {
      setUploadError(err?.message || 'Failed to load custom font.');
    } finally {
      e.target.value = '';
    }
  };

  return (
    <div className={`space-y-4 ${className}`}>
      {/* Section Header */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Type className="w-4 h-4 text-[var(--brand-blue)]" />
          <h4 className="text-sm font-semibold text-[var(--foreground)]">
            Fonts &amp; typography
          </h4>
        </div>
        {fontConfig.preset !== 'default' && (
          <button
            type="button"
            onClick={resetToDefaultFont}
            className="text-xs font-medium text-[var(--muted-foreground)] hover:text-[var(--foreground)] flex items-center gap-1 transition-colors cursor-pointer"
            title="Reset font to default"
          >
            <RotateCcw className="w-3 h-3" />
            <span>Reset font</span>
          </button>
        )}
      </div>

      {/* Font Preset Selection Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
        {/* Preset 1: Default */}
        <button
          type="button"
          onClick={() => updateFontConfig({ preset: 'default' })}
          className={`press p-3 rounded-xl border text-left transition-colors cursor-pointer relative flex flex-col justify-between ${
            fontConfig.preset === 'default'
              ? 'border-[var(--brand-blue)]/70 bg-slate-900/[0.04] dark:bg-white/[0.06] text-slate-900 dark:text-white'
              : 'border-slate-200/80 dark:border-white/[0.08] bg-slate-50/70 dark:bg-white/[0.02] text-slate-700 dark:text-slate-300 hover:border-slate-300 dark:hover:border-white/[0.16]'
          }`}
        >
          <AnimatePresence>
            {fontConfig.preset === 'default' && (
              <motion.div
                initial={{ scale: 0, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                exit={{ scale: 0, opacity: 0 }}
                transition={popSpring}
                className="absolute top-2.5 right-2.5 w-4 h-4 rounded-full bg-[var(--brand-blue)] text-white flex items-center justify-center"
              >
                <Check className="w-2.5 h-2.5 stroke-[3]" />
              </motion.div>
            )}
          </AnimatePresence>
          <div>
            <div className="text-xs font-semibold pr-5">Google Sans (Default)</div>
            <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">Regular &amp; Medium TTF</div>
          </div>
          <div className="mt-2 text-[10px] font-mono text-slate-400 dark:text-slate-500">Static TTF</div>
        </button>

        {/* Preset 2: Modern & Clean (Outfit Bold/Black + Inter or DM Sans) */}
        <button
          type="button"
          onClick={() => updateFontConfig({ preset: 'modern-clean' })}
          className={`press p-3 rounded-xl border text-left transition-colors cursor-pointer relative flex flex-col justify-between ${
            fontConfig.preset === 'modern-clean'
              ? 'border-[var(--brand-blue)]/70 bg-slate-900/[0.04] dark:bg-white/[0.06] text-slate-900 dark:text-white'
              : 'border-slate-200/80 dark:border-white/[0.08] bg-slate-50/70 dark:bg-white/[0.02] text-slate-700 dark:text-slate-300 hover:border-slate-300 dark:hover:border-white/[0.16]'
          }`}
        >
          <AnimatePresence>
            {fontConfig.preset === 'modern-clean' && (
              <motion.div
                initial={{ scale: 0, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                exit={{ scale: 0, opacity: 0 }}
                transition={popSpring}
                className="absolute top-2.5 right-2.5 w-4 h-4 rounded-full bg-[var(--brand-blue)] text-white flex items-center justify-center"
              >
                <Check className="w-2.5 h-2.5 stroke-[3]" />
              </motion.div>
            )}
          </AnimatePresence>
          <div>
            <div className="text-xs font-semibold tracking-tight pr-5">
              Modern &amp; Clean
            </div>
            <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">Outfit &amp; DM / Inter</div>
          </div>
          <div className="mt-2 text-[10px] font-medium text-slate-500 dark:text-slate-400">Bold headings</div>
        </button>

        {/* Preset 3: Custom Font File (.ttf / .otf) */}
        <button
          type="button"
          onClick={() => {
            if (fontConfig.customFontName) {
              updateFontConfig({ preset: 'custom' });
            } else {
              fontFileInputRef.current?.click();
            }
          }}
          className={`press p-3 rounded-xl border text-left transition-colors cursor-pointer relative flex flex-col justify-between ${
            fontConfig.preset === 'custom'
              ? 'border-[var(--brand-blue)]/70 bg-slate-900/[0.04] dark:bg-white/[0.06] text-slate-900 dark:text-white'
              : 'border-slate-200/80 dark:border-white/[0.08] bg-slate-50/70 dark:bg-white/[0.02] text-slate-700 dark:text-slate-300 hover:border-slate-300 dark:hover:border-white/[0.16]'
          }`}
        >
          <AnimatePresence>
            {fontConfig.preset === 'custom' && (
              <motion.div
                initial={{ scale: 0, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                exit={{ scale: 0, opacity: 0 }}
                transition={popSpring}
                className="absolute top-2.5 right-2.5 w-4 h-4 rounded-full bg-[var(--brand-blue)] text-white flex items-center justify-center"
              >
                <Check className="w-2.5 h-2.5 stroke-[3]" />
              </motion.div>
            )}
          </AnimatePresence>
          <div>
            <div className="text-xs font-semibold pr-5">Custom File</div>
            <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 truncate max-w-[120px]">
              {fontConfig.customFontName || '.ttf / .otf file'}
            </div>
          </div>
          <div className="mt-2 text-[10px] text-slate-400 dark:text-slate-500">Your own font</div>
        </button>
      </div>

      {/* Hidden Custom Font File Input */}
      <input
        type="file"
        ref={fontFileInputRef}
        onChange={handleFileChange}
        accept=".ttf,.otf,font/ttf,font/otf,application/x-font-ttf,application/x-font-opentype"
        className="hidden"
      />

      {/* Options when Modern & Clean is active */}
      <AnimatePresence initial={false}>
      {fontConfig.preset === 'modern-clean' && (
        <motion.div
          key="modern-clean-opts"
          variants={frostInlineReveal}
          initial="hidden"
          animate="visible"
          exit="exit"
          className="p-3.5 bg-slate-50/80 dark:bg-white/[0.03] rounded-xl border border-slate-200/80 dark:border-white/[0.08] space-y-3"
        >
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
            <div>
              <span className="text-[11px] font-semibold text-slate-700 dark:text-slate-200 block">
                Body Font
              </span>
              <span className="text-[10px] text-slate-400 dark:text-slate-500">
                Primary body and UI label font
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-1 bg-white dark:bg-black/30 p-1 rounded-lg border border-slate-200/80 dark:border-white/[0.08]">
              {(['google-sans', 'plus-jakarta', 'inter', 'dm-sans'] as ModernCleanBodyFont[]).map((f) => (
                <button
                  key={f}
                  type="button"
                  onClick={() => updateFontConfig({ modernCleanBody: f })}
                  className={`press px-2.5 py-1 rounded-md text-xs font-medium transition-colors cursor-pointer ${
                    fontConfig.modernCleanBody === f
                      ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-950'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  {f === 'google-sans' ? 'Google Sans' : f === 'plus-jakarta' ? 'Plus Jakarta' : f === 'dm-sans' ? 'DM Sans' : 'Inter'}
                </button>
              ))}
            </div>
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 pt-2.5 border-t border-slate-200/70 dark:border-white/[0.07]">
            <div>
              <span className="text-[11px] font-semibold text-slate-700 dark:text-slate-200 block">
                Outfit Heading Weight
              </span>
              <span className="text-[10px] text-slate-400 dark:text-slate-500">
                Bold (700) or heavier Black (900)
              </span>
            </div>
            <div className="flex items-center gap-1 bg-white dark:bg-black/30 p-1 rounded-lg border border-slate-200/80 dark:border-white/[0.08]">
              {(['700', '900'] as ModernCleanHeadingWeight[]).map((w) => (
                <button
                  key={w}
                  type="button"
                  onClick={() => updateFontConfig({ modernCleanWeight: w })}
                  className={`press px-3 py-1 rounded-md text-xs font-medium transition-colors cursor-pointer ${
                    fontConfig.modernCleanWeight === w
                      ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-950'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  {w === '900' ? 'Black (900)' : 'Bold (700)'}
                </button>
              ))}
            </div>
          </div>
        </motion.div>
      )}
      </AnimatePresence>

      {/* Options when Custom Font is active or selected */}
      <AnimatePresence initial={false}>
      {(fontConfig.preset === 'custom' || fontConfig.customFontName) && (
        <motion.div
          key="custom-font-opts"
          variants={frostInlineReveal}
          initial="hidden"
          animate="visible"
          exit="exit"
          className="p-3.5 bg-slate-50/80 dark:bg-white/[0.03] rounded-xl border border-slate-200/80 dark:border-white/[0.08] space-y-3"
        >
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-8 h-8 rounded-lg bg-slate-200/70 dark:bg-white/[0.08] border border-slate-200/80 dark:border-white/[0.08] flex items-center justify-center shrink-0 text-slate-700 dark:text-slate-200">
                <FileText className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <div className="text-xs font-semibold text-slate-800 dark:text-slate-200 truncate">
                  {fontConfig.customFontName || 'Custom Font File'}
                </div>
                <div className="text-[11px] text-slate-400 dark:text-slate-500">
                  {fontConfig.customFontFormat === 'opentype' ? 'OTF font' : 'TTF font'}
                </div>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => fontFileInputRef.current?.click()}
                disabled={isApplying}
                className="press px-3 py-1.5 rounded-lg bg-white dark:bg-white/[0.06] border border-slate-200/80 dark:border-white/[0.1] hover:bg-slate-100 dark:hover:bg-white/[0.1] text-xs font-medium text-slate-700 dark:text-slate-200 transition-colors cursor-pointer flex items-center gap-1.5"
              >
                <Upload className="w-3.5 h-3.5" />
                <span>Replace file</span>
              </button>
            </div>
          </div>
        </motion.div>
      )}
      </AnimatePresence>

      {/* Direct Custom Upload Action button if not yet uploaded */}
      {!fontConfig.customFontName && fontConfig.preset !== 'custom' && (
        <button
          type="button"
          onClick={() => fontFileInputRef.current?.click()}
          disabled={isApplying}
          className="press w-full py-2.5 px-4 rounded-xl border border-dashed border-slate-300 dark:border-white/[0.15] hover:border-[var(--brand-blue)] bg-slate-50/50 dark:bg-white/[0.02] text-slate-600 dark:text-slate-300 hover:text-[var(--brand-blue)] transition-colors cursor-pointer flex items-center justify-center gap-2 text-xs font-semibold"
        >
          <Upload className="w-3.5 h-3.5" />
          <span>Upload Custom .TTF or .OTF Font File</span>
        </button>
      )}

      {/* Error & Success Messages */}
      <AnimatePresence initial={false}>
      {uploadError && (
        <motion.div
          key="font-upload-error"
          variants={frostInlineReveal}
          initial="hidden"
          animate="visible"
          exit="exit"
          className="p-2.5 rounded-xl bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-900 text-xs text-rose-600 dark:text-rose-400 flex items-center gap-2"
        >
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{uploadError}</span>
        </motion.div>
      )}
      {successMessage && (
        <motion.div
          key="font-upload-success"
          variants={frostInlineReveal}
          initial="hidden"
          animate="visible"
          exit="exit"
          className="p-2.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-900 text-xs text-emerald-600 dark:text-emerald-400 flex items-center gap-2"
        >
          <Check className="w-4 h-4 shrink-0" />
          <span>{successMessage}</span>
        </motion.div>
      )}
      </AnimatePresence>

      {/* Live Font & Math Preview Card — Aceternity SpotlightCard */}
      <SpotlightCard className="p-4 rounded-xl border border-[var(--border)] bg-[var(--card)]">
        <div className="space-y-2">
        <div className="flex items-center justify-between text-xs font-medium text-[var(--muted-foreground)]">
          <span>Preview</span>
          <span className="text-[var(--brand-blue)] font-semibold">
            {fontConfig.preset === 'custom'
              ? (fontConfig.customFontName || 'Custom Font')
              : fontConfig.preset === 'modern-clean'
              ? `Modern Clean (${fontConfig.modernCleanBody === 'google-sans' ? 'Google Sans' : fontConfig.modernCleanBody === 'plus-jakarta' ? 'Plus Jakarta' : fontConfig.modernCleanBody === 'dm-sans' ? 'DM Sans' : 'Inter'})`
              : 'Google Sans (Default)'}
          </span>
        </div>

        {/* Heading Preview */}
        <div 
          className="text-base text-[var(--foreground)]"
          style={{
            fontFamily: 'var(--app-font-heading)',
            fontWeight: 'var(--app-font-heading-weight)',
          }}
        >
          Frosted Games, Movies &amp; Live TV
        </div>

        {/* Body Text Preview */}
        <p 
          className="text-xs text-[var(--muted-foreground)] leading-relaxed"
          style={{ fontFamily: 'var(--app-font-family)' }}
        >
          The quick brown fox jumps over the lazy dog. 0123456789.
        </p>

        {/* Math Equation Isolation Notice & Preview */}
        <div className="pt-2 border-t border-[var(--border)] flex items-center justify-between text-[11px]">
          <div className="flex items-center gap-1.5 text-[var(--muted-foreground)]">
            <Calculator className="w-3.5 h-3.5 text-amber-500" />
            <span>Math preview:</span>
          </div>
          <div className="katex text-xs text-[var(--foreground)]">
            <span>x = </span>
            <span className="font-serif italic">-b &plusmn; &radic;(b&sup2; - 4ac)</span>
            <span> / 2a</span>
          </div>
        </div>
        </div>
      </SpotlightCard>
    </div>
  );
};
