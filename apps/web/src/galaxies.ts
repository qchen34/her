// Local galaxy catalog for mood-aware daily artwork themes.
import type { MoodTag } from './nebula';

export type GalaxyProfile = {
  id: string;
  name: string;
  subtitle: string;
  realismNotes: string;
  viewPerspective: string;
  preferredTiltDeg: number;
  dominantMood: MoodTag;
  shapeBias: 'spiral' | 'elliptical' | 'irregular' | 'ring';
  hasCompanionCore: boolean;
  companionCoreStrength: number;
  hasTidalBridge: boolean;
  tidalBridgeStrength: number;
  hueOffset: number;
  speedFactor: number;
  spreadXFactor: number;
  spreadYFactor: number;
  glowFactor: number;
};

export const GALAXY_CATALOG: GalaxyProfile[] = [
  {
    id: 'andromeda',
    name: 'Andromeda',
    subtitle: 'M31 Spiral Galaxy',
    realismNotes: '大尺度盘状螺旋结构，核球偏黄白，外围臂区偏冷蓝并带细弱尘带。',
    viewPerspective: '30度俯视（从上方向下观察）',
    preferredTiltDeg: 30,
    dominantMood: 'hopeful',
    shapeBias: 'spiral',
    hasCompanionCore: false,
    companionCoreStrength: 0,
    hasTidalBridge: false,
    tidalBridgeStrength: 0,
    hueOffset: 8,
    speedFactor: 1.05,
    spreadXFactor: 1.1,
    spreadYFactor: 0.9,
    glowFactor: 1.08
  },
  {
    id: 'sombrero',
    name: 'Sombrero',
    subtitle: 'M104 Lenticular Halo',
    realismNotes: '明亮核球与显著尘埃暗带并存，整体像帽檐结构，边缘光晕平滑。',
    viewPerspective: '30度俯视（从上方向下观察）',
    preferredTiltDeg: 30,
    dominantMood: 'reflective',
    shapeBias: 'ring',
    hasCompanionCore: false,
    companionCoreStrength: 0,
    hasTidalBridge: false,
    tidalBridgeStrength: 0,
    hueOffset: -6,
    speedFactor: 0.86,
    spreadXFactor: 1.2,
    spreadYFactor: 0.62,
    glowFactor: 0.9
  },
  {
    id: 'whirlpool',
    name: 'Whirlpool',
    subtitle: 'M51 Tidal Spiral',
    realismNotes:
      '典型正面双臂螺旋，主盘臂区可见红色恒星形成结节，伴星 NGC 5195 核心偏暖白，潮汐桥连接两者。',
    viewPerspective: '30度俯视（从上方向下观察）',
    preferredTiltDeg: 30,
    dominantMood: 'playful',
    shapeBias: 'spiral',
    hasCompanionCore: true,
    companionCoreStrength: 0.88,
    hasTidalBridge: true,
    tidalBridgeStrength: 0.82,
    hueOffset: 14,
    speedFactor: 1.16,
    spreadXFactor: 1.22,
    spreadYFactor: 0.82,
    glowFactor: 1.15
  },
  {
    id: 'triangulum',
    name: 'Triangulum',
    subtitle: 'M33 Diffuse Spiral',
    realismNotes: '盘面松散且低表面亮度，臂结构细碎，整体更轻薄、偏雾状蓝白。',
    viewPerspective: '30度俯视（从上方向下观察）',
    preferredTiltDeg: 30,
    dominantMood: 'calm',
    shapeBias: 'elliptical',
    hasCompanionCore: false,
    companionCoreStrength: 0,
    hasTidalBridge: false,
    tidalBridgeStrength: 0,
    hueOffset: 2,
    speedFactor: 0.82,
    spreadXFactor: 0.95,
    spreadYFactor: 1.02,
    glowFactor: 0.92
  },
  {
    id: 'centaurusA',
    name: 'Centaurus A',
    subtitle: 'NGC 5128 Dust Lane',
    realismNotes: '椭圆星系主体被深色尘带切开，中心活动强，亮核与暗带形成强对比。',
    viewPerspective: '30度俯视（从上方向下观察）',
    preferredTiltDeg: 30,
    dominantMood: 'sensitive',
    shapeBias: 'irregular',
    hasCompanionCore: false,
    companionCoreStrength: 0,
    hasTidalBridge: false,
    tidalBridgeStrength: 0,
    hueOffset: -10,
    speedFactor: 0.92,
    spreadXFactor: 1.08,
    spreadYFactor: 0.74,
    glowFactor: 0.96
  }
];

