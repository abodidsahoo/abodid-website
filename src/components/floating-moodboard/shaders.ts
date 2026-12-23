export const PARTICLE_VERTEX_SHADER = /* glsl */ `
  attribute float aScale;
  attribute float aOpacity;
  attribute float aPhase;

  uniform float uTime;
  uniform float uPixelRatio;

  varying float vAlpha;

  void main() {
    vec3 pos = position;
    pos.x += sin(uTime * 0.14 + aPhase) * 0.35;
    pos.y += cos(uTime * 0.11 + aPhase * 1.37) * 0.4;
    pos.z += sin(uTime * 0.09 + aPhase * 0.71) * 0.3;

    vec4 mvPosition = modelViewMatrix * vec4(pos, 1.0);
    float dist = max(1.0, -mvPosition.z);
    float shimmer = 0.76 + 0.24 * sin(uTime * 0.42 + aPhase * 2.1);

    vAlpha = aOpacity * shimmer * exp(-pow(dist * 0.012, 2.0));
    gl_PointSize = clamp(aScale * uPixelRatio * (155.0 / dist), 0.9, 8.0);
    gl_Position = projectionMatrix * mvPosition;
  }
`;

export const PARTICLE_FRAGMENT_SHADER = /* glsl */ `
  uniform float uBaseOpacity;
  uniform vec3 uColorWarm;

  varying float vAlpha;

  void main() {
    vec2 centered = gl_PointCoord - vec2(0.5);
    float r = length(centered);
    if (r > 0.5) discard;

    float softness = pow(1.0 - smoothstep(0.0, 0.5, r), 1.9);
    float alpha = softness * vAlpha * uBaseOpacity;
    if (alpha < 0.008) discard;

    gl_FragColor = vec4(uColorWarm, alpha);
  }
`;

/**
 * Clean archival print & Polaroid shader:
 * - Zero plane intercutting (paired with strict ring/angular spacing)
 * - Smooth near-camera vanish before any card grows big/pixelated across the screen
 * - Smooth far-horizon fade into #070907 so infinite wrapping is invisible
 * - Double-sided crisp undistorted photos (no blank grey backs)
 */
export const CARD_VERTEX_SHADER = /* glsl */ `
  varying vec2 vUv;
  varying vec3 vViewPos;
  varying vec3 vWorldNormal;

  void main() {
    vUv = uv;
    vec4 worldPos = modelMatrix * vec4(position, 1.0);
    vec4 mvPos = viewMatrix * worldPos;
    vViewPos = mvPos.xyz;
    vWorldNormal = normalize(mat3(modelMatrix) * normal);
    gl_Position = projectionMatrix * mvPos;
  }
`;

export const CARD_FRAGMENT_SHADER = /* glsl */ `
  uniform sampler2D uMap;
  uniform vec2 uSize;
  uniform vec2 uImageSize;
  uniform float uIsPolaroid;
  uniform float uRadius;
  uniform float uSeed;
  uniform vec2 uMotionDir;
  uniform float uMotionAmount;
  uniform vec3 uFogColor;
  uniform float uHover;
  uniform float uAppear;

  varying vec2 vUv;
  varying vec3 vViewPos;
  varying vec3 vWorldNormal;

  float hash21(vec2 p) {
    p = fract(p * vec2(127.1, 311.7) + uSeed * 13.37);
    p += dot(p, p + 34.52);
    return fract(p.x * p.y);
  }

  float valueNoise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    vec2 u = f * f * (3.0 - 2.0 * f);
    float a = hash21(i);
    float b = hash21(i + vec2(1.0, 0.0));
    float c = hash21(i + vec2(0.0, 1.0));
    float d = hash21(i + vec2(1.0, 1.0));
    return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
  }

  float sdRoundedBox(vec2 p, vec2 b, float r) {
    vec2 q = abs(p) - b + vec2(r);
    return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - r;
  }

  vec3 samplePhoto(vec2 imgUv) {
    vec2 clampedBase = clamp(imgUv, vec2(0.002), vec2(0.998));
    if (uMotionAmount < 0.004) {
      return texture2D(uMap, clampedBase).rgb;
    }
    vec2 safeDir = length(uMotionDir) > 0.0005 ? normalize(uMotionDir) : vec2(1.0, 0.0);
    float streakLen = clamp(uMotionAmount * 0.02, 0.0, 0.032);
    vec3 acc = vec3(0.0);
    float totalW = 0.0;
    for (int i = -4; i <= 4; i++) {
      float fi = float(i) / 4.0;
      float w = exp(-fi * fi * 2.2);
      vec2 uv = clamp(imgUv + safeDir * (fi * streakLen), vec2(0.002), vec2(0.998));
      acc += texture2D(uMap, uv).rgb * w;
      totalW += w;
    }
    return acc / totalW;
  }

  void main() {
    vec2 faceUv = gl_FrontFacing ? vUv : vec2(1.0 - vUv.x, vUv.y);
    vec2 p = (faceUv - 0.5) * uSize;
    vec2 halfSize = uSize * 0.5;

    // Crisp subpixel rounded border using analytic SDF AA (paired with WebGL2 alphaToCoverage
    // so the 1px outer border is smooth while EVERY interior pixel stays 100% SOLID OPAQUE!)
    float dCard = sdRoundedBox(p, halfSize, uRadius);
    float edgeAA = max(0.0018, fwidth(dCard) * 1.15);
    float edgeMask = 1.0 - smoothstep(-edgeAA, edgeAA, dCard);
    if (edgeMask < 0.05) discard;

    float depth = max(0.2, -vViewPos.z);
    vec3 col;

    if (uIsPolaroid > 0.5) {
      float sidePad = (uSize.x - uImageSize.x) * 0.5;
      float imgTop = halfSize.y - sidePad;
      float imgBottom = imgTop - uImageSize.y;
      vec2 imgCenter = vec2(0.0, (imgTop + imgBottom) * 0.5);
      vec2 imgHalf = uImageSize * 0.5;

      vec2 imgUv = (p - imgCenter) / uImageSize + 0.5;
      float dWindow = sdRoundedBox(p - imgCenter, imgHalf, 0.018);
      float wAA = max(0.002, fwidth(dWindow) * 1.0);
      float inPhoto = 1.0 - smoothstep(-wAA, wAA, dWindow);

      float paperTone = (valueNoise(p * 11.0) - 0.5) * 0.018;
      vec3 paperCol = vec3(0.92, 0.905, 0.87) + paperTone;

      float innerShadow = smoothstep(0.055, 0.0, -dWindow) * 0.1;
      vec3 photoCol = samplePhoto(imgUv) * (1.0 - innerShadow);

      col = mix(paperCol, photoCol, inPhoto);
    } else {
      vec3 photoCol = samplePhoto(faceUv);
      float subtleTone = (valueNoise(p * 14.0) - 0.5) * 0.01;
      col = photoCol + subtleTone;
    }

    vec3 N = normalize(gl_FrontFacing ? vWorldNormal : -vWorldNormal);
    vec3 lightDir = normalize(vec3(-0.32, 0.45, 0.85));
    float ndl = max(0.0, dot(N, lightDir));
    float sideShade = gl_FrontFacing ? 1.0 : 0.88;
    col *= (0.8 + ndl * 0.24 + uHover * 0.05) * sideShade;

    // Keep every card bright, vivid, and full-contrast everywhere in the main viewing space!
    // Blend gently into obsidian only at the extreme far horizon (86..126) so nothing looks muddy.
    float fogFactor = smoothstep(86.0, 126.0, depth);
    col = mix(col, uFogColor, fogFactor * 0.92);

    // Interior pixels output 1.0 alpha (ZERO bleed-through!); edgeMask antialiases only the 1px border.
    gl_FragColor = vec4(col, edgeMask);

    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;
