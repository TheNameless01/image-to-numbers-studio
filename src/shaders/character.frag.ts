export const CHARACTER_FRAGMENT_SHADER = /* glsl */ `
precision highp float;

uniform sampler2D uGlyphAtlas;
uniform float uInvertMapping;
uniform float uFluidHighlight;

varying vec2 vAtlasUv;
varying float vBrightness;
varying float vOpacity;
varying float vSelected;
varying float vDepthFade;
varying float vLightFactor;
varying float vDisplacement;

void main() {
  vec4 tex = texture2D(uGlyphAtlas, vAtlasUv);

  // Crisp alpha threshold sharpening so readable 0-9 numerals stay razor sharp at any zoom
  float coverage = smoothstep(0.14, 0.62, tex.a);
  if (coverage < 0.02 && vSelected < 0.5) discard;

  // Monochromatic grayscale value modulated by 3-point lighting and depth fade
  float gray = vBrightness;
  if (uInvertMapping < 0.5) {
    // Dark background: bright lights lift white digits slightly; subtle velocity sheen
    gray = clamp(gray * mix(0.68, 1.18, clamp(vLightFactor, 0.0, 1.4)), 0.06, 1.0);
    gray = mix(gray, 1.0, vDisplacement * uFluidHighlight * 0.25);
  } else {
    // Light gallery background: preserve deep ink contrast
    gray = clamp(gray * mix(1.08, 0.72, clamp(vLightFactor - 0.35, 0.0, 1.0)), 0.02, 0.88);
    gray = mix(gray, 0.02, vDisplacement * uFluidHighlight * 0.2);
  }

  float alpha = coverage * vOpacity * vDepthFade;

  // Selected glyph subtle monochrome bounding cue (no neon colors)
  if (vSelected > 0.5) {
    float cellU = fract(vAtlasUv.x * 10.0);
    float border = step(cellU, 0.06) + step(0.94, cellU) + step(vAtlasUv.y, 0.06) + step(0.94, vAtlasUv.y);
    if (border > 0.5) {
      float selGray = uInvertMapping < 0.5 ? 1.0 : 0.0;
      gl_FragColor = vec4(vec3(selGray), 0.75);
      return;
    }
    gray = uInvertMapping < 0.5 ? min(1.0, gray + 0.22) : max(0.0, gray - 0.22);
    alpha = max(alpha, coverage * 0.95);
  }

  if (alpha < 0.015) discard;

  gl_FragColor = vec4(vec3(gray), alpha);
}
`;
