import * as THREE from 'three';
import { PointerLockControls } from 'three/addons/controls/PointerLockControls.js';
import { constrainSite } from './minarets.js';
import { PLAN } from './world.js';

export const EYE_HEIGHT = 1.75;
const RADIUS = .34;
const GRAVITY = 9.81;
const PROBE_OFFSET = 1.5;
const STEP_DOWN = .18;
const FLOOR_EPSILON = .001;
const JUMP_SPEED = 4.3;
// A balcony jump clears the 1.22 m coping with the player's feet.
const GALLERY_JUMP_SPEED = 5.85;
const WORLD_UP = new THREE.Vector3(0, 1, 0);
const movement = new Set(['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ShiftLeft', 'ShiftRight', 'Space', 'KeyQ']);

export function createControls(camera, canvas, world, kaaba, riwaq, exterior, masa) {
  const viewer = document.querySelector('#viewer');
  const start = document.querySelector('#start');
  const status = document.querySelector('#status');
  const mode = document.querySelector('#mode');
  const descend = document.querySelector('#descend');
  const needle = document.querySelector('#needle');
  const scale = document.querySelector('#scale');
  const readouts = ['x','y','z'].map(k => document.getElementById(k));
  const pointer = new PointerLockControls(camera, canvas);
  pointer.pointerSpeed = .8;
  pointer.minPolarAngle = .01;
  pointer.maxPolarAngle = Math.PI - .01;
  camera.rotation.order = 'YXZ';
  camera.position.set(18, EYE_HEIGHT, -24);
  camera.lookAt(0, 4.65, 0);

  // A separate orthographic camera preserves position, yaw and pitch exactly.
  const planCamera = new THREE.OrthographicCamera(-1, 1, 1, -1, .1, 900);
  planCamera.up.set(0, 0, -1);
  planCamera.position.set(0, 310, 0);
  planCamera.lookAt(0, 0, 0);
  planCamera.layers.enable(1);
  const marker = new THREE.Mesh(new THREE.RingGeometry(1.2, 2.1, 32),
    new THREE.MeshBasicMaterial({ color: 0xaf640e, depthTest: false, toneMapped: false }));
  marker.layers.set(1);
  marker.renderOrder = 100;
  planCamera.add(marker);

  let flying = false, overview = false, active = false, dragMode = false;
  let dragId = null, jump = false, grounded = true, verticalSpeed = 0;
  let supportHeight = 0, onGallery = false;
  const velocity = new THREE.Vector3(), wish = new THREE.Vector3();
  const forward = new THREE.Vector3(), right = new THREE.Vector3();
  const galleryFloors = [...(riwaq?.walkableFloors ?? []), ...(exterior?.roofFloors ?? []),
    ...(masa?.walkableFloors ?? [])];
  const walkableFloors = [...world.walkableFloors, ...(exterior?.walkableFloors ?? []), ...galleryFloors];
  const floorRay = new THREE.Raycaster(new THREE.Vector3(), new THREE.Vector3(0, -1, 0));
  floorRay.layers.enable(5); // Mas’a floors are omitted from the Mataf mirror.
  const floorHits = [];
  const normalMatrix = new THREE.Matrix3(), surfaceNormal = new THREE.Vector3();
  for (const mesh of walkableFloors) mesh.updateWorldMatrix(true, false);
  const pressed = new Set();
  const key = code => Number(pressed.has(code));
  const events = new AbortController();
  const listen = (target, name, handler) =>
    target.addEventListener(name, handler, { signal: events.signal });

  function resize(width, height) {
    const aspect = width / height;
    const bounds = exterior?.bounds ?? world.bounds;
    const half = Math.max(Math.abs(bounds.min.y), bounds.max.y,
      Math.max(Math.abs(bounds.min.x), bounds.max.x) / aspect) * 1.12;
    Object.assign(planCamera, {left: -half * aspect, right: half * aspect, top: half, bottom: -half});
    planCamera.updateProjectionMatrix();
    scale.style.width = (80 * height / (2 * half)) + 'px';
  }

  function clearInput() {
    pressed.clear();
    jump = false;
    dragId = null;
    velocity.set(0, 0, 0);
  }
  function refresh() {
    pointer.enabled = active && !overview;
    viewer.toggleAttribute('data-active', active);
    viewer.toggleAttribute('data-plan', overview);
    mode.textContent = overview ? 'Overview' : flying ? 'Fly' : 'Walk';
    scale.hidden = !overview;
    descend.hidden = !flying || overview;
    start.disabled = false;
    start.hidden = active && !overview;
    start.querySelector('span').textContent = overview ? 'Return to view' :
      flying ? 'Click to Fly' : 'Click to Walk';
    status.hidden = !active || overview || !dragMode;
    status.textContent = 'Drag to look · Esc to pause';
  }
  function setOverview(value) {
    overview = value;
    clearInput();
    refresh();
  }
  function setActive(value, drag = false) {
    active = value;
    dragMode = drag;
    clearInput();
    refresh();
  }
  function enter() {
    if (overview) { setOverview(false); return; }
    if (active) return;
    // Some embedded viewers forbid pointer lock. The fallback keeps the same
    // keyboard physics and uses a captured drag for looking around.
    try {
      if (!canvas.requestPointerLock) { setActive(true, true); return; }
      canvas.requestPointerLock()?.catch(() => setActive(true, true));
    } catch {
      setActive(true, true);
    }
  }
  function findFloor(position, lowestY, highestY, allowTerrainStep = false) {
    const origin = floorRay.ray.origin.copy(position);
    origin.y -= PROBE_OFFSET;
    floorRay.near = allowTerrainStep ? 0 : Math.max(0, origin.y - highestY - FLOOR_EPSILON);
    floorRay.far = origin.y - lowestY + FLOOR_EPSILON;
    if (floorRay.far < floorRay.near) return null;
    floorHits.length = 0;
    floorRay.intersectObjects(walkableFloors, false, floorHits);
    for (const hit of floorHits) {
      if (hit.point.y > highestY + FLOOR_EPSILON && galleryFloors.includes(hit.object)) continue;
      normalMatrix.getNormalMatrix(hit.object.matrixWorld);
      surfaceNormal.copy(hit.face.normal).applyNormalMatrix(normalMatrix);
      if (surfaceNormal.y > .7) return hit;
    }
    return null;
  }

  function land(position, floorHit) {
    supportHeight = floorHit.point.y;
    onGallery = galleryFloors.includes(floorHit.object);
    position.y = supportHeight + EYE_HEIGHT;
    verticalSpeed = 0;
    grounded = true;
  }

  function startWalking() {
    const p = camera.position;
    constrainSite(world, exterior, p, RADIUS, flying, EYE_HEIGHT);
    kaaba.constrain(p, RADIUS);
    // Flying can hover closer to the terrain than the standing eye height.
    // Raise the probe out of the terrain before looking for standing support.
    p.y = Math.max(p.y, world.heightAt(p.x, p.z) + EYE_HEIGHT);
    const floorHit = findFloor(p, p.y - EYE_HEIGHT - STEP_DOWN, p.y - PROBE_OFFSET);
    if (floorHit) land(p, floorHit);
    riwaq?.constrain(p, RADIUS, false, p.y - EYE_HEIGHT);
  }

  pointer.addEventListener('lock', () => setActive(true));
  pointer.addEventListener('unlock', () => setActive(false));
  listen(document, 'pointerlockerror', () => setActive(true, true));
  listen(start, 'click', enter);
  listen(canvas, 'click', event => {
    if (event.pointerType === 'touch' && viewer.hasAttribute('data-clean')) {
      toggleHUD();
      return;
    }
    if (!active || overview) enter();
  });
  listen(canvas, 'pointerdown', e => {
    if (!dragMode || overview) return;
    dragId = e.pointerId;
    canvas.setPointerCapture(dragId);
  });
  listen(canvas, 'lostpointercapture', () => { dragId = null; });
  listen(canvas, 'pointermove', e => {
    if (dragId !== e.pointerId || !dragMode || overview) return;
    camera.rotation.y -= e.movementX * .003;
    camera.rotation.x = THREE.MathUtils.clamp(camera.rotation.x - e.movementY * .003, -1.56, 1.56);
  });
  listen(window, 'blur', clearInput);
  listen(window, 'keyup', e => pressed.delete(e.code));
  const gate = exterior.gates.find(g => g.name === 'King Abdulaziz');
  const north = new THREE.Vector3(Math.sin(PLAN.north), 0, -Math.cos(PLAN.north));
  const local = (x, y, z) => kaaba.volume.localToWorld(new THREE.Vector3(x, y, z));
  const point = (p, y) => new THREE.Vector3(p.x, y, p.y);
  // Work in the same radial frame as the second-floor slabs. The fourth
  // bay after the north gate has an unobstructed sightline through the rail.
  const balcony = riwaq.roofEdge[4].clone().lerp(riwaq.roofEdge[5], .5).multiplyScalar(1.032 / 1.275);
  const stops = {
    mataf: [local(10.5, EYE_HEIGHT, -24), local(2.38, 5.9, -5.09)],
    hijr: [local(-18, EYE_HEIGHT, -24), local(-7, 4.4, -11.1)],
    riwaq: [point(balcony, 12 + EYE_HEIGHT), new THREE.Vector3(0, 8.9, 0)],
    // Fourteen degrees up the nave: the skylight, the piers with their air
    // outlets, the far arch and the marble spine all fit one frame.
    hall: [north.clone().multiplyScalar(202).setY(exterior.elevation + EYE_HEIGHT),
           north.clone().multiplyScalar(242).setY(exterior.elevation + 11.72)],
    gate: [point(gate.at(0, 59), exterior.elevation + EYE_HEIGHT), point(gate.center, 21)]
  };
  const destinations = {4:['mataf'], 5:['hijr'], 6:['riwaq'], 7:['hall'], 8:['safa','green'], 9:['gate','portal']};
  const places = document.querySelectorAll('[data-place]');
  const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)');
  let current = '', transition;
  function arrive(name) {
    clearInput();
    overview = flying = onGallery = false;
    verticalSpeed = 0;
    if (Object.hasOwn(stops, name)) {
      const [position, target] = stops[name];
      camera.position.copy(position);
      camera.lookAt(target);
    } else if (masa.stops.includes(name)) {
      masa.visit(camera, name, EYE_HEIGHT);
    } else {
      flying = exterior.towerView(name, camera, EYE_HEIGHT).flying;
    }
    grounded = false;
    if (!flying) startWalking();
    refresh();
  }
  function visit(name, animate = true) {
    if (!Object.hasOwn(stops, name) && !masa.stops.includes(name) &&
        !['portal','tower','clock'].includes(name)) return;
    current = name;
    for (const button of places) {
      const options = destinations[button.dataset.place];
      button.setAttribute('aria-pressed', options.includes(name));
      if (options.length > 1) {
        const index = options.indexOf(name);
        button.querySelector('span').textContent = button.dataset.labels.split('|')[index + 1];
      }
    }
    if (transition) { transition.onfinish = null; transition.cancel(); }
    // Fade through black so the eye never travels through walls or decks.
    if (!animate || reduceMotion.matches) { arrive(name); return; }
    transition = canvas.animate([{opacity:1},{opacity:0}], {duration:145, easing:'ease-in', fill:'forwards'});
    transition.onfinish = () => {
      transition.cancel();
      arrive(name);
      transition = canvas.animate([{opacity:0},{opacity:1}], {duration:275, easing:'ease-out'});
    };
  }
  function preset(number) {
    const [first, second] = destinations[number];
    visit(second && current === first ? second : first);
  }
  for (const button of places) listen(button, 'click', () => preset(button.dataset.place));
  function toggleHUD() {
    marker.visible = !viewer.toggleAttribute('data-clean');
  }
  listen(document.getElementById('hide-hud'), 'click', toggleHUD);
  visit(location.hash.slice(1), false);
  listen(window, 'hashchange', () => visit(location.hash.slice(1)));
  listen(window, 'keydown', e => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (!e.repeat && /^(Digit|Numpad)[4-9]$/.test(e.code)) {
      preset(e.code.at(-1));
      return;
    }
    if (e.code === 'KeyH' && !e.repeat) { toggleHUD(); return; }
    if (masa && e.code === 'KeyM' && !e.repeat) {
      visit(masa.stops[(masa.stops.indexOf(current) + 1) % masa.stops.length]);
      return;
    }
    if (e.code === 'KeyC' && !e.repeat) {
      setOverview(!overview);
      return;
    }
    if (overview) return;
    if (e.code === 'KeyF' && !e.repeat) {
      flying = !flying;
      jump = false;
      velocity.set(0, 0, 0);
      verticalSpeed = 0;
      grounded = false;
      onGallery = false;
      if (!flying) startWalking();
      refresh();
    }
    if (!active) return;
    if (e.code === 'Escape' && dragMode) setActive(false);
    if (!movement.has(e.code)) return;
    e.preventDefault();
    if (e.code === 'Space' && !e.repeat && !flying && grounded) jump = true;
    pressed.add(e.code);
  });

  function integrate(dt) {
    const p = camera.position;
    pointer.getDirection(forward);
    if (!flying) { forward.y = 0; forward.normalize(); }
    right.crossVectors(forward, WORLD_UP).normalize();
    wish.copy(forward).multiplyScalar(key('KeyW') - key('KeyS'));
    wish.addScaledVector(right, key('KeyD') - key('KeyA'));
    if (flying) wish.y += key('Space') - key('KeyQ');
    const fast = key('ShiftLeft') || key('ShiftRight');
    const speed = flying ? (fast ? 22 : 7) : (fast ? 5.6 : 1.65);
    wish.normalize().multiplyScalar(speed);
    velocity.lerp(wish, 1 - Math.exp(-(flying ? 6 : 13) * dt));
    const previousY = p.y;
    if (velocity.lengthSq() < 1e-9) velocity.set(0, 0, 0);
    p.addScaledVector(velocity, dt);
    constrainSite(world, exterior, p, RADIUS, flying, EYE_HEIGHT);
    riwaq?.constrain(p, RADIUS, flying, p.y - EYE_HEIGHT);
    if (flying && previousY >= kaaba.height + .4 && kaaba.contains(p, RADIUS)) {
      // Approach the roof from above without being pushed sideways.
      p.y = Math.max(p.y, kaaba.height + .4);
    } else if (!flying || p.y < kaaba.height + .4) {
      kaaba.constrain(p, RADIUS, flying, previousY);
    }
    if (flying) {
      const ground = world.heightAt(p.x, p.z);
      p.y = THREE.MathUtils.clamp(p.y, ground + .5, 240);
      return;
    }
    if (jump && grounded) {
      verticalSpeed = onGallery ? GALLERY_JUMP_SPEED : JUMP_SPEED;
      grounded = false;
    }
    jump = false;
    if (grounded) {
      const floorHit = findFloor(p, supportHeight - STEP_DOWN, p.y - PROBE_OFFSET);
      if (floorHit) {
        supportHeight = floorHit.point.y;
        onGallery = galleryFloors.includes(floorHit.object);
        const eyeTarget = supportHeight + EYE_HEIGHT;
        p.y = THREE.MathUtils.damp(p.y, eyeTarget, 22, dt);
        if (Math.abs(p.y - eyeTarget) < .0001) p.y = eyeTarget;
        return;
      }
      grounded = false;
    }
    const nextY = p.y + (verticalSpeed - GRAVITY * dt / 2) * dt;
    verticalSpeed -= GRAVITY * dt;
    if (nextY <= p.y) {
      // Catch slabs crossed by the feet. A rising terrain tread may also
      // enter the probe's step clearance as the player moves laterally.
      const floorHit = findFloor(p, nextY - EYE_HEIGHT, p.y - EYE_HEIGHT, true);
      if (floorHit) {
        land(p, floorHit);
        return;
      }
    }
    p.y = nextY;
  }

  let lastAngle;
  const lastPosition = new THREE.Vector3(NaN, NaN, NaN);
  function update(dt) {
    // Static decks need no new ray hits when only yaw or pitch changes.
    const resting = grounded && !jump && !pressed.size && !velocity.lengthSq() &&
      camera.position.y === supportHeight + EYE_HEIGHT && lastPosition.equals(camera.position);
    if (active && !overview && !resting) {
      // Substep even at low frame rates to avoid skipping narrow stair treads.
      const count = Math.max(1, Math.ceil(dt * 120));
      for (let i = 0; i < count; i++) integrate(dt / count);
    }
    const p = camera.position;
    if (overview) marker.position.set(p.x, -p.z, -280);
    const angle = PLAN.north + (overview ? 0 : camera.rotation.y);
    if (lastAngle !== angle) {
      needle.setAttribute('transform', 'rotate(' + THREE.MathUtils.radToDeg(angle) + ')');
      lastAngle = angle;
    }
    for (let i = 0; i < 3; i++) {
      const coordinate = p.getComponent(i);
      if (lastPosition.getComponent(i) === coordinate) continue;
      lastPosition.setComponent(i, coordinate);
      const value = coordinate.toFixed(2);
      if (readouts[i].value !== value) readouts[i].value = value;
    }
  }

  refresh();
  return {
    planCamera, resize, update,
    get view() { return overview ? planCamera : camera; },
    dispose() {
      transition?.cancel();
      events.abort();
      if (pointer.isLocked) pointer.unlock();
      pointer.dispose();
      marker.geometry.dispose();
      marker.material.dispose();
    }
  };
}
