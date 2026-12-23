import React, { useEffect, useMemo, useRef } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import * as THREE from "three";
import { SCENE_CONFIG } from "./types";

/**
 * Single reversible toggle for the full-width 3D "Abodid Sahoo" text + tagline plane.
 * Set to `false` (or visit `?name=0`) to remove instantly without touching the rest of the scene.
 */
export const SHOW_CENTER_NAME = true;

interface CenterNamePlaneProps {
  motionRef: React.MutableRefObject<{
    velYaw: number;
    velPitch: number;
    dampedNdcX: number;
    dampedNdcY: number;
  }>;
  reducedMotion: boolean;
}

const TEX_W = 3200;
const TEX_H = 820;

function buildHighFidelityNameTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = TEX_W;
  canvas.height = TEX_H;
  const ctx = canvas.getContext("2d");

  if (ctx) {
    ctx.clearRect(0, 0, TEX_W, TEX_H);
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = "high";

    // Primary bold wordmark: Abodid Sahoo
    ctx.fillStyle = "#f5f3ee";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.font = '700 426px "Satoshi-Bold", "Satoshi-Variable", ui-sans-serif, sans-serif';
    ctx.letterSpacing = "-12px";
    ctx.fillText("Abodid Sahoo", TEX_W / 2, 330);

    // Whisper-thin small tagline below the name
    ctx.fillStyle = "rgba(245, 243, 238, 0.78)";
    ctx.font = '300 72px "Satoshi-Light", "Satoshi-Variable", ui-sans-serif, sans-serif';
    ctx.letterSpacing = "3px";
    ctx.fillText("Tastemaker for the bold ones.", TEX_W / 2, 625);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = Math.min(16, maxAnisotropy || 8);
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.generateMipmaps = true;
  tex.needsUpdate = true;
  return tex;
}

/**
 * High-fidelity, subpixel-smooth, borderless "Abodid Sahoo" typography + thin tagline
 * placed physically inside 3D space at `z = SCENE_CONFIG.centerNameZ` (-26.0):
 * - Smooth alpha blending (NO `alphaTest` hard cutout) so every curved letter is silky smooth.
 * - `depthTest={true}` so closer cards float cleanly in front and deeper cards behind.
 */
export const CenterNamePlane: React.FC<CenterNamePlaneProps> = ({
  motionRef,
  reducedMotion,
}) => {
  const { gl, size, camera } = useThree();
  const meshRef = useRef<THREE.Mesh>(null);

  const texture = useMemo(
    () => buildHighFidelityNameTexture(gl.capabilities.getMaxAnisotropy()),
    [gl],
  );

  useEffect(() => {
    let cancelled = false;
    const repaintWithBrandFont = async () => {
      try {
        if (typeof document !== "undefined" && document.fonts) {
          await Promise.allSettled([
            document.fonts.load('700 426px "Satoshi-Bold"'),
            document.fonts.load('300 72px "Satoshi-Light"'),
            document.fonts.load('700 426px "Satoshi-Variable"'),
          ]);
          await document.fonts.ready;
        }
      } catch {
        // Proceed with best available face
      }
      if (cancelled) return;
      const fresh = buildHighFidelityNameTexture(gl.capabilities.getMaxAnisotropy());
      texture.image = fresh.image;
      texture.needsUpdate = true;
      fresh.dispose();
    };
    repaintWithBrandFont();
    return () => {
      cancelled = true;
      texture.dispose();
    };
  }, [gl, texture]);

  const planeDims = useMemo(() => {
    const persp = camera as THREE.PerspectiveCamera;
    const dist = Math.abs(SCENE_CONFIG.centerNameZ);
    const vFov = (persp.fov * Math.PI) / 180;
    const visH = 2 * dist * Math.tan(vFov * 0.5);
    const visW = visH * (size.width / Math.max(1, size.height));
    const width = visW * 0.94;
    const height = width * (TEX_H / TEX_W);
    return { width, height };
  }, [camera, size.width, size.height]);

  const sway = useRef({ x: 0, y: 0, rx: 0, ry: 0 });

  useFrame((_, rawDelta) => {
    const mesh = meshRef.current;
    if (!mesh) return;
    const delta = Math.min(rawDelta, 0.05);
    const m = motionRef.current;

    const targetX = reducedMotion
      ? 0
      : THREE.MathUtils.clamp(m.dampedNdcX * 0.35 - m.velYaw * 0.14, -0.75, 0.75);
    const targetY = reducedMotion
      ? 0
      : THREE.MathUtils.clamp(m.dampedNdcY * 0.25 + m.velPitch * 0.1, -0.5, 0.5);
    const targetRx = reducedMotion
      ? 0
      : THREE.MathUtils.clamp(m.velPitch * 0.012 - m.dampedNdcY * 0.018, -0.04, 0.04);
    const targetRy = reducedMotion
      ? 0
      : THREE.MathUtils.clamp(m.velYaw * 0.014 + m.dampedNdcX * 0.022, -0.05, 0.05);

    sway.current.x = THREE.MathUtils.damp(sway.current.x, targetX, 4.5, delta);
    sway.current.y = THREE.MathUtils.damp(sway.current.y, targetY, 4.5, delta);
    sway.current.rx = THREE.MathUtils.damp(sway.current.rx, targetRx, 4.5, delta);
    sway.current.ry = THREE.MathUtils.damp(sway.current.ry, targetRy, 4.5, delta);

    mesh.position.set(sway.current.x, sway.current.y, SCENE_CONFIG.centerNameZ);
    mesh.rotation.set(sway.current.rx, sway.current.ry, 0);
  });

  return (
    <mesh
      ref={meshRef}
      position={[0, 0, SCENE_CONFIG.centerNameZ]}
      renderOrder={2}
    >
      <planeGeometry args={[planeDims.width, planeDims.height]} />
      <meshBasicMaterial
        map={texture}
        transparent={true}
        depthTest={true}
        depthWrite={false}
        toneMapped={false}
      />
    </mesh>
  );
};
