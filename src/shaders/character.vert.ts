export const CHARACTER_VERTEX_SHADER = /* glsl */ `
precision highp float;

#define MAX_IMPULSES 20

attribute vec3 aOrigin;
attribute float aScale;
attribute float aRotation;
attribute float aCharIndex;
attribute float aBrightness;
attribute float aOpacity;
attribute float aSelected;
attribute float aPhase;
attribute float aLayer;
attribute vec3 aExtraOffset;

uniform float uTime;
uniform float uFluidEnabled;
uniform float uIdleEnabled;
uniform float uFluidStrength;
uniform float uTurbulence;
uniform float uWaveIntensity;
uniform float uFluidRadius;
uniform float uIdleAmplitude;
uniform float uSpeed;
uniform float uViscosity;
uniform vec4 uImpulsesPos[MAX_IMPULSES]; // xyz = world pos, w = age (0..1, >=1 inactive)
uniform vec4 uImpulsesVel[MAX_IMPULSES]; // xy = velocity dir, z = strength, w = unused
uniform float uMinDigitGray;
uniform float uMaxDigitGray;
uniform float uInvertMapping;
uniform vec3 uKeyLightDir;
uniform float uKeyIntensity;
uniform float uAmbientIntensity;
uniform float uRimIntensity;
uniform float uDepthAttenuation;
uniform float uArtworkMaxZ;
uniform float uSculptureMode;

varying vec2 vAtlasUv;
varying float vBrightness;
varying float vOpacity;
varying float vSelected;
varying float vDepthFade;
varying float vLightFactor;
varying float vDisplacement;

// Smooth continuous trigonometric flow noise (no random jitter)
vec3 coherentFlow(vec3 p, float t) {
  float sx = sin(p.y * 0.72 + t * 0.85) * cos(p.z * 0.65 - t * 0.45);
  float sy = cos(p.x * 0.68 - t * 0.72) * sin(p.z * 0.62 + t * 0.52);
  float sz = sin(p.x * 0.55 + p.y * 0.58 + t * 0.68);
  return vec3(sx, sy, sz);
}

void main() {
  vec3 origin = aOrigin + aExtraOffset;
  vec3 fluidDisp = vec3(0.0);
  float flowRot = 0.0;
  float dispMag = 0.0;

  if (uFluidEnabled > 0.5) {
    float t = uTime * uSpeed;

    // A. Gentle continuous idle breathing + traveling harmonic wave
    if (uIdleEnabled > 0.5 && uIdleAmplitude > 0.001) {
      float waveA = sin(origin.x * 0.82 - t * 0.95 + origin.y * 0.34);
      float waveB = cos(origin.y * 0.76 + t * 0.72 - origin.x * 0.28);
      float breath = sin(t * 0.55 + length(origin.xy) * 0.45);

      vec3 idleFlow = coherentFlow(origin * 0.65, t * 0.55);
      vec3 waveDisp = vec3(
        idleFlow.x * 0.045 * uTurbulence,
        idleFlow.y * 0.045 * uTurbulence + waveB * 0.025 * uWaveIntensity,
        (waveA * 0.14 * uWaveIntensity + breath * 0.09 + idleFlow.z * 0.055 * uTurbulence)
      );

      // Subtle layer shimmer in sculpture mode keeps internal strata alive
      float layerScale = 1.0 + aLayer * 0.18 * uSculptureMode;
      fluidDisp += waveDisp * uIdleAmplitude * layerScale;
      flowRot += (waveA * 0.065 + idleFlow.z * 0.045 * uTurbulence) * uIdleAmplitude;
    }

    // B. Continuous trailing fluid wake from pointer impulses
    float r = max(0.35, uFluidRadius);
    float invR2 = 1.0 / (r * r);
    float viscGain = mix(1.28, 0.72, uViscosity);

    for (int i = 0; i < MAX_IMPULSES; i++) {
      vec4 ip = uImpulsesPos[i];
      if (ip.w >= 1.0) continue;

      vec4 iv = uImpulsesVel[i];
      float life = 1.0 - ip.w;
      float envelope = life * life * (3.0 - 2.0 * life); // smooth decay

      vec3 delta = origin - ip.xyz;
      // Weight XY distance stronger so wake passes gracefully through relief thickness
      float d2 = delta.x * delta.x + delta.y * delta.y + delta.z * delta.z * 0.22;
      float falloff = exp(-d2 * invR2 * 2.15);

      if (falloff > 0.004) {
        float dist = sqrt(d2 + 0.001);
        vec2 radial = delta.xy / dist;
        // Swirl perpendicular component for true fluid curl feeling
        vec2 swirl = vec2(-radial.y, radial.x);
        float force = falloff * envelope * iv.z * uFluidStrength * viscGain;

        vec2 velPush = iv.xy * force * 0.92;
        vec2 pressurePush = radial * force * 0.48 * sin(ip.w * 4.5 + dist * 1.4);
        vec2 curlPush = swirl * force * 0.34 * uTurbulence * (aPhase > 0.5 ? 1.0 : -1.0);

        float zRipple = force * (0.62 * cos(dist * 2.4 - ip.w * 6.0) + 0.28);

        fluidDisp.xy += velPush + pressurePush + curlPush;
        fluidDisp.z += zRipple;
        flowRot += (iv.x * radial.y - iv.y * radial.x) * force * 0.65;
      }
    }

    // Clamp extreme displacement so the original image stays recognizable
    float mag = length(fluidDisp);
    float maxDisp = 1.35 * max(0.35, uFluidStrength);
    if (mag > maxDisp) {
      fluidDisp *= maxDisp / mag;
      mag = maxDisp;
    }
    dispMag = mag;
  }

  vec3 displacedCenter = origin + fluidDisp;

  // Rotate local quad in XY plane for expressive digit orientation + flow bend
  float totalRot = aRotation + flowRot;
  float c = cos(totalRot);
  float s = sin(totalRot);
  vec2 local = position.xy * aScale;
  vec2 rotated = vec2(local.x * c - local.y * s, local.x * s + local.y * c);

  // Subtle tilt in sculpture mode for volumetric presence
  vec3 worldPos = displacedCenter + vec3(rotated, 0.0);

  // Compute approximate surface lighting from depth + fluid curvature
  vec3 pseudoNormal = normalize(vec3(
    origin.x * 0.14 + fluidDisp.x * 0.9,
    origin.y * 0.14 + fluidDisp.y * 0.9,
    1.0
  ));
  float ndl = max(0.0, dot(pseudoNormal, normalize(uKeyLightDir)));
  float rim = pow(1.0 - max(0.0, pseudoNormal.z), 2.2) * uRimIntensity;
  float lightFactor = uAmbientIntensity + ndl * uKeyIntensity + rim;

  // Atmospheric depth falloff for 3D legibility
  float normZ = clamp((uArtworkMaxZ - displacedCenter.z) / max(1.0, uArtworkMaxZ * 2.2), 0.0, 1.0);
  float depthFade = mix(1.0, 1.0 - normZ * 0.68, uDepthAttenuation);

  // Map glyph atlas column (10 digits horizontally: 0..9)
  float digitIdx = clamp(floor(aCharIndex + 0.5), 0.0, 9.0);
  vAtlasUv = vec2((digitIdx + uv.x) * 0.1, uv.y);

  // Brightness mapped to chosen monochrome grayscale range
  float lum = clamp(aBrightness, 0.0, 1.0);
  float mapped = mix(uMinDigitGray, uMaxDigitGray, lum);
  if (uInvertMapping > 0.5) {
    mapped = mix(uMaxDigitGray, uMinDigitGray, lum);
  }

  vBrightness = mapped;
  vOpacity = aOpacity;
  vSelected = aSelected;
  vDepthFade = depthFade;
  vLightFactor = lightFactor;
  vDisplacement = clamp(dispMag, 0.0, 1.0);

  gl_Position = projectionMatrix * modelViewMatrix * vec4(worldPos, 1.0);
}
`;
