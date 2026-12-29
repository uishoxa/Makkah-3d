import { MeshoptSimplifier } from '../vendor/meshoptimizer/meshopt_simplifier.js';

// Runs in a worker, or on the page where workers are not allowed. Plain arrays
// in, one index per level out, or null where a level saves too little.
export const ready = MeshoptSimplifier.ready;

export function reduce({ position, extra, width, weights, index, steps, radius }) {
  let order = index, last = index.length;
  return steps.map((step, i) => {
    // Skip the finest step on broad rock faces, not on compact ornament.
    if (last < 72 || step < .01 && index.length > 2e5 && radius > 20) return null;
    // Each level starts from the one before. The steps grow by a factor of
    // three, so the sum of all departures stays within the step.
    const [slim] = MeshoptSimplifier.simplifyWithAttributes(order, position, 3, extra, width, weights[i],
      null, 0, step * .67, ['ErrorAbsolute', 'Permissive']);
    if (!slim.length) return null;
    order = slim;
    if (slim.length > .75 * last) return null;
    last = slim.length;
    return slim;
  });
}

if (typeof WorkerGlobalScope !== 'undefined' && self instanceof WorkerGlobalScope) {
  self.onmessage = async ({ data }) => {
    await ready;
    const levels = reduce(data);
    self.postMessage({ id: data.id, levels }, [...new Set(levels.filter(Boolean).map(a => a.buffer))]);
  };
}
