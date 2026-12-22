/**
 * The hero photo's look in WebGL: the image covers its circle like CSS
 * `object-fit: cover`, ripples out from the pointer, splits its colours a
 * touch while it moves, and sways gently on scroll.
 */

/** Scale applied to the texture coordinates so the image covers the plane without stretching. */
export function coverScale(imageAspect: number, planeAspect: number): [number, number] {
  return planeAspect > imageAspect ? [1, imageAspect / planeAspect] : [planeAspect / imageAspect, 1];
}

export const VERTEX = /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = vec4(position.xy, 0.0, 1.0);
}
`;

export const FRAGMENT = /* glsl */ `
uniform sampler2D uTexture;
uniform vec2 uCover;
uniform vec2 uMouse;
uniform float uHover;
uniform float uTime;
uniform float uWave;
varying vec2 vUv;

void main() {
  vec2 uv = (vUv - 0.5) * uCover + 0.5;
  float d = distance(vUv, uMouse);
  float ring = sin(d * 30.0 - uTime * 5.0) * 0.014 * uHover * smoothstep(0.5, 0.0, d);
  vec2 away = normalize(vUv - uMouse + 0.0001);
  float sway = sin(vUv.y * 9.0 + uTime * 1.4) * 0.005 * uWave;
  uv += away * ring + vec2(sway, 0.0);
  float split = 0.003 * uHover + 0.006 * uWave;
  vec4 colour = texture2D(uTexture, uv);
  colour.r = texture2D(uTexture, uv + vec2(split, 0.0)).r;
  colour.b = texture2D(uTexture, uv - vec2(split, 0.0)).b;
  gl_FragColor = colour;
}
`;
