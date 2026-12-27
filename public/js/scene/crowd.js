import { THREE } from './kit.js';

/**
 * Many of the same model in a single call. Needs a `lively` material: every one
 * has a mood of its own, made up of walking phase, fear and heat.
 */
export class Crowd {
  constructor(group, geometry, material, size = 40) {
    this.mesh = new THREE.InstancedMesh(geometry.clone(), material, size);
    this.size = size;
    this.mood = new THREE.InstancedBufferAttribute(new Float32Array(size * 4), 4);
    this.mesh.geometry.setAttribute('aMood', this.mood);
    this.mesh.frustumCulled = false;
    this.mesh.castShadow = true;
    group.add(this.mesh);
    this.count = 0;
  }

  add(matrix, phase = 0, fear = 0, heat = 0) {
    if (this.count === this.size) return;
    this.mood.setXYZW(this.count, phase, fear, heat, 0);
    this.mesh.setMatrixAt(this.count++, matrix);
  }

  finish() {
    this.mesh.count = this.count;
    this.mesh.visible = this.count > 0;
    this.mesh.instanceMatrix.needsUpdate = true;
    this.mood.needsUpdate = true;
    this.count = 0;
  }
}
