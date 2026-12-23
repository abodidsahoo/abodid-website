import * as THREE from "three";

export type TextureTier = 0 | 1 | 2;

export interface DecodedTextureEntry {
  texture: THREE.Texture;
  tier: TextureTier;
  url: string;
}

const PROXY_PATH = "/api/image-palette-proxy?url=";

function isLocalOrigin(): boolean {
  if (typeof window === "undefined") return false;
  const host = window.location.hostname;
  return host === "localhost" || host === "127.0.0.1" || host.endsWith(".local");
}

function buildProxyUrl(url: string): string {
  return `${PROXY_PATH}${encodeURIComponent(url)}`;
}

function canProxyUrl(url: string): boolean {
  try {
    const parsed = new URL(url);
    return (
      parsed.protocol === "https:" &&
      (parsed.hostname === "assets.abodid.com" ||
        parsed.hostname === "images.unsplash.com" ||
        parsed.hostname.endsWith(".supabase.co"))
    );
  } catch {
    return false;
  }
}

/**
 * Resolves the best URL candidates for WebGL texture fetching.
 * Production uses direct R2 CDN (zero serverless overhead); localhost or CORS
 * errors fall back automatically to the same-origin caching proxy.
 */
function resolveFetchCandidates(url: string): string[] {
  if (!url) return [];
  if (url.startsWith("/") || url.startsWith("data:") || url.startsWith("blob:")) {
    return [url];
  }
  if (!canProxyUrl(url)) {
    return [url];
  }
  if (isLocalOrigin()) {
    return [buildProxyUrl(url)];
  }
  return [url, buildProxyUrl(url)];
}

// Shared in-memory blob cache so re-shuffling reloads already-fetched images in ~2ms
// without waiting on the network again (bounded FIFO to keep RAM lean).
const MAX_BLOB_CACHE = 260;
const blobCache = new Map<string, Blob>();

function getCachedBlob(url: string): Blob | null {
  const hit = blobCache.get(url);
  if (!hit) return null;
  // Refresh LRU order
  blobCache.delete(url);
  blobCache.set(url, hit);
  return hit;
}

function setCachedBlob(url: string, blob: Blob): void {
  if (blobCache.has(url)) blobCache.delete(url);
  blobCache.set(url, blob);
  if (blobCache.size > MAX_BLOB_CACHE) {
    const oldestKey = blobCache.keys().next().value;
    if (oldestKey) blobCache.delete(oldestKey);
  }
}

async function decodeImageBitmap(
  url: string,
  signal: AbortSignal,
  maxDimension?: number,
): Promise<ImageBitmap | HTMLImageElement> {
  const decodeBlob = async (blob: Blob): Promise<ImageBitmap | HTMLImageElement> => {
    if (typeof createImageBitmap === "function") {
      const bitmapOptions: ImageBitmapOptions = {
        imageOrientation: "flipY",
        premultiplyAlpha: "none",
        colorSpaceConversion: "default",
      };
      if (maxDimension) {
        bitmapOptions.resizeWidth = maxDimension;
        bitmapOptions.resizeQuality = "medium";
      }
      try {
        return await createImageBitmap(blob, bitmapOptions);
      } catch {
        return await createImageBitmap(blob, { imageOrientation: "flipY" });
      }
    }

    return await new Promise<HTMLImageElement>((resolve, reject) => {
      const objectUrl = URL.createObjectURL(blob);
      const img = new Image();
      img.decoding = "async";
      img.crossOrigin = "anonymous";
      const cleanup = () => URL.revokeObjectURL(objectUrl);
      img.onload = () => {
        cleanup();
        resolve(img);
      };
      img.onerror = (err) => {
        cleanup();
        reject(err);
      };
      img.src = objectUrl;
    });
  };

  // Instant cache hit on reshuffle!
  const cached = getCachedBlob(url);
  if (cached) {
    if (signal.aborted) throw new DOMException("Aborted", "AbortError");
    return decodeBlob(cached);
  }

  const candidates = resolveFetchCandidates(url);
  let lastError: unknown = null;

  for (const candidate of candidates) {
    try {
      const response = await fetch(candidate, {
        mode: candidate.startsWith("/") ? "same-origin" : "cors",
        signal,
      });
      if (!response.ok) {
        throw new Error(`HTTP ${response.status}`);
      }
      const blob = await response.blob();
      if (signal.aborted) {
        throw new DOMException("Aborted", "AbortError");
      }
      setCachedBlob(url, blob);
      return await decodeBlob(blob);
    } catch (error) {
      if (signal.aborted) throw error;
      lastError = error;
    }
  }

  throw lastError || new Error("Failed to decode image");
}

function configureTexture(
  texture: THREE.Texture,
  maxAnisotropy: number,
  isBitmap: boolean,
): THREE.Texture {
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = Math.min(16, maxAnisotropy || 8);
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.magFilter = THREE.LinearFilter;
  texture.generateMipmaps = true;
  texture.wrapS = THREE.ClampToEdgeWrapping;
  texture.wrapT = THREE.ClampToEdgeWrapping;
  // ImageBitmap decoded with imageOrientation: 'flipY' should NOT flip again in WebGL.
  texture.flipY = !isBitmap;
  texture.needsUpdate = true;
  return texture;
}

/**
 * Generates a subtle procedural matte-paper micro-grain roughness map shared by all cards
 * so the spotlight glides realistically across tactile artwork surfaces.
 */
export function createPaperRoughnessTexture(): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");

  if (ctx) {
    const imageData = ctx.createImageData(size, size);
    const data = imageData.data;
    // Centered around ~0.68 roughness (value ~172) for soft satin-matte archival paper
    // without harsh specular hotspot glare on bright photographs.
    let seed = 13379;
    const nextRand = () => {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return seed / 4294967296;
    };

    for (let i = 0; i < data.length; i += 4) {
      const fine = (nextRand() - 0.5) * 32;
      const val = Math.max(145, Math.min(205, Math.round(172 + fine)));
      data[i] = val;
      data[i + 1] = val;
      data[i + 2] = val;
      data[i + 3] = 255;
    }
    ctx.putImageData(imageData, 0, 0);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(2, 2);
  tex.needsUpdate = true;
  return tex;
}

/**
 * Creates a lightweight tinted placeholder texture from the item's dominant color
 * so cards entering the far perimeter never appear blank while tier-1 decodes.
 */
export function createColorPlaceholderTexture(hex: string): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = 16;
  canvas.height = 16;
  const ctx = canvas.getContext("2d");
  if (ctx) {
    const base = hex && /^#?[0-9a-f]{6}$/i.test(hex)
      ? (hex.startsWith("#") ? hex : `#${hex}`)
      : "#1a1f1a";
    const grad = ctx.createLinearGradient(0, 0, 16, 16);
    grad.addColorStop(0, base);
    grad.addColorStop(1, "#0d110d");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 16, 16);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.minFilter = THREE.LinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.needsUpdate = true;
  return tex;
}

interface PendingJob {
  cardIndex: number;
  tier: 1 | 2;
  url: string;
  priority: number;
}

interface ReadyUpload {
  cardIndex: number;
  tier: 1 | 2;
  url: string;
  source: ImageBitmap | HTMLImageElement;
  isBitmap: boolean;
}

export interface TextureReadyCallback {
  (
    cardIndex: number,
    texture: THREE.Texture,
    tier: 1 | 2,
    previousTexture: THREE.Texture | null,
  ): void;
}

/**
 * Look-ahead texture streaming queue.
 * - Decodes off-main-thread via `createImageBitmap`
 * - Caps concurrent network decodes so fast drags don't starve bandwidth
 * - Caps GPU texture uploads to 2-3 per animation frame to prevent WebGL stutter
 * - Tracks and disposes textures that fall far behind the camera
 */
export class PredictiveTextureQueue {
  private readonly maxAnisotropy: number;
  private readonly maxConcurrentFetches: number;
  private readonly maxUploadsPerFrame: number;

  private activeControllers = new Map<string, AbortController>();
  private queuedJobs = new Map<string, PendingJob>();
  private readyUploads: ReadyUpload[] = [];
  private liveTextures = new Map<number, DecodedTextureEntry>();
  private failedKeys = new Set<string>();
  private disposed = false;

  constructor(options?: {
    maxAnisotropy?: number;
    maxConcurrentFetches?: number;
    maxUploadsPerFrame?: number;
  }) {
    this.maxAnisotropy = options?.maxAnisotropy ?? 4;
    this.maxConcurrentFetches = options?.maxConcurrentFetches ?? 5;
    this.maxUploadsPerFrame = options?.maxUploadsPerFrame ?? 2;
  }

  private jobKey(cardIndex: number, tier: 1 | 2): string {
    return `${cardIndex}:${tier}`;
  }

  getTier(cardIndex: number): TextureTier {
    return this.liveTextures.get(cardIndex)?.tier ?? 0;
  }

  request(cardIndex: number, tier: 1 | 2, url: string, priority: number): void {
    if (this.disposed || !url) return;
    const current = this.liveTextures.get(cardIndex);
    if (current && current.tier >= tier) return;

    const key = this.jobKey(cardIndex, tier);
    if (this.failedKeys.has(key) || this.activeControllers.has(key)) return;
    if (this.readyUploads.some((item) => item.cardIndex === cardIndex && item.tier >= tier)) {
      return;
    }

    const existing = this.queuedJobs.get(key);
    if (existing) {
      // Lower number = higher priority (closer / ahead of trajectory).
      if (priority < existing.priority) existing.priority = priority;
      return;
    }

    this.queuedJobs.set(key, { cardIndex, tier, url, priority });
    this.pump();
  }

  /**
   * Uploads up to `maxUploadsPerFrame` decoded bitmaps to GPU textures inside `useFrame`.
   */
  flushUploads(onReady: TextureReadyCallback): number {
    if (this.disposed || this.readyUploads.length === 0) return 0;

    let uploaded = 0;
    while (uploaded < this.maxUploadsPerFrame && this.readyUploads.length > 0) {
      const next = this.readyUploads.shift()!;
      const existing = this.liveTextures.get(next.cardIndex);
      if (existing && existing.tier >= next.tier) {
        if (next.isBitmap && "close" in next.source) {
          next.source.close();
        }
        continue;
      }

      const texture = configureTexture(
        new THREE.Texture(next.source as TexImageSource),
        this.maxAnisotropy,
        next.isBitmap,
      );

      this.liveTextures.set(next.cardIndex, {
        texture,
        tier: next.tier,
        url: next.url,
      });

      onReady(next.cardIndex, texture, next.tier, existing?.texture ?? null);
      uploaded += 1;
    }

    return uploaded;
  }

  /**
   * Releases GPU memory for cards that have drifted far behind/away from the camera.
   */
  evict(cardIndex: number, onEvict?: (cardIndex: number) => void): void {
    // Cancel in-flight jobs for this card
    for (const tier of [1, 2] as const) {
      const key = this.jobKey(cardIndex, tier);
      this.queuedJobs.delete(key);
      const ctrl = this.activeControllers.get(key);
      if (ctrl) {
        ctrl.abort();
        this.activeControllers.delete(key);
      }
    }

    // Close any un-uploaded ImageBitmaps for this card
    for (let i = this.readyUploads.length - 1; i >= 0; i -= 1) {
      if (this.readyUploads[i].cardIndex === cardIndex) {
        const entry = this.readyUploads.splice(i, 1)[0];
        if (entry.isBitmap && "close" in entry.source) {
          entry.source.close();
        }
      }
    }

    const live = this.liveTextures.get(cardIndex);
    if (live) {
      this.liveTextures.delete(cardIndex);
      onEvict?.(cardIndex);
      // Dispose after consumer has swapped off the texture reference.
      requestAnimationFrame(() => {
        const image = live.texture.image as { close?: () => void } | undefined;
        live.texture.dispose();
        if (image && typeof image.close === "function") {
          image.close();
        }
      });
    }
  }

  private pump(): void {
    if (this.disposed) return;
    while (
      this.activeControllers.size < this.maxConcurrentFetches &&
      this.queuedJobs.size > 0
    ) {
      let bestKey = "";
      let bestJob: PendingJob | null = null;
      for (const [key, job] of this.queuedJobs.entries()) {
        if (!bestJob || job.priority < bestJob.priority) {
          bestJob = job;
          bestKey = key;
        }
      }
      if (!bestJob) break;
      this.queuedJobs.delete(bestKey);

      const controller = new AbortController();
      this.activeControllers.set(bestKey, controller);
      const maxDim = bestJob.tier === 1 ? 160 : undefined;

      decodeImageBitmap(bestJob.url, controller.signal, maxDim)
        .then((source) => {
          const isBitmap =
            typeof ImageBitmap !== "undefined" && source instanceof ImageBitmap;
          if (this.disposed || controller.signal.aborted) {
            if (isBitmap) source.close();
            return;
          }
          this.readyUploads.push({
            cardIndex: bestJob!.cardIndex,
            tier: bestJob!.tier,
            url: bestJob!.url,
            source,
            isBitmap,
          });
        })
        .catch(() => {
          if (!controller.signal.aborted && !this.disposed) {
            this.failedKeys.add(bestKey);
          }
        })
        .finally(() => {
          this.activeControllers.delete(bestKey);
          this.pump();
        });
    }
  }

  /**
   * Aborts stale in-flight jobs and clears slot state so reshuffling immediately
   * fetches and uploads every newly assigned card texture (using the blob cache
   * for already-downloaded URLs).
   */
  reset(): void {
    for (const ctrl of this.activeControllers.values()) {
      ctrl.abort();
    }
    this.activeControllers.clear();
    this.queuedJobs.clear();
    this.failedKeys.clear();
    for (const upload of this.readyUploads) {
      if (upload.isBitmap && "close" in upload.source) {
        upload.source.close();
      }
    }
    this.readyUploads = [];
    const oldTextures = Array.from(this.liveTextures.values());
    this.liveTextures.clear();
    // Dispose old textures on the next frame after consumer swaps meshes.
    if (oldTextures.length > 0) {
      requestAnimationFrame(() => {
        for (const entry of oldTextures) {
          const image = entry.texture.image as { close?: () => void } | undefined;
          entry.texture.dispose();
          if (image && typeof image.close === "function") {
            image.close();
          }
        }
      });
    }
  }

  dispose(): void {
    this.disposed = true;
    this.reset();
  }
}
