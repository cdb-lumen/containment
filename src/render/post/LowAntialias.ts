/**
 * Low's final presentation filter has five fixed reads and no edge search.
 * Blend along the local edge tangent; the original pixel retains at least 75%
 * weight so one-pixel prop ink and two-pixel actor contours remain deliberate.
 * The sRGB presentation texture decodes to linear on sampling; perceptual sqrt
 * luminance detects dark edges accurately and output converts once.
 */
export const lowAntialiasFragment = /* glsl */ `
uniform sampler2D tDiffuse;
uniform vec2 resolution;
varying vec2 vUv;
void main() {
  vec4 center = texture2D(tDiffuse, vUv);
  vec3 north = texture2D(tDiffuse, vUv + vec2(0.0, resolution.y)).rgb;
  vec3 south = texture2D(tDiffuse, vUv - vec2(0.0, resolution.y)).rgb;
  vec3 east = texture2D(tDiffuse, vUv + vec2(resolution.x, 0.0)).rgb;
  vec3 west = texture2D(tDiffuse, vUv - vec2(resolution.x, 0.0)).rgb;
  const vec3 luma = vec3(.2126, .7152, .0722);
  float lc = sqrt(max(dot(center.rgb, luma), 0.0));
  float ln = sqrt(max(dot(north, luma), 0.0)), ls = sqrt(max(dot(south, luma), 0.0));
  float le = sqrt(max(dot(east, luma), 0.0)), lw = sqrt(max(dot(west, luma), 0.0));
  float minimum = min(lc, min(min(ln, ls), min(le, lw)));
  float maximum = max(lc, max(max(ln, ls), max(le, lw)));
  float contrast = maximum - minimum;
  vec2 gradient = abs(vec2(le - lw, ln - ls));
  vec2 tangent = (gradient.yx + vec2(.0001)) / (gradient.x + gradient.y + .0002);
  vec3 adjacent = .5 * ((east + west) * tangent.x + (north + south) * tangent.y);
  float localMean = (ln + ls + le + lw) * .25;
  float subpixel = abs(localMean - lc) / max(contrast, .0001);
  // Flat fields and linear lighting gradients are exact pass-through. Convex
  // blending cannot add overshoot, halos or a darker line than the input.
  float blend = .25 * smoothstep(.06, .4, subpixel)
    * smoothstep(max(.04, maximum * .10), max(.08, maximum * .22), contrast);
  gl_FragColor = vec4(mix(center.rgb, adjacent, blend), center.a);
  #include <colorspace_fragment>
  float finalDither = fract(52.9829189 * fract(dot(gl_FragCoord.yx + 19.0, vec2(0.06711056, 0.00583715))));
  gl_FragColor.rgb += (finalDither - 0.5) / 255.0;
}
`;
