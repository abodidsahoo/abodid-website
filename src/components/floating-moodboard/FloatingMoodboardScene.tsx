import React, {
  useEffect,
  useMemo,
  useRef,
  useState,
  useCallback,
} from "react";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import type { ThreeEvent } from "@react-three/fiber";
import * as THREE from "three";
import {
  FOG_COLOR,
  SCENE_CONFIG,
  VOID_COLOR,
  type FloatingMoodboardItem,
  type PlacedCard,
} from "./types";
import {
  CARD_FRAGMENT_SHADER,
  CARD_VERTEX_SHADER,
  PARTICLE_FRAGMENT_SHADER,
  PARTICLE_VERTEX_SHADER,
} from "./shaders";
import {
  computeCardDimensions,
  type CardDimensions,
} from "./spatialLayout";
import { CenterNamePlane, SHOW_CENTER_NAME } from "./CenterNamePlane";
import { PredictiveTextureQueue } from "./texturePipeline";

const DRAG_CLICK_THRESHOLD_PX = 5;
const MAX_DELTA_SEC = 0.05;
const LOG_SPAN = SCENE_CONFIG.maxRadius / SCENE_CONFIG.minRadius;

function wrap01(v: number): number {
  return ((v % 1) + 1) % 1;
}

function phaseToRadius(phase: number): number {
  return SCENE_CONFIG.minRadius * Math.pow(LOG_SPAN, wrap01(phase));
}

function disposeTextureSafe(texture: THREE.Texture | null | undefined) {
  if (!texture) return;
  const img = texture.image as { close?: () => void } | undefined;
  texture.dispose();
  if (img && typeof img.close === "function") {
    img.close();
  }
}

function getTextureAspect(
  texture: THREE.Texture | null | undefined,
): number | null {
  if (!texture) return null;
  const img = texture.image as { width?: number; height?: number } | undefined;
  if (!img || !img.width || !img.height || img.height <= 0) return null;
  const ratio = img.width / img.height;
  return Number.isFinite(ratio) && ratio > 0.25 && ratio < 4.0 ? ratio : null;
}

function createHiddenDummyTexture(): THREE.DataTexture {
  const tex = new THREE.DataTexture(new Uint8Array([0, 0, 0, 0]), 1, 1);
  tex.needsUpdate = true;
  return tex;
}

interface FloatingMoodboardSceneProps {
  items: FloatingMoodboardItem[];
  cards: PlacedCard[];
  shuffleKey: number;
  selectedCardIndex: number | null;
  onSelectCard: (cardIndex: number | null) => void;
  reducedMotion: boolean;
  showCenterName?: boolean;
}

const AmbientDust: React.FC<{
  reducedMotion: boolean;
  elapsedRef: React.MutableRefObject<number>;
}> = ({ reducedMotion, elapsedRef }) => {
  const { gl } = useThree();
  const count = 680;

  const { geometry, material } = useMemo(() => {
    const geo = new THREE.BufferGeometry();
    const positions = new Float32Array(count * 3);
    const scales = new Float32Array(count);
    const opacities = new Float32Array(count);
    const phases = new Float32Array(count);

    let seed = 42069;
    const rand = () => {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return seed / 4294967296;
    };

    for (let i = 0; i < count; i += 1) {
      const u = rand();
      const v = rand();
      const theta = u * 2 * Math.PI;
      const phi = Math.acos(2 * v - 1);
      const r = 10 + rand() * 88;
      positions[i * 3] = r * Math.sin(phi) * Math.cos(theta);
      positions[i * 3 + 1] = r * Math.cos(phi);
      positions[i * 3 + 2] = r * Math.sin(phi) * Math.sin(theta);

      scales[i] = rand() > 0.92 ? 1.7 + rand() * 1.1 : 0.55 + rand() * 0.85;
      opacities[i] = rand() > 0.9 ? 0.32 + rand() * 0.2 : 0.08 + rand() * 0.14;
      phases[i] = rand() * Math.PI * 2;
    }

    geo.setAttribute("position", new THREE.BufferAttribute(positions, 3));
    geo.setAttribute("aScale", new THREE.BufferAttribute(scales, 1));
    geo.setAttribute("aOpacity", new THREE.BufferAttribute(opacities, 1));
    geo.setAttribute("aPhase", new THREE.BufferAttribute(phases, 1));

    const mat = new THREE.ShaderMaterial({
      vertexShader: PARTICLE_VERTEX_SHADER,
      fragmentShader: PARTICLE_FRAGMENT_SHADER,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: {
        uTime: { value: 0 },
        uPixelRatio: { value: Math.min(gl.getPixelRatio(), 2) },
        uBaseOpacity: { value: SCENE_CONFIG.particleOpacity },
        uColorWarm: { value: new THREE.Color("#ece7dd") },
      },
    });

    return { geometry: geo, material: mat };
  }, [gl]);

  useEffect(() => {
    return () => {
      geometry.dispose();
      material.dispose();
    };
  }, [geometry, material]);

  useFrame(() => {
    material.uniforms.uTime.value = reducedMotion ? 0 : elapsedRef.current;
  });

  return <points geometry={geometry} material={material} frustumCulled={false} />;
};

interface CardMeshProps {
  card: PlacedCard;
  initialDims: CardDimensions;
  dummyTexture: THREE.Texture;
  onHover: (index: number | null) => void;
  onCardClick: (index: number) => void;
  registerCard: (
    index: number,
    mesh: THREE.Mesh | null,
    mat: THREE.ShaderMaterial | null,
  ) => void;
}

const CardMesh: React.FC<CardMeshProps> = React.memo(
  ({
    card,
    initialDims,
    dummyTexture,
    onHover,
    onCardClick,
    registerCard,
  }) => {
    const meshRef = useRef<THREE.Mesh>(null);

    const material = useMemo(() => {
      return new THREE.ShaderMaterial({
        vertexShader: CARD_VERTEX_SHADER,
        fragmentShader: CARD_FRAGMENT_SHADER,
        // 100% SOLID OPAQUE interior (ZERO transparency bleed-through!)
        // `alphaToCoverage` hardware-antialiases the 1px rounded edge cleanly without blending bugs.
        transparent: false,
        alphaToCoverage: true,
        depthWrite: true,
        depthTest: true,
        side: THREE.DoubleSide,
        uniforms: {
          uMap: { value: dummyTexture },
          uSize: {
            value: new THREE.Vector2(
              initialDims.outerWidth,
              initialDims.outerHeight,
            ),
          },
          uImageSize: {
            value: new THREE.Vector2(
              initialDims.imageWidth,
              initialDims.imageHeight,
            ),
          },
          uIsPolaroid: { value: card.isPolaroid ? 1.0 : 0.0 },
          uRadius: {
            value: card.isPolaroid
              ? 0.045
              : Math.min(initialDims.outerWidth, initialDims.outerHeight) * 0.025,
          },
          uSeed: { value: card.index * 1.37 + 0.42 },
          uMotionDir: { value: new THREE.Vector2(1.0, 0.0) },
          uMotionAmount: { value: 0.0 },
          uFogColor: { value: new THREE.Color(FOG_COLOR) },
          uHover: { value: 0.0 },
          uAppear: { value: 0.0 },
        },
      });
    }, [card.index, card.isPolaroid, initialDims, dummyTexture]);

    useEffect(() => {
      registerCard(card.index, meshRef.current, material);
      return () => {
        registerCard(card.index, null, null);
        material.dispose();
      };
    }, [card.index, registerCard, material]);

    const handleClick = useCallback(
      (e: ThreeEvent<MouseEvent>) => {
        e.stopPropagation();
        onCardClick(card.index);
      },
      [card.index, onCardClick],
    );

    const handlePointerOver = useCallback(
      (e: ThreeEvent<PointerEvent>) => {
        e.stopPropagation();
        onHover(card.index);
      },
      [card.index, onHover],
    );

    const handlePointerOut = useCallback(
      (e: ThreeEvent<PointerEvent>) => {
        e.stopPropagation();
        onHover(null);
      },
      [onHover],
    );

    return (
      <mesh
        ref={meshRef}
        visible={false}
        scale={[initialDims.outerWidth, initialDims.outerHeight, 1]}
        material={material}
        renderOrder={0}
        onClick={handleClick}
        onPointerOver={handlePointerOver}
        onPointerOut={handlePointerOut}
      >
        <planeGeometry args={[1, 1, 1, 1]} />
      </mesh>
    );
  },
);

CardMesh.displayName = "CardMesh";

interface ReleaseFlickState {
  cardIndex: number;
  progress: number;
  duration: number;
  startPos: THREE.Vector3;
  startQuat: THREE.Quaternion;
  startScale: number;
  /** Direction vector in world-group local space pushing the card along user movement */
  impulseLocal: THREE.Vector3;
  /** Extra flick spin imparted along scroll/drag direction */
  spinAxis: THREE.Vector3;
  spinAngle: number;
}

const SceneContent: React.FC<FloatingMoodboardSceneProps> = ({
  items,
  cards,
  shuffleKey,
  selectedCardIndex,
  onSelectCard,
  reducedMotion,
  showCenterName = SHOW_CENTER_NAME,
}) => {
  const { camera, gl } = useThree();
  const [hoveredIndex, setHoveredIndex] = useState<number | null>(null);

  const worldGroupRef = useRef<THREE.Group>(null);
  const elapsedRef = useRef(0);

  const cardMeshesRef = useRef<(THREE.Mesh | null)[]>([]);
  const cardMatsRef = useRef<(THREE.ShaderMaterial | null)[]>([]);
  const cardDimsRef = useRef<CardDimensions[]>(
    cards.map((c) => computeCardDimensions(c.aspectRatio, c.scale, c.isPolaroid)),
  );
  const cardBaseQuatsRef = useRef<THREE.Quaternion[]>([]);
  const cardReadyRef = useRef<Uint8Array>(new Uint8Array(cards.length));
  const cardAppearRef = useRef<Float32Array>(new Float32Array(cards.length));
  const cardCyclesRef = useRef<Int32Array>(new Int32Array(cards.length));
  const cardItemsRef = useRef<FloatingMoodboardItem[]>(cards.map((c) => c.item));
  const cardFocusBlendRef = useRef<Float32Array>(new Float32Array(cards.length));
  // Smart rolling background pool: silently preloads fresh unseen textures ahead of time
  // so wrapping cards swap in 0ms without EVER turning invisible or leaving empty void!
  const readyFreshQueueRef = useRef<{ item: FloatingMoodboardItem; texture: THREE.Texture }[]>([]);
  const pendingSwapSlotsRef = useRef<Set<number>>(new Set());
  const prefetchItemMapRef = useRef<Map<number, FloatingMoodboardItem>>(new Map());
  const prefetchBusyRef = useRef(0);
  const prefetchSlotCounterRef = useRef(10000);
  const releaseFlickRef = useRef<ReleaseFlickState | null>(null);
  const selectedIndexRef = useRef<number | null>(selectedCardIndex);
  selectedIndexRef.current = selectedCardIndex;
  const hoverScalesRef = useRef<Float32Array>(
    new Float32Array(cards.length).fill(1),
  );
  const deckOrderRef = useRef<number[]>([]);
  const deckCursorRef = useRef(0);
  const frameCounterRef = useRef(0);

  const spaceRef = useRef({
    quat: new THREE.Quaternion(),
    focusQuat: new THREE.Quaternion(),
    isFocusing: false,
    velYaw: 0,
    velPitch: 0,
    velRoll: 0,
    zoomPhase: 0,
    targetZoomPhase: 0,
    isPointerDown: false,
    dragDistance: 0,
    lastX: 0,
    lastY: 0,
    lastMoveTime: 0,
    pointerNdcX: 0,
    pointerNdcY: 0,
    dampedNdcX: 0,
    dampedNdcY: 0,
  });

  const scratch = useMemo(
    () => ({
      qYaw: new THREE.Quaternion(),
      qPitch: new THREE.Quaternion(),
      qRoll: new THREE.Quaternion(),
      axisY: new THREE.Vector3(0, 1, 0),
      axisX: new THREE.Vector3(1, 0, 0),
      axisZ: new THREE.Vector3(0, 0, 1),
      dirForward: new THREE.Vector3(0, 0, -1),
      cardDir: new THREE.Vector3(),
      homePos: new THREE.Vector3(),
      frontLocalPos: new THREE.Vector3(),
      tiltEuler: new THREE.Euler(),
      tiltQuat: new THREE.Quaternion(),
      invWorldQuat: new THREE.Quaternion(),
      flickSpinQ: new THREE.Quaternion(),
      flickTargetPos: new THREE.Vector3(),
      flickTargetQuat: new THREE.Quaternion(),
      driftQuat: new THREE.Quaternion(),
    }),
    [],
  );

  const dummyTexture = useMemo(() => createHiddenDummyTexture(), []);

  const initialDimsList = useMemo(
    () =>
      cards.map((c) =>
        computeCardDimensions(c.aspectRatio, c.scale, c.isPolaroid),
      ),
    [cards],
  );

  // Track all already-loaded items on screen so wraps always randomize Polaroid/scale/tilt
  // and immediately pull fresh unseen photos from our expanded 48-slot background pool!
  const cardPolaroidsRef = useRef<Uint8Array>(new Uint8Array(cards.length));
  const cardScalesRef = useRef<Float32Array>(new Float32Array(cards.length));
  const textureQueue = useMemo(
    () =>
      new PredictiveTextureQueue({
        maxAnisotropy: gl.capabilities.getMaxAnisotropy(),
        maxConcurrentFetches: 16,
        maxUploadsPerFrame: 10,
      }),
    [gl],
  );

  useEffect(() => {
    return () => {
      dummyTexture.dispose();
    };
  }, [dummyTexture]);

  useEffect(() => {
    return () => {
      for (const entry of readyFreshQueueRef.current) {
        disposeTextureSafe(entry.texture);
      }
      readyFreshQueueRef.current = [];
      textureQueue.dispose();
    };
  }, [textureQueue]);

  const drawFreshItem = useCallback((): FloatingMoodboardItem => {
    const deck = deckOrderRef.current;
    if (deck.length === 0) return items[0];
    if (deckCursorRef.current >= deck.length) {
      for (let i = deck.length - 1; i > 0; i -= 1) {
        const j = Math.floor(Math.random() * (i + 1));
        [deck[i], deck[j]] = [deck[j], deck[i]];
      }
      deckCursorRef.current = 0;
    }
    const idx = deck[deckCursorRef.current];
    deckCursorRef.current += 1;
    return items[idx];
  }, [items]);

  // Build unseen randomized deck & stream real photographs (ZERO placeholders!)
  useEffect(() => {
    textureQueue.reset();
    frameCounterRef.current = 0;

    const initialIds = new Set(cards.map((c) => c.item.id));
    const unseen = items
      .map((item, i) => ({ item, i }))
      .filter(({ item }) => !initialIds.has(item.id))
      .map(({ i }) => i);
    const deck = unseen.length > 0 ? unseen : items.map((_, i) => i);
    for (let i = deck.length - 1; i > 0; i -= 1) {
      const j = Math.floor(Math.random() * (i + 1));
      [deck[i], deck[j]] = [deck[j], deck[i]];
    }
    deckOrderRef.current = deck;
    deckCursorRef.current = 0;

    cardDimsRef.current = cards.map((c) =>
      computeCardDimensions(c.aspectRatio, c.scale, c.isPolaroid),
    );
    cardReadyRef.current = new Uint8Array(cards.length);
    cardAppearRef.current = new Float32Array(cards.length);
    cardCyclesRef.current = new Int32Array(cards.length);
    cardFocusBlendRef.current = new Float32Array(cards.length);
    cardPolaroidsRef.current = Uint8Array.from(cards, (c) => (c.isPolaroid ? 1 : 0));
    cardScalesRef.current = Float32Array.from(cards, (c) => c.scale);
    releaseFlickRef.current = null;
    pendingSwapSlotsRef.current.clear();
    prefetchItemMapRef.current.clear();
    prefetchBusyRef.current = 0;
    for (const entry of readyFreshQueueRef.current) {
      disposeTextureSafe(entry.texture);
    }
    readyFreshQueueRef.current = [];
    cardItemsRef.current = cards.map((c) => c.item);
    hoverScalesRef.current = new Float32Array(cards.length).fill(1);

    const posV = new THREE.Vector3();
    const zero = new THREE.Vector3(0, 0, 0);
    const up = new THREE.Vector3(0, 1, 0);
    const mat4 = new THREE.Matrix4();
    const tiltE = new THREE.Euler();
    const tiltQ = new THREE.Quaternion();

    cardBaseQuatsRef.current = cards.map((card) => {
      posV.set(card.direction[0], card.direction[1], card.direction[2]);
      mat4.lookAt(posV, zero, up);
      const q = new THREE.Quaternion().setFromRotationMatrix(mat4);
      tiltE.set(card.localTilt[0], card.localTilt[1], card.localTilt[2]);
      tiltQ.setFromEuler(tiltE);
      q.multiply(tiltQ);
      return q;
    });

    const sp = spaceRef.current;
    sp.quat.identity();
    sp.velYaw = 0;
    sp.velPitch = 0;
    sp.velRoll = 0;
    sp.isFocusing = false;
    sp.zoomPhase = 0;
    sp.targetZoomPhase = 0;

    const prioritized = cards
      .map((card) => {
        const r = phaseToRadius(card.logPhase);
        const forwardDot = -card.direction[2];
        const score = r - forwardDot * 18;
        return { card, score };
      })
      .sort((a, b) => a.score - b.score);

    for (let i = 0; i < prioritized.length; i += 1) {
      const { card, score } = prioritized[i];
      textureQueue.request(
        card.index,
        2,
        card.item.imageUrl || card.item.thumbnailUrl,
        score,
      );
    }
  }, [cards, items, shuffleKey, textureQueue]);

  // Clicking a card revolves the 3D space to align it down -Z AND pulls it
  // RIGHT IN FRONT of the "Abodid Sahoo" 3D plane (z = -12.2 vs name at z = -24.0)!
  useEffect(() => {
    const sp = spaceRef.current;
    if (selectedCardIndex === null) {
      sp.isFocusing = false;
      return;
    }
    const card = cards[selectedCardIndex];
    if (!card) return;

    scratch.cardDir
      .set(card.direction[0], card.direction[1], card.direction[2])
      .normalize();
    sp.focusQuat.setFromUnitVectors(scratch.cardDir, scratch.dirForward);
    sp.isFocusing = true;
    sp.velYaw = 0;
    sp.velPitch = 0;
    sp.velRoll = 0;
  }, [selectedCardIndex, cards, scratch]);

  useEffect(() => {
    if (hoveredIndex !== null) {
      gl.domElement.style.cursor = "pointer";
    } else {
      gl.domElement.style.cursor = spaceRef.current.isPointerDown
        ? "grabbing"
        : "grab";
    }
  }, [hoveredIndex, gl]);

  // Smoothly unlocks the currently selected card with a slow viscous drag followed by
  // an accelerating directional flick into the 3D space (front, back, or sideways).
  const unlockSelectedWithFlick = useCallback(
    (camSpaceDirX: number, camSpaceDirY: number, camSpaceDirZ: number) => {
      const idx = selectedIndexRef.current;
      if (idx === null) return;
      const mesh = cardMeshesRef.current[idx];
      if (!mesh) {
        onSelectCard(null);
        return;
      }

      const sp = spaceRef.current;
      const invQ = sp.quat.clone().invert();
      const impulseCam = new THREE.Vector3(camSpaceDirX, camSpaceDirY, camSpaceDirZ);
      if (impulseCam.lengthSq() < 0.001) {
        impulseCam.set(0, 0, -1);
      } else {
        impulseCam.normalize();
      }
      const impulseLocal = impulseCam.clone().applyQuaternion(invQ).multiplyScalar(18.0);

      // Gentle tumble axis perpendicular to movement direction
      const spinAxis = new THREE.Vector3(-impulseCam.y, impulseCam.x, impulseCam.z * 0.35);
      if (spinAxis.lengthSq() < 0.001) {
        spinAxis.set(1, 0, 0);
      } else {
        spinAxis.normalize();
      }

      const dims = cardDimsRef.current[idx];
      releaseFlickRef.current = {
        cardIndex: idx,
        progress: 0,
        duration: 1.15,
        startPos: mesh.position.clone(),
        startQuat: mesh.quaternion.clone(),
        startScale: dims ? mesh.scale.x / Math.max(0.001, dims.outerWidth) : 1.0,
        impulseLocal,
        spinAxis,
        spinAngle: 0.42,
      };
      // Zero the static focus blend so the flick owns its exit seamlessly
      cardFocusBlendRef.current[idx] = 0;
      onSelectCard(null);
    },
    [onSelectCard],
  );

  // Intuitive off-centre wheel rotation + instant 1:1 drag + infinite log zoom!
  useEffect(() => {
    const dom = gl.domElement;

    const applyInstantRotation = (dYaw: number, dPitch: number, dRoll: number) => {
      const sp = spaceRef.current;
      scratch.qYaw.setFromAxisAngle(scratch.axisY, dYaw);
      scratch.qPitch.setFromAxisAngle(scratch.axisX, dPitch);
      scratch.qRoll.setFromAxisAngle(scratch.axisZ, dRoll);
      sp.quat.premultiply(scratch.qYaw);
      sp.quat.premultiply(scratch.qPitch);
      sp.quat.premultiply(scratch.qRoll);
      sp.quat.normalize();
    };

    const onPointerDown = (e: PointerEvent) => {
      if (e.button !== 0) return;
      const sp = spaceRef.current;
      sp.isPointerDown = true;
      sp.isFocusing = false;
      sp.dragDistance = 0;
      sp.lastX = e.clientX;
      sp.lastY = e.clientY;
      sp.lastMoveTime = performance.now();
      sp.velYaw = 0;
      sp.velPitch = 0;
      sp.velRoll = 0;
      dom.style.cursor = "grabbing";
    };

    const onPointerMove = (e: PointerEvent) => {
      const sp = spaceRef.current;
      const rect = dom.getBoundingClientRect();
      const ndcX = ((e.clientX - rect.left) / Math.max(1, rect.width)) * 2 - 1;
      const ndcY = -(((e.clientY - rect.top) / Math.max(1, rect.height)) * 2 - 1);
      sp.pointerNdcX = ndcX;
      sp.pointerNdcY = ndcY;

      if (!sp.isPointerDown) return;

      const dx = e.clientX - sp.lastX;
      const dy = e.clientY - sp.lastY;
      const now = performance.now();
      const dtSec = Math.max(0.004, (now - sp.lastMoveTime) / 1000);
      sp.lastX = e.clientX;
      sp.lastY = e.clientY;
      sp.lastMoveTime = now;
      sp.dragDistance += Math.hypot(dx, dy);

      if (sp.dragDistance >= DRAG_CLICK_THRESHOLD_PX) {
        if (selectedIndexRef.current !== null) {
          // Flick smoothly sideways/vertically matching the user's drag direction!
          unlockSelectedWithFlick(dx, -dy, -0.35);
        }
        const minDim = Math.max(320, Math.min(rect.width, rect.height));
        const sens = 4.2 / minDim;

        const absX = Math.abs(ndcX);
        const offCenter = absX < 0.08 ? 0 : Math.pow((absX - 0.08) / 0.92, 0.55);
        const signedRoll = Math.sign(ndcX) * offCenter;

        const dYaw = -dx * sens;
        const dPitch = -dy * sens * (1 - offCenter * 0.68);
        const dRoll = (-signedRoll * dy * 1.15 + ndcY * dx * 0.28) * sens;

        applyInstantRotation(dYaw, dPitch, dRoll);

        const instYaw = THREE.MathUtils.clamp(dYaw / dtSec, -6.0, 6.0);
        const instPitch = THREE.MathUtils.clamp(dPitch / dtSec, -6.0, 6.0);
        const instRoll = THREE.MathUtils.clamp(dRoll / dtSec, -5.0, 5.0);
        sp.velYaw = sp.velYaw * 0.35 + instYaw * 0.65;
        sp.velPitch = sp.velPitch * 0.35 + instPitch * 0.65;
        sp.velRoll = sp.velRoll * 0.35 + instRoll * 0.65;
      }
    };

    const onPointerUp = () => {
      const sp = spaceRef.current;
      sp.isPointerDown = false;
      if (performance.now() - sp.lastMoveTime > 90) {
        sp.velYaw *= 0.2;
        sp.velPitch *= 0.2;
        sp.velRoll *= 0.2;
      }
      dom.style.cursor = hoveredIndex !== null ? "pointer" : "grab";
    };

    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const sp = spaceRef.current;
      sp.isFocusing = false;
      if (Math.abs(e.deltaX) > Math.abs(e.deltaY)) {
        if (selectedIndexRef.current !== null) {
          unlockSelectedWithFlick(-Math.sign(e.deltaX), 0, -0.3);
        }
        sp.velYaw = THREE.MathUtils.clamp(sp.velYaw + e.deltaX * 0.011, -5.0, 5.0);
      } else {
        if (selectedIndexRef.current !== null) {
          // Scroll IN (deltaY < 0) flicks card forward past the viewer (+Z);
          // Scroll OUT (deltaY > 0) flicks card deep back into the space (-Z)!
          const zDir = e.deltaY < 0 ? 1.0 : -1.0;
          unlockSelectedWithFlick(0.18 * (Math.random() > 0.5 ? 1 : -1), 0.12, zDir);
        }
        sp.targetZoomPhase += e.deltaY * SCENE_CONFIG.zoomWheelSpeed;
      }
    };

    dom.addEventListener("pointerdown", onPointerDown);
    window.addEventListener("pointermove", onPointerMove);
    window.addEventListener("pointerup", onPointerUp);
    dom.addEventListener("wheel", onWheel, { passive: false });

    return () => {
      dom.removeEventListener("pointerdown", onPointerDown);
      window.removeEventListener("pointermove", onPointerMove);
      window.removeEventListener("pointerup", onPointerUp);
      dom.removeEventListener("wheel", onWheel);
    };
  }, [gl, hoveredIndex, unlockSelectedWithFlick, scratch]);

  const registerCard = useCallback(
    (
      index: number,
      mesh: THREE.Mesh | null,
      mat: THREE.ShaderMaterial | null,
    ) => {
      cardMeshesRef.current[index] = mesh;
      cardMatsRef.current[index] = mat;
    },
    [],
  );

  const handleCardClick = useCallback(
    (index: number) => {
      if (spaceRef.current.dragDistance >= DRAG_CLICK_THRESHOLD_PX) return;
      if (!cardReadyRef.current[index]) return;
      onSelectCard(selectedCardIndex === index ? null : index);
    },
    [onSelectCard, selectedCardIndex],
  );

  const handleVoidClick = useCallback(() => {
    if (
      selectedCardIndex !== null &&
      spaceRef.current.dragDistance < DRAG_CLICK_THRESHOLD_PX
    ) {
      onSelectCard(null);
    }
  }, [selectedCardIndex, onSelectCard]);

  const applyCardDims = useCallback(
    (cardIdx: number, aspect: number) => {
      const card = cards[cardIdx];
      const mat = cardMatsRef.current[cardIdx];
      if (!card || !mat) return;
      const isPol = cardPolaroidsRef.current[cardIdx] === 1;
      const sc = cardScalesRef.current[cardIdx] || card.scale;
      const dims = computeCardDimensions(aspect, sc, isPol);
      cardDimsRef.current[cardIdx] = dims;
      mat.uniforms.uIsPolaroid.value = isPol ? 1.0 : 0.0;
      mat.uniforms.uSize.value.set(dims.outerWidth, dims.outerHeight);
      mat.uniforms.uImageSize.value.set(dims.imageWidth, dims.imageHeight);
      mat.uniforms.uRadius.value = isPol
        ? 0.045
        : Math.min(dims.outerWidth, dims.outerHeight) * 0.025;
    },
    [cards],
  );

  // Randomize a wrapping card's visual identity (Polaroid vs full-bleed, scale, base orientation)
  // AND swap textures with either a pre-decoded unseen image OR a random non-adjacent slot so
  // scrolling never feels like the same cards looping!
  const randomizeCardPresentation = useCallback(
    (cardIdx: number, mat: THREE.ShaderMaterial) => {
      const isPol = Math.random() < 0.36;
      const newScale = 0.72 + Math.random() * 0.62;
      cardPolaroidsRef.current[cardIdx] = isPol ? 1 : 0;
      cardScalesRef.current[cardIdx] = newScale;

      const baseQ = cardBaseQuatsRef.current[cardIdx];
      if (baseQ) {
        const randYaw = (Math.random() - 0.5) * 0.45;
        const randPitch = (Math.random() - 0.5) * 0.35;
        const randRoll = (Math.random() - 0.5) * 0.28;
        scratch.tiltEuler.set(randPitch, randYaw, randRoll);
        scratch.driftQuat.setFromEuler(scratch.tiltEuler);
        baseQ.multiply(scratch.driftQuat);
      }

      const currentTex = mat.uniforms.uMap.value as THREE.Texture | null;
      const aspect = getTextureAspect(currentTex) ?? cards[cardIdx].aspectRatio;
      applyCardDims(cardIdx, aspect);
    },
    [cards, applyCardDims, scratch],
  );

  useFrame((_, rawDelta) => {
    const delta = Math.min(rawDelta, MAX_DELTA_SEC);
    if (!reducedMotion) {
      elapsedRef.current += delta;
    }
    const t = elapsedRef.current;
    const sp = spaceRef.current;
    const world = worldGroupRef.current;

    if (!sp.isPointerDown) {
      if (sp.isFocusing) {
        sp.quat.slerp(sp.focusQuat, 1 - Math.exp(-5.0 * delta));
        if (sp.quat.angleTo(sp.focusQuat) < 0.002) {
          sp.isFocusing = false;
        }
      } else {
        const speed = Math.hypot(sp.velYaw, sp.velPitch, sp.velRoll);
        if (speed > 0.001) {
          scratch.qYaw.setFromAxisAngle(scratch.axisY, sp.velYaw * delta);
          scratch.qPitch.setFromAxisAngle(scratch.axisX, sp.velPitch * delta);
          scratch.qRoll.setFromAxisAngle(scratch.axisZ, sp.velRoll * delta);
          sp.quat.premultiply(scratch.qYaw);
          sp.quat.premultiply(scratch.qPitch);
          sp.quat.premultiply(scratch.qRoll);
          sp.quat.normalize();

          const decay = Math.exp(-SCENE_CONFIG.spinDamping * delta);
          sp.velYaw *= decay;
          sp.velPitch *= decay;
          sp.velRoll *= decay;
        } else if (!reducedMotion) {
          scratch.qYaw.setFromAxisAngle(scratch.axisY, 0.012 * delta);
          sp.quat.premultiply(scratch.qYaw);
        }
      }
    }

    if (world) {
      world.quaternion.copy(sp.quat);
    }

    sp.zoomPhase = THREE.MathUtils.damp(
      sp.zoomPhase,
      sp.targetZoomPhase,
      SCENE_CONFIG.zoomDamping,
      delta,
    );
    sp.dampedNdcX = THREE.MathUtils.damp(sp.dampedNdcX, sp.pointerNdcX, 3.0, delta);
    sp.dampedNdcY = THREE.MathUtils.damp(sp.dampedNdcY, sp.pointerNdcY, 3.0, delta);

    camera.position.set(sp.dampedNdcX * 0.4, sp.dampedNdcY * 0.25, 0);
    camera.lookAt(0, 0, -10);

    const spinSpeed = Math.hypot(sp.velYaw, sp.velPitch, sp.velRoll);
    const hoverScales = hoverScalesRef.current;
    const focusBlends = cardFocusBlendRef.current;

    scratch.invWorldQuat.copy(sp.quat).invert();
    // Target world position for a clicked card: dead-center at z = -12.2 (cleanly IN FRONT of name at -24!)
    scratch.frontLocalPos
      .set(0, 0, -SCENE_CONFIG.focusFrontDist)
      .applyQuaternion(scratch.invWorldQuat);

    for (let i = 0; i < cards.length; i += 1) {
      const mesh = cardMeshesRef.current[i];
      const mat = cardMatsRef.current[i];
      if (!mesh || !mat) continue;
      const card = cards[i];

      const isSelected = selectedCardIndex === i;
      const rawPhase = card.logPhase + sp.zoomPhase;
      const cycle = Math.floor(rawPhase);

      if (cycle !== cardCyclesRef.current[i] && !isSelected) {
        cardCyclesRef.current[i] = cycle;
        // 1) Preferred: swap atomically to a brand-new unseen pre-decoded photo from our 48-slot pool!
        const nextReady = readyFreshQueueRef.current.shift();
        if (nextReady && cardReadyRef.current[i] === 1) {
          const oldTex = mat.uniforms.uMap.value as THREE.Texture | null;
          mat.uniforms.uMap.value = nextReady.texture;
          cardItemsRef.current[i] = nextReady.item;
          randomizeCardPresentation(i, mat);
          if (oldTex && oldTex !== dummyTexture) {
            disposeTextureSafe(oldTex);
          }
        } else if (cardReadyRef.current[i] === 1) {
          // 2) Before the new network photo arrives: immediately randomize presentation
          //    (Polaroid vs full-bleed, scale, tilt) AND queue a fresh unseen replacement
          //    so scrolling never feels like the same looped card!
          randomizeCardPresentation(i, mat);
          pendingSwapSlotsRef.current.add(i);
        }
      }

      const isReady = cardReadyRef.current[i] === 1;
      if (!isReady) {
        mesh.visible = false;
        continue;
      }
      mesh.visible = true;

      cardAppearRef.current[i] = THREE.MathUtils.damp(
        cardAppearRef.current[i],
        1.0,
        5.5,
        delta,
      );
      mat.uniforms.uAppear.value = cardAppearRef.current[i];

      focusBlends[i] = THREE.MathUtils.damp(
        focusBlends[i],
        isSelected ? 1 : 0,
        isSelected ? 3.8 : 3.2,
        delta,
      );
      const fb = focusBlends[i];

      // Hide a card only when it has literally passed behind the camera lens
      const r = phaseToRadius(rawPhase);
      if (r < 2.2 && !isSelected) {
        mesh.visible = false;
        continue;
      }

      const dx = Math.sin(t * card.driftSpeed[0] + card.driftPhase[0]) * card.driftAmp[0];
      const dy = Math.cos(t * card.driftSpeed[1] + card.driftPhase[1]) * card.driftAmp[1];
      const dz = Math.sin(t * card.driftSpeed[2] + card.driftPhase[2]) * card.driftAmp[2];

      scratch.homePos.set(
        card.direction[0] * r + dx,
        card.direction[1] * r + dy,
        card.direction[2] * r + dz,
      );

      // Lively floating randomized orientation per card at independent speeds!
      const baseQ = cardBaseQuatsRef.current[i];
      if (baseQ) {
        scratch.tiltEuler.set(
          reducedMotion ? 0 : Math.sin(t * card.rotSpeed[0] + card.rotPhase[0]) * card.rotAmp[0],
          reducedMotion ? 0 : Math.cos(t * card.rotSpeed[1] + card.rotPhase[1]) * card.rotAmp[1],
          reducedMotion ? 0 : Math.sin(t * card.rotSpeed[2] + card.rotPhase[2]) * card.rotAmp[2],
        );
        scratch.driftQuat.setFromEuler(scratch.tiltEuler);
        scratch.tiltQuat.copy(baseQ).multiply(scratch.driftQuat);
      }

      const flick = releaseFlickRef.current;
      const isFlicking = flick !== null && flick.cardIndex === i;

      if (isFlicking && flick) {
        flick.progress = Math.min(1, flick.progress + delta / flick.duration);
        const u = flick.progress;
        // Two-phase physical unlock:
        // - Slow viscous release drag initially (u^2.4 ease-in) so it peels gently off the front
        // - Then smoothly accelerates with flick momentum straight along user's direction & back home!
        const easeReturn = Math.pow(u, 2.2) * (3 - 2 * Math.pow(u, 1.1));
        const arcPulse = Math.sin(Math.pow(u, 0.85) * Math.PI); // peaks mid-flick, settles seamlessly to 0

        scratch.flickTargetPos
          .copy(scratch.homePos)
          .addScaledVector(flick.impulseLocal, arcPulse * 0.55);
        mesh.position.lerpVectors(flick.startPos, scratch.flickTargetPos, Math.min(1, easeReturn));

        scratch.flickSpinQ.setFromAxisAngle(flick.spinAxis, flick.spinAngle * arcPulse);
        scratch.flickTargetQuat.copy(baseQ ? scratch.tiltQuat : mesh.quaternion).multiply(scratch.flickSpinQ);
        mesh.quaternion.slerpQuaternions(flick.startQuat, scratch.flickTargetQuat, Math.min(1, easeReturn));

        if (u >= 1) {
          releaseFlickRef.current = null;
        }
      } else if (fb > 0.002) {
        mesh.position.lerpVectors(scratch.homePos, scratch.frontLocalPos, fb);
        if (baseQ) {
          mesh.quaternion.slerpQuaternions(scratch.tiltQuat, scratch.invWorldQuat, fb);
        } else {
          mesh.quaternion.slerp(scratch.invWorldQuat, fb);
        }
      } else {
        mesh.position.copy(scratch.homePos);
        if (baseQ) {
          mesh.quaternion.copy(scratch.tiltQuat);
        }
      }

      const radiusScale = 0.62 + (r / SCENE_CONFIG.maxRadius) * 1.65;
      const dims = cardDimsRef.current[i];
      const isHovered = hoveredIndex === i && !isSelected;
      const focusScaleBoost = 1.0 + fb * 0.68;
      const targetHover = isHovered ? 1.04 : 1.0;
      hoverScales[i] = THREE.MathUtils.damp(hoverScales[i], targetHover, 8, delta);
      let effectiveScale = THREE.MathUtils.lerp(radiusScale, 1.0, fb) * focusScaleBoost * hoverScales[i];
      if (isFlicking && flick) {
        const u = flick.progress;
        const easeScale = Math.pow(u, 1.8) * (3 - 2 * u);
        effectiveScale = THREE.MathUtils.lerp(flick.startScale, radiusScale, Math.min(1, easeScale));
      }

      mesh.scale.set(
        dims.outerWidth * effectiveScale,
        dims.outerHeight * effectiveScale,
        1,
      );

      const blurAmt = reducedMotion
        ? 0
        : Math.min(0.85, spinSpeed * 0.2) * SCENE_CONFIG.motionBlur * (1 - fb);
      mat.uniforms.uMotionAmount.value = THREE.MathUtils.damp(
        mat.uniforms.uMotionAmount.value,
        blurAmt,
        8.0,
        delta,
      );
      if (spinSpeed > 0.02) {
        mat.uniforms.uMotionDir.value.set(-sp.velYaw, sp.velPitch).normalize();
      }
      mat.uniforms.uHover.value = THREE.MathUtils.damp(
        mat.uniforms.uHover.value,
        isHovered ? 1 : 0,
        8,
        delta,
      );
    }

    // Smart rolling background prefetcher: keeps up to 48 unseen real photographs decoded
    // & ready ahead of time across the FULL moodboard archive so infinite scrolling constantly
    // deals genuinely fresh images with ZERO empty void!
    frameCounterRef.current += 1;
    if (
      frameCounterRef.current % 4 === 0 &&
      readyFreshQueueRef.current.length + prefetchBusyRef.current < 48 &&
      items.length > cards.length
    ) {
      const virtualSlot = prefetchSlotCounterRef.current;
      prefetchSlotCounterRef.current += 1;
      const freshItem = drawFreshItem();
      prefetchBusyRef.current += 1;
      prefetchItemMapRef.current.set(virtualSlot, freshItem);
      textureQueue.request(
        virtualSlot,
        2,
        freshItem.imageUrl || freshItem.thumbnailUrl,
        150,
      );
    }

    textureQueue.flushUploads((cardIdx, newTexture, _tier, previousTexture) => {
      if (cardIdx >= 10000) {
        prefetchBusyRef.current = Math.max(0, prefetchBusyRef.current - 1);
        const prefetchedItem = prefetchItemMapRef.current.get(cardIdx);
        prefetchItemMapRef.current.delete(cardIdx);
        if (!prefetchedItem) {
          disposeTextureSafe(newTexture);
          return;
        }
        // Satisfy any wrapped card awaiting a fresh photo right away
        const waitingSlot = pendingSwapSlotsRef.current.values().next().value;
        if (waitingSlot !== undefined && waitingSlot !== selectedIndexRef.current) {
          pendingSwapSlotsRef.current.delete(waitingSlot);
          const wMat = cardMatsRef.current[waitingSlot];
          const wMesh = cardMeshesRef.current[waitingSlot];
          if (wMat && wMesh) {
            const oldTex = wMat.uniforms.uMap.value as THREE.Texture | null;
            const realAspect = getTextureAspect(newTexture);
            if (realAspect !== null) applyCardDims(waitingSlot, realAspect);
            wMat.uniforms.uMap.value = newTexture;
            cardItemsRef.current[waitingSlot] = prefetchedItem;
            if (oldTex && oldTex !== dummyTexture) disposeTextureSafe(oldTex);
            return;
          }
        }
        readyFreshQueueRef.current.push({ item: prefetchedItem, texture: newTexture });
        return;
      }

      const mat = cardMatsRef.current[cardIdx];
      const mesh = cardMeshesRef.current[cardIdx];
      if (!mat || !mesh) {
        disposeTextureSafe(newTexture);
        return;
      }

      const realAspect = getTextureAspect(newTexture);
      if (realAspect !== null) {
        applyCardDims(cardIdx, realAspect);
      }

      mat.uniforms.uMap.value = newTexture;
      cardReadyRef.current[cardIdx] = 1;
      cardAppearRef.current[cardIdx] = 1;
      mesh.visible = true;

      if (previousTexture) {
        disposeTextureSafe(previousTexture);
      }
    });
  });

  return (
    <>
      <color attach="background" args={[VOID_COLOR]} />

      <mesh position={[0, 0, -95]} onClick={handleVoidClick} visible={false}>
        <planeGeometry args={[460, 340]} />
        <meshBasicMaterial />
      </mesh>

      <AmbientDust reducedMotion={reducedMotion} elapsedRef={elapsedRef} />

      {/* Reversible borderless "Abodid Sahoo" typography living physically at z = -24 */}
      {showCenterName && (
        <CenterNamePlane motionRef={spaceRef} reducedMotion={reducedMotion} />
      )}

      <group ref={worldGroupRef}>
        {cards.map((card, i) => (
          <CardMesh
            key={`${shuffleKey}-${card.item.id}-${i}`}
            card={card}
            initialDims={initialDimsList[i]}
            dummyTexture={dummyTexture}
            onHover={setHoveredIndex}
            onCardClick={handleCardClick}
            registerCard={registerCard}
          />
        ))}
      </group>
    </>
  );
};

export const FloatingMoodboardScene: React.FC<FloatingMoodboardSceneProps> = (
  props,
) => {
  return (
    <Canvas
      dpr={[1, 2.5]}
      gl={{
        antialias: true,
        powerPreference: "high-performance",
        toneMapping: THREE.ACESFilmicToneMapping,
        toneMappingExposure: 1.04,
      }}
      camera={{
        fov: 52,
        near: 0.4,
        far: 195,
        position: [0, 0, 0],
      }}
      role="img"
      aria-label="Infinite 3D floating universe of archival prints and Polaroids"
    >
      <SceneContent {...props} />
    </Canvas>
  );
};
