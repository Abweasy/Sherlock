// One material for every solid thing in the scene. Colour and finish travel
// with each vertex, so a whole stretch of maze can be drawn in a single call.
import { THREE } from './kit.js';

/** Shared by every material here and updated once per frame. */
export const world = {
  uTime: { value: 0 },
  uGlitch: { value: 1e4 }, // z at which the glitch begins
  uDark: { value: 0 }, // 1 during a blackout
  uLamps: { value: Array.from({ length: 8 }, () => new THREE.Vector3()) }, // x, z, reach
};

/** Light that three.js knows nothing about: the glitch's glow, and lamps in the dark. */
export const LIGHTING = /* glsl */`
uniform float uTime;
uniform float uGlitch;
uniform float uDark;
uniform vec3 uLamps[8];
varying vec3 vSpot;

float lampLight() {
  if (uDark <= 0.0) return 1.0;
  float lit = 0.035;
  for (int i = 0; i < 8; i++) {
    vec2 to = vSpot.xz - uLamps[i].xy;
    lit += exp(-dot(to, to) / max(uLamps[i].z * uLamps[i].z, 1e-4));
  }
  return mix(1.0, min(lit, 1.1), uDark);
}

vec3 glitchLight(vec3 base, vec3 viewNormal) {
  float near = clamp(1.0 - (uGlitch - vSpot.z) / 8.0, 0.0, 1.0);
  if (near <= 0.0) return vec3(0.0);
  float south = (vec4(viewNormal, 0.0) * viewMatrix).z;
  float flicker = 0.8 + 0.2 * sin(uTime * 23.0 + vSpot.x * 1.3) * sin(uTime * 7.0);
  vec3 hue = mix(vec3(1.0, 0.06, 0.62), vec3(0.12, 0.5, 1.0), 0.5 + 0.5 * sin(vSpot.x * 0.6 + uTime * 2.0));
  return base * hue * near * near * flicker * (0.4 + 0.8 * max(south, 0.0)) * 3.2;
}
`;

const COMBINE = 'vec3 outgoingLight = totalDiffuse + totalSpecular + totalEmissiveRadiance;';
export const LIT = /* glsl */`
vec3 outgoingLight = (totalDiffuse + totalSpecular) * lampLight()
  + glitchLight(diffuseColor.rgb, normal) + totalEmissiveRadiance;`;

export const PLACE = /* glsl */`
#include <project_vertex>
vec4 spot = vec4(transformed, 1.0);
#ifdef USE_INSTANCING
  spot = instanceMatrix * spot;
#endif
vSpot = (modelMatrix * spot).xyz;`;

function patchVertex(shader) {
  shader.vertexShader = shader.vertexShader
    .replace('#include <common>', /* glsl */`#include <common>
      attribute vec4 aTint;
      attribute vec4 aFinish;
      varying vec4 vTint;
      varying vec4 vFinish;
      varying vec3 vSpot;
      #ifdef LIVELY
        attribute vec4 aMood;
        varying vec4 vMood;
      #endif`)
    .replace('#include <begin_vertex>', /* glsl */`#include <begin_vertex>
      vTint = vec4(pow(aTint.rgb, vec3(2.2)), aTint.a);
      vFinish = aFinish;
      #ifdef LIVELY
        vMood = aMood;
        float stride = (aMood.x + aFinish.z) * 6.2832;
        transformed.z += sin(stride) * aFinish.w * 0.2;
        transformed.y += max(0.0, cos(stride)) * aFinish.w * 0.14;
      #endif`)
    .replace('#include <project_vertex>', PLACE);
}

function patchFragment(shader) {
  shader.fragmentShader = shader.fragmentShader
    .replace('#include <common>', /* glsl */`#include <common>
      ${LIGHTING}
      varying vec4 vTint;
      varying vec4 vFinish;
      #ifdef LIVELY
        varying vec4 vMood;
      #endif`)
    .replace('#include <color_fragment>', /* glsl */`
      diffuseColor.rgb *= vTint.rgb;
      #ifdef LIVELY
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.06, 0.16, 0.9) + diffuseColor.rgb * 0.3, vMood.y);
      #endif`)
    .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = vFinish.x;')
    .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = vFinish.y;')
    .replace('#include <emissivemap_fragment>', /* glsl */`
      float glow = vTint.a * 1.5;
      #ifdef LIVELY
        totalEmissiveRadiance += vec3(1.0, 0.35, 0.1) * vMood.z;
      #else
        glow *= 1.0 - vFinish.w * step(0.0, sin(uTime * (2.0 + vFinish.z * 7.0) + vFinish.z * 60.0));
      #endif
      totalEmissiveRadiance += vTint.rgb * glow;`)
    .replace(COMBINE, LIT);
}

/**
 * `lively` is for instanced creatures, which carry an aMood attribute:
 * walking phase, fear, heat, and one spare.
 */
export function solidMaterial({ lively = false, ...options } = {}) {
  const material = new THREE.MeshStandardMaterial(options);
  if (lively) material.defines.LIVELY = '';
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, world);
    patchVertex(shader);
    patchFragment(shader);
  };
  material.customProgramCacheKey = () => `solid${lively}`;
  return material;
}

/** Glowing, see-through surfaces: beams, rings, halos. */
export function glowMaterial(fragment, uniforms = {}, options = {}) {
  return new THREE.ShaderMaterial({
    uniforms: { ...world, ...uniforms },
    vertexShader: /* glsl */`
      varying vec2 vAt;
      varying vec3 vSpot;
      varying vec3 vNormalView;
      varying vec3 vToEye;
      void main() {
        vAt = uv;
        vec4 spot = vec4(position, 1.0);
        #ifdef USE_INSTANCING
          spot = instanceMatrix * spot;
        #endif
        spot = modelMatrix * spot;
        vSpot = spot.xyz;
        vec4 seen = viewMatrix * spot;
        vNormalView = normalMatrix * normal;
        vToEye = -seen.xyz;
        gl_Position = projectionMatrix * seen;
      }`,
    fragmentShader: /* glsl */`
      uniform float uTime;
      varying vec2 vAt;
      varying vec3 vSpot;
      varying vec3 vNormalView;
      varying vec3 vToEye;
      ${fragment}`,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    ...options,
  });
}

/** A little photo studio for shiny things to reflect. */
export function studioLight(renderer) {
  const room = new THREE.Scene();
  const panel = (color, strength, w, h, x, y, z) => {
    const mesh = new THREE.Mesh(
      new THREE.PlaneGeometry(w, h),
      new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(strength), side: THREE.DoubleSide }),
    );
    mesh.position.set(x, y, z);
    mesh.lookAt(0, 0, 0);
    room.add(mesh);
  };
  room.add(new THREE.Mesh(
    new THREE.BoxGeometry(20, 14, 20),
    new THREE.MeshBasicMaterial({ color: '#7d7a86', side: THREE.BackSide }),
  ));
  panel('#fff4e0', 9, 7, 5, -4, 6.4, -5);
  panel('#dcecff', 5, 5, 4, 6, 6.2, 2);
  panel('#ffd9b0', 3.4, 9, 2.4, 0, 2.5, 9.4);
  panel('#a8c8ff', 2.2, 3, 7, 9.4, 1, -3);
  panel('#ffc6d8', 1.6, 3, 7, -9.4, 1, 3);
  panel('#2c2a30', 1, 19, 19, 0, -6.8, 0);
  const generator = new THREE.PMREMGenerator(renderer);
  const { texture } = generator.fromScene(room, 0.03);
  generator.dispose();
  return texture;
}
