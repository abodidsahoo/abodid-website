import type { FloatingMoodboardItem, PlacedCard } from "./types";

/**
 * Deterministic seeded PRNG (Mulberry32).
 */
export function createSeededRandom(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state += 0x6d2b79f5;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function randRange(rand: () => number, min: number, max: number): number {
  return min + (max - min) * rand();
}

const DEG_TO_RAD = Math.PI / 180;

export interface CardDimensions {
  outerWidth: number;
  outerHeight: number;
  imageWidth: number;
  imageHeight: number;
}

/**
 * Exact mathematically undistorted image aperture & outer frame dimensions.
 */
export function computeCardDimensions(
  aspectRatio: number,
  scale: number,
  isPolaroid: boolean,
): CardDimensions {
  const safeAspect =
    Number.isFinite(aspectRatio) && aspectRatio > 0.25 && aspectRatio < 4.0
      ? aspectRatio
      : 1.0;

  const targetArea = 6.8 * scale * scale;
  let imageHeight = Math.sqrt(targetArea / safeAspect);
  let imageWidth = imageHeight * safeAspect;

  const maxImgDim = (isPolaroid ? 3.2 : 3.7) * Math.max(0.75, scale);
  if (imageWidth > maxImgDim) {
    const k = maxImgDim / imageWidth;
    imageWidth *= k;
    imageHeight *= k;
  }
  if (imageHeight > maxImgDim) {
    const k = maxImgDim / imageHeight;
    imageWidth *= k;
    imageHeight *= k;
  }

  if (!isPolaroid) {
    return {
      outerWidth: imageWidth,
      outerHeight: imageHeight,
      imageWidth,
      imageHeight,
    };
  }

  const sideMargin = Math.max(0.14, Math.min(imageWidth, imageHeight) * 0.068);
  const bottomMargin = sideMargin * 3.1;
  return {
    outerWidth: imageWidth + sideMargin * 2,
    outerHeight: imageHeight + sideMargin + bottomMargin,
    imageWidth,
    imageHeight,
  };
}

/**
 * Populates 180 non-intercutting cards across 10 stratified radial depth rings
 * (18 cards per ring) spanning left, right, top, bottom, and deep Z space so the
 * entire 3D world moves freely and organically around, in front of, and behind the name.
 */
export function generateSpatialLayout(
  items: FloatingMoodboardItem[],
  seed: number,
): PlacedCard[] {
  const rand = createSeededRandom(seed);
  const RINGS = 10;
  const PER_RING = 18;
  const slotCount = Math.min(RINGS * PER_RING, Math.max(items.length, 1));

  const ordered = [...items];
  for (let i = ordered.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rand() * (i + 1));
    [ordered[i], ordered[j]] = [ordered[j], ordered[i]];
  }

  const cards: PlacedCard[] = [];
  const goldenAngle = Math.PI * (3 - Math.sqrt(5));
  // Minimum angular clearance inside the same ring (~22° apart — lush yet non-intercutting)
  const MAX_SAME_RING_DOT = Math.cos(22 * DEG_TO_RAD);

  let cardIndex = 0;
  for (let ring = 0; ring < RINGS && cardIndex < slotCount; ring += 1) {
    const ringPhase = (ring + 0.3) / RINGS;
    const ringDirs: [number, number, number][] = [];

    for (let slot = 0; slot < PER_RING && cardIndex < slotCount; slot += 1) {
      const item = ordered[cardIndex % ordered.length];
      const safeAspect =
        Number.isFinite(item.aspectRatio) && item.aspectRatio > 0.25 && item.aspectRatio < 4.0
          ? item.aspectRatio
          : 1.0;

      const scale = randRange(rand, 0.72, 1.32);
      const isPolaroid = rand() < 0.36;

      let dir: [number, number, number] = [0, 0, -1];
      const ringSpin = ring * 1.47;
      for (let attempt = 0; attempt < 54; attempt += 1) {
        const idx = slot + attempt * 0.41;
        const yNorm = 1 - (((idx % PER_RING) + 0.5) / PER_RING) * 2;
        const y = Math.max(-0.95, Math.min(0.95, yNorm + randRange(rand, -0.1, 0.1)));
        const rSlice = Math.sqrt(1 - y * y);
        const theta = goldenAngle * (slot + attempt) + ringSpin + randRange(rand, -0.3, 0.3);
        const dx = Math.cos(theta) * rSlice;
        const dz = Math.sin(theta) * rSlice;
        const len = Math.hypot(dx, y, dz) || 1;
        const cand: [number, number, number] = [dx / len, y / len, dz / len];

        let clear = true;
        for (let k = 0; k < ringDirs.length; k += 1) {
          const other = ringDirs[k];
          const dot = cand[0] * other[0] + cand[1] * other[1] + cand[2] * other[2];
          if (dot > MAX_SAME_RING_DOT) {
            clear = false;
            break;
          }
        }
        dir = cand;
        if (clear) break;
      }
      ringDirs.push(dir);

      const localTilt: [number, number, number] = [
        randRange(rand, -10, 10) * DEG_TO_RAD,
        randRange(rand, -14, 14) * DEG_TO_RAD,
        randRange(rand, -10, 10) * DEG_TO_RAD,
      ];

      cards.push({
        index: cardIndex,
        item,
        direction: dir,
        logPhase: (ringPhase + randRange(rand, -0.02, 0.02) + 1) % 1,
        localTilt,
        aspectRatio: safeAspect,
        scale,
        isPolaroid,
        driftPhase: [
          randRange(rand, 0, Math.PI * 2),
          randRange(rand, 0, Math.PI * 2),
          randRange(rand, 0, Math.PI * 2),
        ],
        driftSpeed: [
          randRange(rand, 0.16, 0.34),
          randRange(rand, 0.16, 0.36),
          randRange(rand, 0.12, 0.28),
        ],
        driftAmp: [
          randRange(rand, 0.22, 0.52),
          randRange(rand, 0.24, 0.56),
          randRange(rand, 0.18, 0.42),
        ],
        // Lively independent per-card orientation float at distinct speeds!
        rotPhase: [
          randRange(rand, 0, Math.PI * 2),
          randRange(rand, 0, Math.PI * 2),
          randRange(rand, 0, Math.PI * 2),
        ],
        rotSpeed: [
          randRange(rand, 0.14, 0.38),
          randRange(rand, 0.16, 0.42),
          randRange(rand, 0.11, 0.32),
        ],
        rotAmp: [
          randRange(rand, 10, 22) * DEG_TO_RAD,
          randRange(rand, 12, 26) * DEG_TO_RAD,
          randRange(rand, 8, 16) * DEG_TO_RAD,
        ],
      });

      cardIndex += 1;
    }
  }

  return cards;
}
