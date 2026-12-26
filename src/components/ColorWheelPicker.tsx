import React, { useRef, useEffect, useState, useCallback } from 'react';
import { motion } from 'motion/react';
import { Check } from 'lucide-react';
import { popSpring } from '../utils/animations';

interface ColorWheelPickerProps {
  color: string;
  onChange: (hexColor: string) => void;
}

// Convert HSL to Hex string
function hslToHex(h: number, s: number, l: number): string {
  l /= 100;
  const a = (s * Math.min(l, 1 - l)) / 100;
  const f = (n: number) => {
    const k = (n + h / 30) % 12;
    const color = l - a * Math.max(Math.min(k - 3, 9 - k, 1), -1);
    return Math.round(255 * color)
      .toString(16)
      .padStart(2, '0');
  };
  return `#${f(0)}${f(8)}${f(4)}`;
}

// Convert Hex string to HSL
function hexToHsl(hex: string): { h: number; s: number; l: number } {
  let c = hex.replace('#', '');
  if (c.length === 3) {
    c = c.split('').map((x) => x + x).join('');
  }
  const num = parseInt(c, 16);
  if (isNaN(num)) return { h: 217, s: 91, l: 60 };

  const r = ((num >> 16) & 255) / 255;
  const g = ((num >> 8) & 255) / 255;
  const b = (num & 255) / 255;

  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  let h = 0;
  let s = 0;
  const l = (max + min) / 2;

  if (max !== min) {
    const d = max - min;
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    switch (max) {
      case r:
        h = (g - b) / d + (g < b ? 6 : 0);
        break;
      case g:
        h = (b - r) / d + 2;
        break;
      case b:
        h = (r - g) / d + 4;
        break;
    }
    h /= 6;
  }

  return {
    h: Math.round(h * 360),
    s: Math.round(s * 100),
    l: Math.round(l * 100),
  };
}

// Global offscreen pre-rendered canvas for instant 60fps drawing without pixel recomputation
let cachedWheelCanvas: HTMLCanvasElement | null = null;
function getCachedWheelCanvas(size: number, radius: number): HTMLCanvasElement {
  if (cachedWheelCanvas && cachedWheelCanvas.width === size) {
    return cachedWheelCanvas;
  }
  const offscreen = document.createElement('canvas');
  offscreen.width = size;
  offscreen.height = size;
  const ctx = offscreen.getContext('2d');
  if (ctx) {
    const imgData = ctx.createImageData(size, size);
    const data = imgData.data;

    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const dx = x - radius;
        const dy = y - radius;
        const dist = Math.sqrt(dx * dx + dy * dy);
        const index = (y * size + x) * 4;

        if (dist <= radius) {
          let angle = (Math.atan2(dy, dx) * 180) / Math.PI + 90;
          if (angle < 0) angle += 360;

          const sat = (dist / radius) * 100;
          const lit = 50;

          const sFrac = sat / 100;
          const lFrac = lit / 100;
          const c = (1 - Math.abs(2 * lFrac - 1)) * sFrac;
          const xVal = c * (1 - Math.abs(((angle / 60) % 2) - 1));
          const m = lFrac - c / 2;

          let r1 = 0,
            g1 = 0,
            b1 = 0;
          if (angle < 60) {
            r1 = c; g1 = xVal; b1 = 0;
          } else if (angle < 120) {
            r1 = xVal; g1 = c; b1 = 0;
          } else if (angle < 180) {
            r1 = 0; g1 = c; b1 = xVal;
          } else if (angle < 240) {
            r1 = 0; g1 = xVal; b1 = c;
          } else if (angle < 300) {
            r1 = xVal; g1 = 0; b1 = c;
          } else {
            r1 = c; g1 = 0; b1 = xVal;
          }

          data[index] = Math.round((r1 + m) * 255);
          data[index + 1] = Math.round((g1 + m) * 255);
          data[index + 2] = Math.round((b1 + m) * 255);
          data[index + 3] = 255;
        } else {
          data[index + 3] = 0;
        }
      }
    }
    ctx.putImageData(imgData, 0, 0);
  }
  cachedWheelCanvas = offscreen;
  return offscreen;
}

export const ColorWheelPicker: React.FC<ColorWheelPickerProps> = ({ color, onChange }) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const isDraggingRef = useRef(false);
  const rafIdRef = useRef<number | null>(null);
  const latestHexRef = useRef<string>(color);

  // Deconstruct current HSL from color prop
  const currentHsl = hexToHsl(color);
  const [hue, setHue] = useState<number>(currentHsl.h);
  const [saturation, setSaturation] = useState<number>(currentHsl.s);
  const [lightness, setLightness] = useState<number>(currentHsl.l || 50);

  // Only sync external color prop when not dragging
  useEffect(() => {
    if (!isDraggingRef.current) {
      const parsed = hexToHsl(color);
      setHue(parsed.h);
      setSaturation(parsed.s);
      setLightness(parsed.l);
      latestHexRef.current = color;
    }
  }, [color]);

  const wheelRadius = 110;
  const size = wheelRadius * 2;

  // Instant render from pre-rendered cached canvas
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    canvas.width = size;
    canvas.height = size;
    const offscreen = getCachedWheelCanvas(size, wheelRadius);
    ctx.drawImage(offscreen, 0, 0);
  }, [size, wheelRadius]);

  // Clean up RAF on unmount
  useEffect(() => {
    return () => {
      if (rafIdRef.current) {
        cancelAnimationFrame(rafIdRef.current);
      }
    };
  }, []);

  // RAF-throttled color dispatch for ultra-smooth 60fps/120fps dragging without UI stutter
  const dispatchColorChange = useCallback(
    (newHex: string) => {
      latestHexRef.current = newHex;
      if (rafIdRef.current === null) {
        rafIdRef.current = requestAnimationFrame(() => {
          onChange(latestHexRef.current);
          rafIdRef.current = null;
        });
      }
    },
    [onChange]
  );

  // Handle color picking from canvas coordinates
  const handlePickColor = useCallback(
    (clientX: number, clientY: number) => {
      const container = containerRef.current;
      if (!container) return;
      const rect = container.getBoundingClientRect();
      const centerX = rect.left + rect.width / 2;
      const centerY = rect.top + rect.height / 2;

      const dx = clientX - centerX;
      const dy = clientY - centerY;
      const dist = Math.sqrt(dx * dx + dy * dy);

      let angle = (Math.atan2(dy, dx) * 180) / Math.PI + 90;
      if (angle < 0) angle += 360;

      const maxRadius = rect.width / 2;
      const clampedDist = Math.min(dist, maxRadius);
      const sat = Math.round((clampedDist / maxRadius) * 100);
      const h = Math.round(angle);

      setHue(h);
      setSaturation(sat);

      const newHex = hslToHex(h, sat, lightness);
      dispatchColorChange(newHex);
    },
    [lightness, dispatchColorChange]
  );

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.preventDefault();
    isDraggingRef.current = true;
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {}
    handlePickColor(e.clientX, e.clientY);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (isDraggingRef.current) {
      handlePickColor(e.clientX, e.clientY);
    }
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (isDraggingRef.current) {
      isDraggingRef.current = false;
      try {
        e.currentTarget.releasePointerCapture(e.pointerId);
      } catch {}
      if (rafIdRef.current !== null) {
        cancelAnimationFrame(rafIdRef.current);
        rafIdRef.current = null;
      }
      onChange(latestHexRef.current);
    }
  };

  // Handle Lightness slider change
  const handleLightnessChange = (newLightness: number) => {
    setLightness(newLightness);
    const newHex = hslToHex(hue, saturation, newLightness);
    dispatchColorChange(newHex);
  };

  // Calculate handle position on wheel circle
  const handleAngleRad = ((hue - 90) * Math.PI) / 180;
  const handleDist = (saturation / 100) * wheelRadius;
  const handleX = wheelRadius + handleDist * Math.cos(handleAngleRad);
  const handleY = wheelRadius + handleDist * Math.sin(handleAngleRad);

  const currentColor = latestHexRef.current || color;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row items-center gap-6 p-4 rounded-3xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
        {/* Interactive Color Wheel Container */}
        <div
          className="relative shrink-0 select-none cursor-crosshair group touch-none"
          ref={containerRef}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerUp}
        >
          {/* Wheel Canvas */}
          <canvas
            ref={canvasRef}
            className="w-[220px] h-[220px] rounded-3xl shadow-xl transition-shadow group-hover:shadow-2xl border-4 border-white dark:border-slate-800"
          />

          {/* Center Glow Indicator */}
          <div
            className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-6 h-6 rounded-md blur-md pointer-events-none transition-colors"
            style={{ backgroundColor: currentColor }}
          />

          {/* Interactive Handle Cursor */}
          <div
            className="absolute w-6 h-6 -ml-3 -mt-3 rounded-md border-2 border-white shadow-lg pointer-events-none flex items-center justify-center scale-110"
            style={{
              left: `${handleX}px`,
              top: `${handleY}px`,
              backgroundColor: currentColor,
            }}
          >
            <div className="w-1.5 h-1.5 rounded-sm bg-white shadow-sm" />
          </div>
        </div>

        {/* Color Info & Adjustments */}
        <div className="flex-1 w-full space-y-4">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
              Accent color
            </span>
            <span className="px-2.5 py-1 rounded-lg bg-slate-200 dark:bg-slate-800 text-[11px] font-mono font-bold text-slate-700 dark:text-slate-300">
              {hue}° Hue
            </span>
          </div>

          {/* Swatch & Hex Code */}
          <div className="flex items-center gap-3 p-3 bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm">
            <motion.div
              whileHover={{ scale: 1.06 }}
              whileTap={{ scale: 0.94 }}
              transition={popSpring}
              className="w-10 h-10 rounded-xl shrink-0 shadow-md border border-white/20 flex items-center justify-center text-white"
              style={{ backgroundColor: currentColor }}
            >
              <Check className="w-5 h-5 stroke-[3]" />
            </motion.div>
            <div className="flex-1 min-w-0">
              <span className="text-xs font-medium text-slate-400 dark:text-slate-500 block">Hex code</span>
              <input
                type="text"
                value={currentColor.toUpperCase()}
                onChange={(e) => {
                  const val = e.target.value;
                  if (/^#[0-9A-F]{6}$/i.test(val)) {
                    onChange(val);
                  }
                }}
                className="w-full bg-transparent font-mono text-sm font-semibold text-slate-900 dark:text-white uppercase focus:outline-none"
              />
            </div>
            <div className="text-right shrink-0">
              <span className="text-[10px] font-bold text-slate-400 dark:text-slate-500 block">HSL</span>
              <span className="font-mono text-xs text-slate-600 dark:text-slate-400 font-semibold">
                {hue}°, {saturation}%, {lightness}%
              </span>
            </div>
          </div>

          {/* Lightness Slider */}
          <div className="space-y-1.5">
            <div className="flex justify-between text-xs text-slate-600 dark:text-slate-400 font-semibold">
              <span>Shade / Lightness</span>
              <span className="font-mono">{lightness}%</span>
            </div>
            <div className="relative flex items-center">
              <input
                type="range"
                min={20}
                max={85}
                value={lightness}
                onChange={(e) => handleLightnessChange(Number(e.target.value))}
                className="w-full h-2 rounded-lg appearance-none cursor-pointer"
                style={{
                  background: `linear-gradient(to right, ${hslToHex(hue, saturation, 20)}, ${hslToHex(
                    hue,
                    saturation,
                    50
                  )}, ${hslToHex(hue, saturation, 85)})`,
                }}
              />
            </div>
          </div>

          {/* UI Live Component Preview */}
          <div className="p-3 bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 space-y-2">
            <span className="text-xs font-medium text-slate-400 dark:text-slate-500 block">
              Preview
            </span>
            <div className="flex items-center gap-2 flex-wrap">
              <motion.button
                type="button"
                whileHover={{ y: -1, scale: 1.02 }}
                whileTap={{ scale: 0.94 }}
                transition={popSpring}
                className="px-3 py-1.5 text-xs font-semibold text-white rounded-xl font-heading transition-opacity hover:opacity-90 cursor-pointer"
                style={{ backgroundColor: currentColor }}
              >
                Primary button
              </motion.button>
              <span
                className="px-2.5 py-1 text-[11px] font-semibold rounded-lg border flex items-center gap-1.5"
                style={{
                  borderColor: `${currentColor}40`,
                  backgroundColor: `${currentColor}15`,
                  color: currentColor,
                }}
              >
                <span className="w-1.5 h-1.5 rounded-xs inline-block" style={{ backgroundColor: currentColor }} />
                Active state
              </span>
              <div className="w-5 h-5 rounded-md border-2" style={{ borderColor: currentColor }} />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
