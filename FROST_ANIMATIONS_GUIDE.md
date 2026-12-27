# Frosted Glass Animations — Complete Guide

## What Was Built

A complete, organic frosted glass animation system that replaces robotic stock animations with natural, glass-weighted motion. All animations are GPU-only (transform/opacity), respect `prefers-reduced-motion`, and include performance modes.

---

## 🎨 New Components

### Aceternity Components (Pointer-Tracking Glass)

#### 1. **FrostGlassCard**
A frosted glass pane that tilts and glows like real ice catching light.

```tsx
import { FrostGlassCard } from '@/components/aceternity';

<FrostGlassCard
  refractionColor="rgba(14, 165, 233, 0.14)"
  refractionSize={300}
  maxTilt={4.5}
  sheen={true}
  className="rounded-2xl"
>
  <h2>Your Content</h2>
  <p>Pointer tracking refraction glow + 3D tilt</p>
</FrostGlassCard>
```

**Motion Design:**
- Tilts 3D on pointer move (like a glass slab flexing)
- Soft refraction glow follows cursor (light bending through ice)
- Diagonal sheen sweeps on hover
- Zero JS per frame (CSS vars + RAF throttling)

---

#### 2. **FrostParticles**
Ambient ice crystals that drift organically (anti-robotic: randomized durations/delays).

```tsx
import { FrostParticles } from '@/components/aceternity';

<div className="relative h-64">
  <FrostParticles count={10} color="rgba(255,255,255,0.9)" />
  <YourContent />
</div>
```

**Motion Design:**
- Each crystal has unique duration, delay, drift, sway
- Falls with lateral drift and gentle sway
- Never moves in lockstep (organic feel)

---

### Magic UI Components (Glass-Weighted Motion)

#### 3. **FrostNumberTicker**
Counts up with a heavy glass-spring settle (like ice settling on a table).

```tsx
import { FrostNumberTicker } from '@/components/magicui';

<FrostNumberTicker
  value={1234}
  decimalPlaces={0}
  prefix="✨ "
  suffix=" views"
/>
```

**Motion Design:**
- Heavy spring (mass: 1.1, stiffness: 160)
- Lands with a whisper of overshoot (frost settle)
- Written directly to DOM text node (zero React re-renders)

---

#### 4. **FrostReveal**
Content materializes like frost forming on glass.

```tsx
import { FrostReveal } from '@/components/magicui';

<FrostReveal distance={14} delay={0.1}>
  <h2>Emerging Content</h2>
  <p>Soft rise with scale overshoot</p>
</FrostReveal>
```

**Motion Design:**
- Soft rise with scale overshoot
- `frostSpring` — heavy settle
- Respects `prefers-reduced-motion`

---

#### 5. **FrostBorderBeam**
A sliver of light traveling around a frosted panel rim.

```tsx
import { FrostBorderBeam } from '@/components/magicui';

<div className="relative rounded-2xl p-6">
  <FrostBorderBeam
    duration={8}
    delay={0}
    edge="top"
    reverse={false}
    color="var(--brand-blue)"
  />
  <YourContent />
</div>
```

**Motion Design:**
- Slow, continuous, unhurried (no repeatDelay gaps)
- Reads as ambient refraction, not blinking
- Pure CSS animation (zero JS)

---

#### 6. **FrostShimmerButton**
A frosted glass CTA with a light sweep on hover and tactile press.

```tsx
import { FrostShimmerButton } from '@/components/magicui';

<FrostShimmerButton frosted={true} className="w-full">
  <span>Get Started</span>
</FrostShimmerButton>
```

**Motion Design:**
- Sheen only fires on hover (zero idle cost)
- Press dips with springy release (scale 0.965 → spring back)
- Glow warms slightly on hover

---

## 🎯 Frosted Motion Vocabulary (Spring System)

All springs are glass-weighted — they have a touch of settle/overshoot so movement reads as physical glass rather than linear tween.

| Spring | Use Case | Tuning |
|--------|----------|--------|
| `frostSpring` | Cards, items | mass: 0.9, stiffness: 300, damping: 24 |
| `frostHeavySpring` | Modals, panels | mass: 1.1, stiffness: 220, damping: 26 |
| `frostLightSpring` | Chips, badges | mass: 0.5, stiffness: 420, damping: 30 |
| `frostSheenSpring` | Sheens, shimmer | mass: 0.7, stiffness: 180, damping: 30 |
| `frostDriftSpring` | Ambient drift | mass: 1.2, stiffness: 120, damping: 22 |

**Key insight:** The "refraction" ease (`frostRefractionEase`) adds a barely-perceptible settle that reads as glass flexing.

---

## 📦 Variants for Common Patterns

All variants are in `src/utils/animations.ts`:

```tsx
import {
  frostCardIn,
  frostGridContainer,
  frostModalVariants,
  frostBackdropVariants,
  frostPopoverVariants,
  frostToastVariants,
  frostCrystalSwap,
  frostFloat,
  frostReveal,
} from '@/utils/animations';
```

---

## 🔄 Replacing Robotic Animations

### ❌ Old (Robot-like)
```tsx
<div className="animate-spin" />  {/* Linear spin */}
<span className="animate-pulse" />  {/* Linear blink */}
```

### ✅ New (Frosted)
```tsx
import { FrostNumberTicker } from '@/components/magicui';
import { FrostShimmerButton } from '@/components/magicui';

<FrostNumberTicker value={42} />  {/* Heavy settle */}
<FrostShimmerButton frosted={true}>Click</FrostShimmerButton>  {/* Tactile press */}
```

---

## 🎬 CSS Keyframes Added

All CSS keyframes are compositor-only (transform/opacity):

- `frostParticleDrift` — Ice crystal drift (with lateral drift + sway)
- `frostBeamEdge` — Edge beam travel (top/bottom)
- `frostBeamSideV` — Vertical edge beam travel (sides)

These replace the stock `animate-spin`/`animate-pulse` with organic motion.

---

## 🚀 Performance

- **GPU-only:** All animations use `transform` and `opacity` only
- **Zero React re-renders per frame:** CSS vars + RAF throttling
- **Perf-lite mode:** Animations disabled for low-memory devices
- **Reduced motion:** `prefers-reduced-motion` respected

---

## 🎨 Usage Examples

### Example 1: Frosted Grid
```tsx
import { FrostGlassCard, FrostParticles } from '@/components/aceternity';
import { frostGridContainer, frostGridItem } from '@/utils/animations';

export function MyGrid() {
  return (
    <motion.div
      variants={frostGridContainer}
      initial="hidden"
      animate="visible"
      className="grid grid-cols-3 gap-4"
    >
      {items.map((item, i) => (
        <FrostGlassCard key={item.id} variants={frostGridItem}>
          <h3>{item.title}</h3>
        </FrostGlassCard>
      ))}
    </motion.div>
  );
}
```

### Example 2: Frosted Modal
```tsx
import { frostModalVariants } from '@/utils/animations';
import { FrostBorderBeam } from '@/components/magicui';

export function MyModal({ isOpen }) {
  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          variants={frostModalVariants}
          initial="hidden"
          animate="visible"
          exit="exit"
          className="fixed inset-0 z-50 flex items-center justify-center"
        >
          <div className="frost-modal rounded-3xl p-8 max-w-lg">
            <FrostBorderBeam edge="top" />
            <h2>Welcome</h2>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
```

### Example 3: Frost Counter
```tsx
import { FrostNumberTicker } from '@/components/magicui';

export function Stats() {
  return (
    <div className="grid grid-cols-2 gap-4">
      <div>
        <p className="text-sm text-muted-foreground">Total Views</p>
        <FrostNumberTicker value={8472} prefix="📊 " />
      </div>
      <div>
        <p className="text-sm text-muted-foreground">Active Users</p>
        <FrostNumberTicker value={1243} prefix="👥 " />
      </div>
    </div>
  );
}
```

---

## 📁 Files Created/Modified

### Created
- `src/components/aceternity/frost-glass-card.tsx` — Pointer-tracking frosted glass
- `src/components/aceternity/frost-particles.tsx` — Ambient ice crystals
- `src/components/magicui/frost-number-ticker.tsx` — Glass-weighted counter
- `src/components/magicui/frost-reveal.tsx` — Frost formation reveal
- `src/components/magicui/frost-border-beam.tsx` — Edge refraction beam
- `src/components/magicui/frost-shimmer-button.tsx` — Frosted glass CTA
- `src/components/magicui/index.ts` — Export file
- `FROST_ANIMATIONS_GUIDE.md` — This guide

### Modified
- `src/utils/animations.ts` — Added frost springs + variants
- `src/index.css` — Added `frostParticleDrift`, `frostBeamEdge`, `frostBeamSideV` keyframes
- `src/components/aceternity/index.ts` — Exported new components

---

## 🎯 Perfect-Fit Components

| User Need | Component | Why It Fits |
|-----------|-----------|-------------|
| Glass panels with pointer tracking | `FrostGlassCard` | Tilts like ice slab, refraction glow follows cursor |
| Ambient drift (hero backgrounds) | `FrostParticles` | Randomized drift — never robotic |
| Counters with settle | `FrostNumberTicker` | Heavy spring lands like ice settling |
| Content reveals | `FrostReveal` | Materializes like frost forming |
| Edge refraction | `FrostBorderBeam` | Light traveling around panel rim |
| Glass CTAs | `FrostShimmerButton` | Sheen on hover, tactile press |

---

## 🌟 Key Improvements

1. **Organic Motion:** All springs have mass + overshoot (glass-weighted)
2. **No Lockstep:** Randomized durations/delays in particles
3. **GPU-Only:** Zero repaints (transform/opacity only)
4. **Performance Mode:** Animations disabled for low-memory devices
5. **Reduced Motion:** `prefers-reduced-motion` respected
6. **Zero React Overhead:** CSS vars + RAF throttling

---

## 🎬 Next Steps

To start using the new animations:

1. Import the components you need:
   ```tsx
   import { FrostGlassCard, FrostParticles } from '@/components/aceternity';
   import { FrostNumberTicker } from '@/components/magicui';
   ```

2. Replace robotic animations:
   ```tsx
   {/* Old */}
   <div className="animate-spin" />

   {/* New */}
   <FrostNumberTicker value={42} />
   ```

3. For pointer-heavy components, use `FrostGlassCard`:
   ```tsx
   <FrostGlassCard>
     {/* Your content */}
   </FrostGlassCard>
   ```

---

**Enjoy the organic, frosted glass motion!** 🧊✨
