export interface FloatingMoodboardItem {
  id: string;
  title: string;
  imageUrl: string;
  thumbnailUrl: string;
  originalUrl: string;
  aspectRatio: number;
  tags: string[];
  sourceUrl: string;
  artistName: string;
  dominantHex: string;
  paletteHex: string[];
}

export interface PlacedCard {
  index: number;
  item: FloatingMoodboardItem;
  /** Unit direction on the 360° sphere, evenly distributed across all 8 radial rings */
  direction: [number, number, number];
  /** Stratified ring phase in [0, 1) across 8 depth bands */
  logPhase: number;
  /** Base organic local tilt */
  localTilt: [number, number, number];
  aspectRatio: number;
  scale: number;
  isPolaroid: boolean;
  driftPhase: [number, number, number];
  driftSpeed: [number, number, number];
  driftAmp: [number, number, number];
  rotPhase: [number, number, number];
  rotSpeed: [number, number, number];
  rotAmp: [number, number, number];
}

export const SCENE_CONFIG = {
  minRadius: 6.5,
  maxRadius: 120.0,
  /** Depth plane (along -Z) right in the heart of the 3D card universe */
  centerNameZ: -26.0,
  /** Distance in front of the name where a clicked card flies forward */
  focusFrontDist: 12.6,
  spinDamping: 1.85,
  zoomDamping: 4.8,
  zoomWheelSpeed: 0.0005,
  motionBlur: 0.36,
  particleOpacity: 0.28,
} as const;

export const VOID_COLOR = "#070907";
export const FOG_COLOR = "#070907";
