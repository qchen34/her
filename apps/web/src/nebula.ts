// Daily artwork renderer for Step 5. It supports deterministic daily presets and bounded intra-day evolution.
import type { GalaxyProfile } from './galaxies';

type ParticleShape = 'ring' | 'ribbon' | 'cloud' | 'dual_core' | 'surge';
export type MoodTag = 'calm' | 'hopeful' | 'sensitive' | 'playful' | 'reflective';
export type DailyGalaxyVisualDirectives = {
  shapeDescriptor?: 'spiral' | 'elliptical' | 'irregular' | 'ring';
  blackHoleVisibility?: 'hidden' | 'subtle' | 'visible';
  gasRatio?: number;
  particleRatio?: number;
  motionStyle?: 'drift' | 'swirl' | 'pulse' | 'shear';
  viewTiltDeg?: number;
  palette?: {
    primary?: number;
    secondary?: number;
    accent?: number;
    bgDeep?: string;
    bgMid?: string;
  };
};

type EmotionVector = {
  valence: number;
  arousal: number;
};

type DailyArtworkPreset = {
  dateKey: string;
  userId: string;
  seed: string;
  shape: ParticleShape;
  moodTag: MoodTag;
  emotion: EmotionVector;
  particleCount: number;
  hueShift: number;
  speedScale: number;
  spreadX: number;
  spreadY: number;
  density: number;
};

type Particle = {
  orbit: number;
  phase: number;
  speed: number;
  size: number;
  hue: number;
  alpha: number;
};

type RendererOptions = {
  preset: DailyArtworkPreset;
  galaxy: GalaxyProfile;
};

type EvolutionState = {
  hueOffset: number;
  speedBoost: number;
  spreadBoostX: number;
  spreadBoostY: number;
  densityBoost: number;
  valenceShift: number;
  arousalShift: number;
};

type NebulaController = {
  evolveByMood: (mood: MoodTag) => void;
  setDirectives: (directives: DailyGalaxyVisualDirectives | null) => void;
  setUiStateEffect: (state: 'idle' | 'listening' | 'thinking' | 'speaking' | 'afterglow') => void;
  setAnimationPaused: (paused: boolean) => void;
  dispose: () => void;
};

const SHAPES: ParticleShape[] = ['ring', 'ribbon', 'cloud', 'dual_core', 'surge'];
const MOODS: MoodTag[] = ['calm', 'hopeful', 'sensitive', 'playful', 'reflective'];

function hashString(input: string): number {
  let h = 2166136261;
  for (let i = 0; i < input.length; i += 1) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function mulberry32(seed: number): () => number {
  let t = seed >>> 0;
  return () => {
    t += 0x6d2b79f5;
    let x = Math.imul(t ^ (t >>> 15), t | 1);
    x ^= x + Math.imul(x ^ (x >>> 7), x | 61);
    return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
  };
}

export function resolveDateKey(dateInput?: string): string {
  if (dateInput) {
    return dateInput;
  }
  return new Date().toISOString().slice(0, 10);
}

export function getOrCreateUserId(): string {
  const key = 'her.user.id';
  const existing = window.localStorage.getItem(key);
  if (existing) {
    return existing;
  }
  const generated = `u-${Math.random().toString(36).slice(2, 10)}`;
  window.localStorage.setItem(key, generated);
  return generated;
}

export function generateDailyArtworkPreset(dateKey: string, userId: string): DailyArtworkPreset {
  const seed = `${dateKey}:${userId}`;
  const rand = mulberry32(hashString(seed));
  const valence = rand() * 2 - 1;
  const arousal = rand();

  return {
    dateKey,
    userId,
    seed,
    shape: SHAPES[Math.floor(rand() * SHAPES.length)],
    moodTag: MOODS[Math.floor(rand() * MOODS.length)],
    emotion: { valence, arousal },
    particleCount: 950 + Math.floor(rand() * 700),
    hueShift: 205 + Math.floor(rand() * 70),
    speedScale: 0.65 + rand() * 0.9,
    spreadX: 0.82 + rand() * 0.52,
    spreadY: 0.56 + rand() * 0.58,
    density: 0.78 + rand() * 0.42
  };
}

function makeParticles(preset: DailyArtworkPreset): Particle[] {
  const rand = mulberry32(hashString(`particles:${preset.seed}`));
  return Array.from({ length: preset.particleCount }, (_, i) => ({
    orbit: 0.2 + rand() * 0.95,
    phase: rand() * Math.PI * 2,
    speed: (0.1 + rand() * 0.4) * preset.speedScale,
    size: 0.55 + rand() * 1.9,
    hue: preset.hueShift + (i % 4) * 15 + rand() * 12,
    alpha: (0.12 + rand() * 0.45) * preset.density
  }));
}

function makeBackgroundStars(seed: string, count: number): Array<{ x: number; y: number; r: number; a: number }> {
  const rand = mulberry32(hashString(`stars:${seed}`));
  return Array.from({ length: count }, () => ({
    x: rand(),
    y: rand(),
    r: 0.4 + rand() * 1.2,
    a: 0.14 + rand() * 0.42
  }));
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function applyMoodDelta(evolution: EvolutionState, mood: MoodTag): EvolutionState {
  const next = { ...evolution };

  switch (mood) {
    case 'calm':
      next.speedBoost -= 0.02;
      next.spreadBoostX -= 0.01;
      next.spreadBoostY += 0.01;
      next.densityBoost += 0.01;
      next.valenceShift += 0.02;
      break;
    case 'hopeful':
      next.hueOffset += 2;
      next.speedBoost += 0.02;
      next.densityBoost += 0.02;
      next.valenceShift += 0.04;
      break;
    case 'sensitive':
      next.hueOffset -= 2;
      next.speedBoost -= 0.015;
      next.spreadBoostY += 0.015;
      next.valenceShift -= 0.03;
      break;
    case 'playful':
      next.hueOffset += 3;
      next.speedBoost += 0.045;
      next.spreadBoostX += 0.02;
      next.spreadBoostY -= 0.01;
      next.arousalShift += 0.04;
      break;
    case 'reflective':
      next.hueOffset -= 1;
      next.speedBoost -= 0.01;
      next.densityBoost += 0.015;
      next.arousalShift -= 0.015;
      break;
    default:
      break;
  }

  return {
    hueOffset: clamp(next.hueOffset, -18, 18),
    speedBoost: clamp(next.speedBoost, -0.18, 0.22),
    spreadBoostX: clamp(next.spreadBoostX, -0.12, 0.16),
    spreadBoostY: clamp(next.spreadBoostY, -0.12, 0.16),
    densityBoost: clamp(next.densityBoost, -0.16, 0.18),
    valenceShift: clamp(next.valenceShift, -0.28, 0.28),
    arousalShift: clamp(next.arousalShift, -0.25, 0.25)
  };
}

export function mountNebula(canvas: HTMLCanvasElement, options: RendererOptions): NebulaController {
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Canvas2D context not available');
  }

  const { preset, galaxy } = options;
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const particles = makeParticles(preset);
  const stars = makeBackgroundStars(preset.seed, 280);
  let evolution: EvolutionState = {
    hueOffset: 0,
    speedBoost: 0,
    spreadBoostX: 0,
    spreadBoostY: 0,
    densityBoost: 0,
    valenceShift: 0,
    arousalShift: 0
  };

  let rafId = 0;
  let width = 0;
  let height = 0;
  let pointerTargetX = 0;
  let pointerTargetY = 0;
  let pointerX = 0;
  let pointerY = 0;
  let pointerEase = 0;
  let pointerActive = false;
  let directives: DailyGalaxyVisualDirectives | null = null;
  let uiSpeedTarget = 0;
  let uiSpeedFactor = 0;
  let isPaused = false;

  const resize = () => {
    width = Math.max(window.innerWidth, 320);
    height = Math.max(window.innerHeight, 320);
    canvas.width = Math.floor(width * dpr);
    canvas.height = Math.floor(height * dpr);
    canvas.style.width = `${width}px`;
    canvas.style.height = `${height}px`;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  };

  const draw = (timeMs: number) => {
    const t = timeMs * 0.001;
    pointerEase += ((pointerActive ? 1 : 0) - pointerEase) * 0.055;
    pointerX += (pointerTargetX - pointerX) * 0.08;
    pointerY += (pointerTargetY - pointerY) * 0.08;
    const liveArousal = clamp(preset.emotion.arousal + evolution.arousalShift, 0, 1);
    const liveValence = clamp(preset.emotion.valence + evolution.valenceShift, -1, 1);
    const liveSpreadX = (preset.spreadX + evolution.spreadBoostX) * galaxy.spreadXFactor;
    const liveSpreadY = (preset.spreadY + evolution.spreadBoostY) * galaxy.spreadYFactor;
    const liveSpeedScale = (preset.speedScale + evolution.speedBoost) * galaxy.speedFactor;
    const liveDensity = preset.density + evolution.densityBoost;
    const liveHueOffset = evolution.hueOffset + galaxy.hueOffset;
    const gasRatio = clamp(directives?.gasRatio ?? 0.58, 0.2, 0.9);
    const particleRatio = clamp(directives?.particleRatio ?? 0.42, 0.1, 1);
    const motionStyle = directives?.motionStyle ?? 'swirl';
    const shapeDescriptor = directives?.shapeDescriptor ?? galaxy.shapeBias;
    uiSpeedFactor += (uiSpeedTarget - uiSpeedFactor) * 0.05;
    const cx = width * 0.5;
    const cy = height * 0.5;
    const base = Math.min(width, height) * 0.26;
    const tiltDeg = clamp(directives?.viewTiltDeg ?? 30, 18, 45);
    const tiltScaleY = Math.cos((tiltDeg * Math.PI) / 180);
    const tiltSkew = 0.04;
    const lift = base * 0.04;
    const projectPoint = (px: number, py: number): { x: number; y: number } => {
      const dx = px - cx;
      const dy = py - cy;
      return {
        x: cx + dx + dy * tiltSkew,
        y: cy + dy * tiltScaleY - lift
      };
    };
    const baseMotionBoost = motionStyle === 'pulse' ? 1.1 : motionStyle === 'shear' ? 0.9 : motionStyle === 'drift' ? 0.84 : 1;
    const motionBoost = baseMotionBoost * (1 + uiSpeedFactor * 0.42);
    const speedScaleWithUi = liveSpeedScale * (1 + uiSpeedFactor * 0.5);
    const materialAlphaScale = 0.84 + gasRatio * 0.16;

    const bg = ctx.createRadialGradient(
      cx * 0.95,
      cy * 0.9,
      base * 0.18,
      cx,
      cy,
      Math.max(width, height) * 0.78
    );
    bg.addColorStop(0, directives?.palette?.bgMid ?? '#111a38');
    bg.addColorStop(0.45, '#090f22');
    bg.addColorStop(0.82, directives?.palette?.bgDeep ?? '#03070f');
    bg.addColorStop(1, '#000205');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, width, height);

    for (const s of stars) {
      const twinkle = 0.75 + 0.25 * Math.sin(t * 0.6 + s.x * 20 + s.y * 14);
      ctx.fillStyle = `rgba(210,225,255,${s.a * twinkle})`;
      ctx.beginPath();
      ctx.arc(s.x * width, s.y * height, s.r, 0, Math.PI * 2);
      ctx.fill();
    }

    const haze = ctx.createRadialGradient(cx, cy, base * 0.25, cx, cy, base * 2.2);
    haze.addColorStop(0, 'rgba(110, 135, 255, 0.09)');
    haze.addColorStop(0.5, 'rgba(100, 78, 220, 0.06)');
    haze.addColorStop(1, 'rgba(70, 100, 200, 0)');
    ctx.fillStyle = haze;
    ctx.fillRect(0, 0, width, height);

    // Unify central language with tiny circles: no visible black-hole disk.
    const corePulse = 0.9 + 0.1 * Math.sin(t * 0.45 + liveArousal * 3);
    const coreR = base * (0.082 + liveArousal * 0.02);
    const gasTilt = 0.62 + liveArousal * 0.08;
    const gasOuter = base * (0.35 + liveArousal * 0.06);
    const gasInner = base * (0.1 + liveArousal * 0.018);
    const ringHue = directives?.palette?.secondary ?? 232;
    const accentHue = directives?.palette?.accent ?? 286;
    const gasParticles = 400 + Math.floor(420 * gasRatio);
    for (let i = 0; i < gasParticles; i += 1) {
      const p = i / gasParticles;
      const swirl = t * (0.11 + 0.06 * motionBoost) + p * Math.PI * 8;
      const orbit = gasInner + (gasOuter - gasInner) * ((i % 17) / 16);
      const rx = orbit;
      const ry = orbit * gasTilt;
      const jitter = Math.sin(t * 0.7 + i * 0.37) * base * 0.006;
      const x = cx + Math.cos(swirl) * (rx + jitter);
      const y = cy + Math.sin(swirl) * (ry + jitter * 0.6);
      const size = 0.4 + (i % 5) * 0.14;
      const alpha = (0.09 + ((i % 11) / 11) * 0.09) * gasRatio * corePulse * materialAlphaScale;
      const hue = i % 6 === 0 ? accentHue : ringHue;
      const projectedGas = projectPoint(x, y);
      ctx.fillStyle = `hsla(${hue + liveHueOffset}, 88%, ${58 + liveValence * 7}%, ${alpha})`;
      ctx.beginPath();
      ctx.arc(projectedGas.x, projectedGas.y, size, 0, Math.PI * 2);
      ctx.fill();
    }

    // Bright central aggregate: dense glowing cluster (inner gather, outer diffuse).
    const centralClusterCount = 560 + Math.floor(360 * gasRatio);
    const centralPrimary = directives?.palette?.primary ?? 228;
    const centralAccent = directives?.palette?.accent ?? 272;
    for (let i = 0; i < centralClusterCount; i += 1) {
      const u = ((Math.sin(i * 18.337 + 0.73) * 43758.5453) % 1 + 1) % 1;
      const v = ((Math.sin(i * 7.173 + 2.11) * 24634.6345) % 1 + 1) % 1;
      const theta = u * Math.PI * 2 + t * (0.15 + motionBoost * 0.03);
      const radial = -Math.log(Math.max(0.0001, v)); // no hard boundary, natural long tail
      const rRaw = radial * base * 0.22;
      const r = base * 0.46 * Math.tanh(rRaw / (base * 0.46));
      const px = cx + Math.cos(theta) * r;
      const py = cy + Math.sin(theta) * r * 0.86;
      const projected = projectPoint(px, py);
      const compactness = 1 / (1 + radial * 1.7);
      const edgeFade = 1 - Math.min(1, r / (base * 0.46));
      const dotSize = (0.22 + compactness * 0.66 + edgeFade * 0.18) * 2.05;
      const alpha = (0.06 + compactness * 0.15 + edgeFade * 0.08) * (0.9 + 0.1 * corePulse) * materialAlphaScale;
      const centralHue = centralPrimary * (1 - compactness) + centralAccent * compactness;
      ctx.fillStyle = `hsla(${centralHue + (i % 3) + liveHueOffset}, 74%, ${76 + compactness * 12}%, ${alpha})`;
      ctx.beginPath();
      ctx.arc(projected.x, projected.y, dotSize, 0, Math.PI * 2);
      ctx.fill();
    }

    // Only keep a subtle central void by reducing particles near center.
    const voidGradient = ctx.createRadialGradient(cx, cy, coreR * 0.15, cx, cy, coreR * 1.55);
    voidGradient.addColorStop(0, 'rgba(0,0,0,0.26)');
    voidGradient.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = voidGradient;
    const projectedCore = projectPoint(cx, cy);
    ctx.beginPath();
    ctx.arc(projectedCore.x, projectedCore.y, coreR * 1.9, 0, Math.PI * 2);
    ctx.fill();

    if (galaxy.hasCompanionCore) {
      const cStrength = clamp(galaxy.companionCoreStrength, 0, 1);
      const companionDistance = base * (1.24 + 0.24 * Math.sin(t * 0.08));
      const companionX = cx + companionDistance;
      const companionY = cy - base * 0.5 + Math.cos(t * 0.11) * base * 0.06;
      const companionR = base * (0.128 + cStrength * 0.06);
      const clusterCount = 920 + Math.floor(620 * cStrength);
      for (let i = 0; i < clusterCount; i += 1) {
        // Boundary-less sandy cluster: inner dense, outer naturally diffused.
        const u1 = ((Math.sin(i * 12.9898 + 78.233) * 43758.5453) % 1 + 1) % 1;
        const u2 = ((Math.sin(i * 26.731 + 11.135) * 12741.221) % 1 + 1) % 1;
        const angle = u1 * Math.PI * 2 + t * (0.07 + motionBoost * 0.02);
        const radiusRaw = -Math.log(Math.max(0.0001, u2)) * companionR * 2.4;
        const radius = companionR * 3.2 * Math.tanh(radiusRaw / (companionR * 3.2));
        const pxRaw = companionX + Math.cos(angle) * radius;
        const pyRaw = companionY + Math.sin(angle) * radius * 0.8;
        const projected = projectPoint(pxRaw, pyRaw);
        const radial = radius / (companionR * 1.2);
        const concentration = 1 / (1 + radial * 1.6);
        const edgeFade = 1 - Math.min(1, radius / (companionR * 3.2));
        const dotSize = (0.18 + concentration * 0.42 + edgeFade * 0.14 + (i % 4) * 0.012) * 1.9;
        const alpha = (0.055 + concentration * 0.1 + edgeFade * 0.07) * cStrength * materialAlphaScale;
        const coolPrimary = directives?.palette?.primary ?? 220;
        const coolSecondary = directives?.palette?.secondary ?? 236;
        const hueMix = Math.min(1, radial / 1.8);
        const coolHue = coolPrimary * (1 - hueMix) + coolSecondary * hueMix;
        ctx.fillStyle = `hsla(${coolHue + liveHueOffset}, 58%, ${82 - Math.min(radial, 1.8) * 8}%, ${alpha})`;
        ctx.beginPath();
        ctx.arc(projected.x, projected.y, dotSize, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    if (galaxy.hasTidalBridge) {
      const bStrength = clamp(galaxy.tidalBridgeStrength, 0, 1);
      const bridgeStartX = cx + coreR * 1.4;
      const bridgeStartY = cy - coreR * 0.18;
      const bridgeEndX = cx + base * (1.16 + 0.2 * bStrength);
      const bridgeEndY = cy - base * (0.52 - 0.06 * Math.sin(t * 0.2));
      const ctrl1X = cx + base * 0.34;
      const ctrl1Y = cy - base * (0.16 + 0.05 * Math.cos(t * 0.25));
      const ctrl2X = cx + base * 0.88;
      const ctrl2Y = cy - base * (0.44 + 0.03 * Math.sin(t * 0.22));

      const bridgeDots = 420 + Math.floor(520 * bStrength);
      for (let i = 0; i < bridgeDots; i += 1) {
        const u = i / bridgeDots;
        const inv = 1 - u;
        const x =
          inv ** 3 * bridgeStartX +
          3 * inv ** 2 * u * ctrl1X +
          3 * inv * u ** 2 * ctrl2X +
          u ** 3 * bridgeEndX;
        const y =
          inv ** 3 * bridgeStartY +
          3 * inv ** 2 * u * ctrl1Y +
          3 * inv * u ** 2 * ctrl2Y +
          u ** 3 * bridgeEndY;
        const widthNoise = (Math.sin(t * 1.1 + i * 0.29) + Math.cos(i * 0.19)) * base * 0.012;
        const pxRaw = x + widthNoise;
        const pyRaw = y + widthNoise * 0.48;
        const projected = projectPoint(pxRaw, pyRaw);
        const dotSize = 0.32 + (i % 5) * 0.1;
        const alpha = (0.06 + ((i % 13) / 13) * 0.11) * bStrength * materialAlphaScale;
        const hue = directives?.palette?.secondary ?? 228;
        ctx.fillStyle = `hsla(${hue + liveHueOffset}, 76%, ${66 + (i % 7)}%, ${alpha})`;
        ctx.beginPath();
        ctx.arc(projected.x, projected.y, dotSize, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    ctx.save();
    ctx.globalCompositeOperation = 'screen';

    for (const p of particles) {
      const wave = Math.sin(t * (0.72 + liveArousal) * motionBoost + p.phase * 1.3) * 0.28;
      const drift = Math.cos(t * 0.5 + p.phase * 0.75) * 0.22;
      const radius = base * (0.45 + p.orbit + wave * 0.14);
      const angle = p.phase + t * p.speed * speedScaleWithUi + drift;
      const shapeBias = (() => {
        switch (preset.shape) {
          case 'ring':
            return { x: 1.18, y: 0.76 };
          case 'ribbon':
            return { x: 1.45, y: 0.48 };
          case 'cloud':
            return { x: 1.05, y: 0.92 };
          case 'dual_core':
            return { x: 1.25, y: 0.68 };
          case 'surge':
            return { x: 1.55, y: 0.62 };
          default:
            return { x: 1.2, y: 0.72 };
        }
      })();
      const galaxyBias = (() => {
        switch (shapeDescriptor) {
          case 'spiral':
            return { x: 1.12, y: 0.88 };
          case 'elliptical':
            return { x: 0.96, y: 1.04 };
          case 'irregular':
            return { x: 1.18, y: 0.78 };
          case 'ring':
            return { x: 1.22, y: 0.66 };
          default:
            return { x: 1, y: 1 };
        }
      })();
      const x = cx + Math.cos(angle) * radius * shapeBias.x * liveSpreadX;
      const y = cy + Math.sin(angle * 1.04) * radius * shapeBias.y * liveSpreadY;
      const dualCoreOffset = preset.shape === 'dual_core' ? Math.sin(p.phase * 2 + t * 0.25) * base * 0.18 : 0;
      let interactionX = 0;
      let interactionY = 0;
      const projectedParticle = projectPoint(cx + (x - cx) * galaxyBias.x + dualCoreOffset, cy + (y - cy) * galaxyBias.y);
      if (pointerEase > 0.01) {
        const dx = projectedParticle.x - pointerX;
        const dy = projectedParticle.y - pointerY;
        const dist = Math.sqrt(dx * dx + dy * dy);
        const influenceRadius = base * 0.9;
        if (dist < influenceRadius) {
          const norm = dist > 0.001 ? 1 / dist : 0;
          const strength = (1 - dist / influenceRadius) ** 2 * pointerEase;
          const swirl = Math.sin(t * 1.4 + p.phase * 3.1) * 3.2;
          interactionX = dx * norm * strength * 10 - dy * norm * strength * swirl;
          interactionY = dy * norm * strength * 10 + dx * norm * strength * swirl;
        }
      }

      const glow = (0.9 + 0.65 * Math.sin(t * (1 + liveArousal * 0.75) + p.phase * 2.2)) * galaxy.glowFactor;
      const lightness = 72 + liveValence * 6;
      const alpha = clamp(p.alpha * liveDensity * particleRatio * 0.98, 0.06, 0.76);
      const primaryHue = directives?.palette?.primary ?? p.hue;
      const secondaryHue = directives?.palette?.secondary ?? p.hue + 18;
      const accentHue = directives?.palette?.accent ?? p.hue + 34;
      const radialMix = clamp((radius - base * 0.45) / (base * 0.95), 0, 1);
      const particleHue = radialMix > 0.66 ? secondaryHue : radialMix < 0.22 ? accentHue : primaryHue;
      ctx.fillStyle = `hsla(${particleHue + liveHueOffset}, 92%, ${lightness}%, ${alpha * glow * 0.62})`;
      ctx.beginPath();
      ctx.arc(
        projectedParticle.x + interactionX,
        projectedParticle.y + interactionY,
        p.size * (0.88 + 0.12 * glow),
        0,
        Math.PI * 2
      );
      ctx.fill();
    }

    ctx.restore();

    const vignette = ctx.createRadialGradient(cx, cy, base * 0.35, cx, cy, Math.max(width, height) * 0.85);
    vignette.addColorStop(0, 'rgba(0, 0, 0, 0)');
    vignette.addColorStop(1, 'rgba(0, 0, 0, 0.56)');
    ctx.fillStyle = vignette;
    ctx.fillRect(0, 0, width, height);
    if (isPaused) {
      rafId = 0;
      return;
    }
    rafId = requestAnimationFrame(draw);
  };

  resize();
  rafId = requestAnimationFrame(draw);
  window.addEventListener('resize', resize);
  const onPointerMove = (event: PointerEvent) => {
    pointerTargetX = event.clientX;
    pointerTargetY = event.clientY;
    pointerActive = true;
  };
  const onPointerLeave = () => {
    pointerActive = false;
  };
  window.addEventListener('pointermove', onPointerMove);
  window.addEventListener('pointerleave', onPointerLeave);

  return {
    evolveByMood: (mood: MoodTag) => {
      evolution = applyMoodDelta(evolution, mood);
    },
    setDirectives: (nextDirectives: DailyGalaxyVisualDirectives | null) => {
      directives = nextDirectives;
    },
    setUiStateEffect: (state) => {
      uiSpeedTarget = state === 'thinking' ? 1 : state === 'listening' ? 0.38 : state === 'afterglow' ? 0.2 : 0;
    },
    setAnimationPaused: (paused: boolean) => {
      if (isPaused === paused) {
        return;
      }
      isPaused = paused;
      if (isPaused) {
        cancelAnimationFrame(rafId);
        rafId = 0;
        return;
      }
      if (!rafId) {
        rafId = requestAnimationFrame(draw);
      }
    },
    dispose: () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('resize', resize);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerleave', onPointerLeave);
    }
  };
}
