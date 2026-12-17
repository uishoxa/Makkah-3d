// Call after the last matrix write, including each animated door update.
// Three reuses the box, sphere and scratch transforms after the first call.
export function finishInstances(mesh, roomSpanning = false) {
  mesh.instanceMatrix.needsUpdate = true;
  mesh.computeBoundingSphere();
  mesh.computeBoundingBox();
  if (roomSpanning) mesh.frustumCulled = false;
}
