import * as THREE from "three";

export function fitToHeight(object, meters, { groundIt = true, center = true } = {}) {
  object.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(object);
  const size = box.getSize(new THREE.Vector3());
  if (size.y === 0) throw new Error(`fitToHeight: "${object.name || "model"}" has no height`);
  object.scale.multiplyScalar(meters / size.y);
  object.updateMatrixWorld(true);
  const fitted = new THREE.Box3().setFromObject(object);
  if (center) {
    const mid = fitted.getCenter(new THREE.Vector3());
    object.position.x -= mid.x;
    object.position.z -= mid.z;
  }
  if (groundIt) object.position.y -= fitted.min.y;
  return object;
}

export function fitToReference(object, reference, ratio) {
  const refHeight = new THREE.Box3().setFromObject(reference).getSize(new THREE.Vector3()).y;
  return fitToHeight(object, refHeight * ratio);
}
