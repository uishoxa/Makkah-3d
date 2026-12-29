import * as THREE from 'three';

// Decides when a planar mirror has to be drawn again.
//
// A plane mirror shows the same picture for every direction of view from one
// place. The capture is a little wider than the view, so that turning the head
// reuses it, and `textureMatrix` keeps the old capture anchored to the floor.
// Only walking, cloth and new light need new frames, and those are limited
// to `rate` per second. A teleport, preset, resize or change of floor calls
// `expire`, which refreshes the mirror before the next picture is shown.
export function mirrorClock() {
  const eye = new THREE.PerspectiveCamera(), captured = new THREE.Matrix4(), lens = new THREE.Matrix4();
  const here = new THREE.Vector3(), there = new THREE.Vector3(), ahead = new THREE.Vector3(), before = new THREE.Vector3();
  eye.matrixAutoUpdate = eye.matrixWorldAutoUpdate = false;
  let fresh = false, last = 0, stamp;
  return {
    eye, margin: 1.09, rate: 30, captures: 0,
    expire() { fresh = false; },
    due(view, seconds, version) {
      if (!fresh || version !== stamp || !lens.equals(view.projectionMatrix)) return true;
      const age = seconds - last;
      if (captured.equals(view.matrixWorld)) return age >= 1 / 15;
      here.setFromMatrixPosition(view.matrixWorld);
      there.setFromMatrixPosition(captured);
      const moved = here.distanceToSquared(there);
      if (moved > 9) return true;                                      // a jump, not a step
      ahead.setFromMatrixColumn(view.matrixWorld, 2);
      before.setFromMatrixColumn(captured, 2);
      // The margin covers a few degrees of turning.
      const turned = ahead.distanceToSquared(before) > .0019;
      return turned || age >= (moved > 1e-8 ? 1 / this.rate : 1 / 15) - .004;
    },
    // The camera to draw the mirror with.
    aim(view, seconds, version) {
      captured.copy(view.matrixWorld);
      lens.copy(view.projectionMatrix);
      last = seconds; stamp = version; fresh = true; this.captures++;
      if (view.isOrthographicCamera) return view;
      eye.matrixWorld.copy(view.matrixWorld);
      eye.matrixWorldInverse.copy(view.matrixWorldInverse);
      eye.projectionMatrix.copy(view.projectionMatrix);
      eye.projectionMatrix.elements[0] /= this.margin;
      eye.projectionMatrix.elements[5] /= this.margin;
      eye.layers.mask = view.layers.mask;
      eye.far = view.far;
      return eye;
    }
  };
}

// Asks the GPU whether any part of a floor survived the depth test. The answer
// arrives a frame or two later without waiting for it.
export function visibilityProbe(renderer) {
  const gl = renderer.getContext(), query = gl.createQuery();
  let pending = false, open = false, seen = true;
  return {
    get seen() { return seen; },
    assume() { seen = true; },
    begin() {
      if (pending && gl.getQueryParameter(query, gl.QUERY_RESULT_AVAILABLE)) {
        seen = gl.getQueryParameter(query, gl.QUERY_RESULT) > 0;
        pending = false;
      }
      if (pending) return;
      gl.beginQuery(gl.ANY_SAMPLES_PASSED_CONSERVATIVE, query);
      open = true;
    },
    end() {
      if (!open) return;
      gl.endQuery(gl.ANY_SAMPLES_PASSED_CONSERVATIVE);
      open = false;
      pending = true;
    }
  };
}
