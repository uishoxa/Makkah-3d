import { Color, Vector2, Vector3 } from 'three';

// Live values shared by the scene builders and the lighting presets. The
// preset mixer in atmosphere.js writes them, and shaders keep a reference to
// the same uniform objects. Nothing here is allocated or replaced per frame.
export const dials = {
  // Rendered share of the display resolution, for sizes given in pixels.
  resolution: {value: 1},
  // Share of hotel rooms and city windows that are lit, and their strength.
  windows: {value: 0},
  // Spire beacon. `pulse` is the animated multiplier derived from `beacon`.
  beacon: {value: 0},
  pulse: {value: 1},
  // Slow red blink of the aviation lights, animated from `aviation`.
  aviation: {value: 0},
  blink: {value: 0},
  // Extra air between the mosque and the towers directly behind it.
  veil: {value: 0},
  // Opacity of the aerial haze layers in front of the mountain ridges.
  haze: {value: 0},
  // Cooling mist at the gate approach, by day only, and its clock.
  mist: {value: 0},
  time: {value: 0},
  // Sunbeam and lit dust under the Safa oculus. Zero at night.
  shaft: {value: 0},
  // Light falling through the ten nave skylights, and its colour.
  beam: {value: 0}, beamTint: {value: new Color()},
  // The dome's own gradient, so distant ridges fade into the sky behind them.
  skyZenith: {value: new Color()}, skyMid: {value: new Color()}, skyHorizon: {value: new Color()},
  skyDensity: {value: 0}, skyBand: {value: new Vector2()},
  // Distance in metres where the ridges start to pale, and how slowly.
  ridgeAir: {value: new Vector2(500, 1700)},
  // Lanes and houses on the lower slopes, at sunset and night.
  hillside: {value: 0},
  // Light returned from the courtyard to the underside of the doves.
  flock: {value: new Color()},
  // Clock Tower: hour the hands show, their two angles in radians, the light
  // that shades them on the dial, the green and white halves of the prayer
  // lights, and the beams above the crown.
  clock: {value: 12}, hands: {value: new Vector2()}, sun: {value: new Vector3(0, 1, 0)},
  prayer: {value: new Vector2(1, 1)}, skyBeam: {value: 0}
};

const calm = matchMedia('(prefers-reduced-motion: reduce)');
export function animateDials(seconds) {
  dials.time.value = calm.matches ? 0 : seconds;
  // About 30 flashes a minute with a soft attack, as on real obstruction lights.
  const flash = Math.max(0, Math.sin(seconds * 3.1));
  dials.blink.value = dials.aviation.value * (calm.matches ? .6 : .12 + .88 * flash * flash);
  // The prayer lights breathe between green and white about every nine seconds.
  const breath = calm.matches ? 0 : .34 * Math.sin(seconds * .7);
  dials.prayer.value.set(.82 + breath, .82 - breath);
  dials.pulse.value = calm.matches ? 1 : 1 + dials.beacon.value * .30 * Math.sin(seconds * 1.7);
}
