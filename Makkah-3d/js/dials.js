// Live values shared by the scene builders and the lighting presets. The
// preset mixer in atmosphere.js writes them, and shaders keep a reference to
// the same uniform objects. Nothing here is allocated or replaced per frame.
export const dials = {
  // Share of hotel rooms and city windows that are lit, and their strength.
  windows: {value: 0},
  // Spire beacon. `pulse` is the animated multiplier derived from `beacon`.
  beacon: {value: 0},
  pulse: {value: 1},
  // Opacity of the aerial haze layers in front of the mountain ridges.
  haze: {value: 0}
};

const calm = matchMedia('(prefers-reduced-motion: reduce)');
export function animateDials(seconds) {
  dials.pulse.value = calm.matches ? 1 : 1 + dials.beacon.value * .30 * Math.sin(seconds * 1.7);
}
