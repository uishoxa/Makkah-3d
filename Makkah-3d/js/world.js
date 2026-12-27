import * as THREE from 'three';
import { surface, unmixed } from './textures.js';
import { finishInstances } from './instances.js';
import { Reflector } from 'three/addons/objects/Reflector.js';

// Image coordinates refer to the supplied 1024 × 576 plan. +X right, +Z down,
// +Y up. The world origin is the centre of the Kaaba at finished floor level.
export const PLAN = Object.freeze({
  metresPerPixel: 80 / (798 - 670),
  originX: 516, originY: 303,
  // Clockwise from image up, read from the red end of the map compass.
  north: THREE.MathUtils.degToRad(-64)
});

function fromImage([u, v]) {
  return new THREE.Vector2((u - PLAN.originX) * PLAN.metresPerPixel,
                           (v - PLAN.originY) * PLAN.metresPerPixel);
}

// Corresponding corners on the inner opening and outer edge of the terraces.
// Round the corners without moving the straight runs off the traced edges.
const rim = [[379,256],[422,190],[455,182],[586,222],[636,264],[646,332],
  [641,351],[603,405],[470,425],[454,421],[401,379]].map(fromImage);
const edge = [[306,248],[383,132],[455,119],[622,161],[709,221],[724,327],
  [714,369],[655,459],[464,497],[429,488],[332,405]].map(fromImage);

function rounded(points) {
  const path = [];
  points.forEach((b, i) => {
    const before = points[(i + points.length - 1) % points.length];
    const after = points[(i + 1) % points.length];
    const a = b.clone().lerp(before, .18);
    const c = b.clone().lerp(after, .18);
    const curve = new THREE.QuadraticBezierCurve(a, b, c);
    path.push(...curve.getPoints(6));
  });
  return path;
}
const inner = rounded(rim);
const outer = rounded(edge);
const contour = t => inner.map((p, i) => p.clone().lerp(outer[i], t));
const scaled = t => inner.map(p => p.clone().multiplyScalar(t));

// An inward half-plane per segment. These same contours generate the render
// mesh, stair support heights and the swept player's horizontal limits.
function planes(points) {
  return points.map((a, i) => {
    const b = points[(i + 1) % points.length];
    const n = new THREE.Vector2(a.y - b.y, b.x - a.x).normalize();
    return { x: n.x, z: n.y, offset: n.dot(a) };
  });
}

function makeTerrain() {
  const limit = planes(outer);
  const steps = [];
  // Riser dimensions are design assumptions. The plan gives no elevations.
  for (const start of [0, .36, .72]) {
    for (let i = 0; i < 6; i++) {
      const t = start + i * .012;
      const path = contour(t);
      steps.push({ t, path, sides: planes(path), height: (steps.length + 1) * .16 });
    }
  }

  function heightAt(x, z) {
    // Nested convex polygons, searched from the centre out by binary search.
    let lo = 0, hi = steps.length;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      const outside = steps[mid].sides.some(n => n.x * x + n.z * z < n.offset);
      if (outside) lo = mid + 1;
      else hi = mid;
    }
    return lo ? steps[lo - 1].height : 0;
  }

  function constrain(point, radius) {
    for (const n of limit) {
      const penetration = n.offset + radius - point.x * n.x - point.z * n.z;
      if (penetration > 0) {
        point.x += n.x * penetration;
        point.z += n.z * penetration;
      }
    }
  }
  return { steps, heightAt, constrain };
}

// UVs are measured in metres. A derivative-filtered secondary grid keeps the
// dark inlays sharp at eye level without producing moiré from the plan camera.
export const stonePattern = /* glsl */`
${unmixed}
  float tileHash(vec2 p) {
    vec3 h = fract(vec3(p.xyx) * vec3(.1031,.1030,.0973));
    h += dot(h, h.yzx + 33.33);
    return fract((h.x + h.y) * h.z);
  }
  float joint(vec2 p, vec2 spacing, float width) {
    vec2 d = abs(fract(p / spacing + .5) - .5) * spacing;
    vec2 pixel = max(fwidth(p), vec2(.0001));
    vec2 line = clamp((width + .5 * pixel - d) / pixel, 0., 1.)
              * min(vec2(1.), 2. * width / pixel);
    return max(line.x, line.y);
  }
`;

function stone(paving, reflection) {
  const material = new THREE.MeshStandardMaterial({
    ...paving, color: 0xe4e7ec
  });
  material.customProgramCacheKey = () => reflection ? 'polished' : 'satin';
  material.onBeforeCompile = shader => {
    let declarations = '';
    if (reflection) {
      shader.uniforms.uMirror = reflection.tDiffuse;
      shader.uniforms.uProjection = reflection.textureMatrix;
      shader.vertexShader = 'uniform mat4 uProjection; varying vec4 vMirror; varying vec2 vSite;\n' +
        shader.vertexShader.replace('#include <begin_vertex>', `
          #include <begin_vertex>
          vMirror = uProjection * vec4(position, 1.);
          vSite = (modelMatrix * vec4(position, 1.)).xz;
        `);
      declarations = 'uniform sampler2D uMirror; varying vec4 vMirror; varying vec2 vSite;\n';
    }
    shader.fragmentShader = declarations + stonePattern + shader.fragmentShader
      .replace('#include <map_fragment>', `
        vec2 metres = vMapUv * 8. + vec2(1.6, .23);
        vec2 cell = floor(metres / vec2(.8, .95));
        float variation = tileHash(cell), warmth = tileHash(cell + 113.) - .5;
        vec2 shift = vec2(variation, tileHash(cell.yx + 41.));
        vec2 tileUv = vMapUv + shift * unmixed(variation);
        vec3 plate = texture2D(map, tileUv).rgb;
        float grout = joint(metres, vec2(.8, .95), .005);
        float inlay = joint(metres, vec2(3.2, 1.9), .016);
        float seam = max(.79 * grout, .92 * inlay);
        // Each slab was cut from its own block: up to 5% in tone and 3% in warmth.
        diffuseColor.rgb *= plate * (.92 + .10 * variation) * (1. + warmth * vec3(.055, .004, -.065)) * (1. - seam);
      `)
      .replace('#include <roughnessmap_fragment>', `
        float faceRoughness = texture2D(roughnessMap, tileUv).g;
        float roughnessFactor = mix(faceRoughness + .030 * (variation-.5), .80, grout);
        // Grout and expansion joints are both dry and matte.
        roughnessFactor = mix(roughnessFactor, .74, inlay);
        ${reflection ? `
        // Tawaf polishes the inner circuit in soft concentric lanes. The
        // corners outside the main flow keep a slightly drier finish.
        float orbit = length(vSite);
        float lane = .5 + .5 * cos(orbit * 2.7 + .7 * sin(3. * atan(vSite.y, vSite.x + 1e-4)));
        float circuit = smoothstep(7.5, 10.5, orbit) * (1. - smoothstep(23., 35., orbit));
        roughnessFactor += (1. - grout) * (.075 * smoothstep(38., 60., orbit) - circuit * (.040 + .045 * lane));
        roughnessFactor = clamp(roughnessFactor, .06, 1.);` : ''}
      `)
      .replace('#include <normal_fragment_maps>', `
        vec3 polishN = texture2D(normalMap, tileUv).xyz * 2. - 1.;
        vec2 offset = mod(metres + vec2(.4,.475),vec2(.8,.95)) - vec2(.4,.475);
        // Normals point inward at either lip of a recessed joint. Fade when
        // the pixel spans the bevel, before the sign change can shimmer.
        vec2 lip = smoothstep(.002,.006,abs(offset))*(1.-smoothstep(.006,.014,abs(offset)));
        polishN.xy -= .21 * sign(offset) * lip * (1.-smoothstep(.005,.026,fwidth(metres))) * (1.-inlay);
        normal = normalize(tbn * polishN);
      `);
    if (reflection) {
      shader.fragmentShader = shader.fragmentShader.replace('#include <opaque_fragment>', `
        vec2 uvR = vMirror.xy / vMirror.w;
        // Fresnel rises towards the horizon. Rough grout and dry corners
        // lose the image, while the worn circuit keeps it crisp.
        float facing = clamp(dot(normalize(vNormal), geometryViewDir), 0., 1.);
        float grazing = 1. - facing;
        // Honed stone: the polish, the calcite veins and the joints all gate
        // the image, so it breaks at every slab edge.
        float gloss = 1. - smoothstep(.06, .46, roughnessFactor);
        float calcite = smoothstep(.52, .90, plate.g);
        float polish = (.030 + .93 * pow(grazing, 4.4)) * mix(.66, 1., calcite) * (.34 + .66 * gloss * gloss);
        polish *= (1. - .97 * seam) * (1. + .18 * circuit * lane);
        // Each slab sits a hair out of level and has its own lap marks.
        uvR += vec2(.0016, .0030) * (vec2(variation, tileHash(cell.yx + 7.)) - .5) + .005 * (plate.g - .8);
        float blur = .0010 + roughnessFactor * (.010 + .034 * facing * facing);
        vec3 mirrored = texture2D(uMirror, uvR).rgb * .28;
        for (int i = 1; i <= 3; i++) {
          vec2 delta = vec2(.23, 1.) * float(i) * blur;
          mirrored += .12 * (texture2D(uMirror, uvR + delta).rgb
                           + texture2D(uMirror, uvR - delta).rgb);
        }
        // Light returned by the stone itself, warm and cool in broad rings.
        vec3 ringTint = mix(vec3(1.045, 1.005, .945), vec3(.945, .99, 1.055), .5 + .5 * cos(orbit * .24));
        float mirrorLight = dot(mirrored, vec3(.2126, .7152, .0722));
        mirrored = mix(mirrored, mirrorLight * vec3(.97, .98, 1.), .16) * ringTint;
        outgoingLight *= mix(vec3(1.), ringTint, .55);
        outgoingLight = mix(outgoingLight, mirrored, polish);
        #include <opaque_fragment>
      `);
    }
  };
  return material;
}

// Build indexed strips in XZ. Horizontal and vertical faces have separate
// vertices, so a stair nose never inherits a smoothed riser normal.
function builder() {
  const vertices = [], uvs = [], indices = [];
  function vertex(p, h) {
    vertices.push(p.x, h, p.y);
    uvs.push(.8 * p.x + .6 * p.y, -.6 * p.x + .8 * p.y);
  }
  function strip(a, b, y0, y1 = y0) {
    const start = vertices.length / 3;
    for (let i = 0; i < a.length; i++) {
      vertex(a[i], y0); vertex(b[i], y1);
      const j = start + i * 2, k = start + ((i + 1) % a.length) * 2;
      indices.push(j, k, j + 1, k, k + 1, j + 1);
    }
  }
  function build() {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    geo.setIndex(indices);
    geo.computeVertexNormals();
    return geo;
  }
  return { strip, build };
}

// Warm lenses set flush into every third riser of the three short flights.
function stepLights(steps) {
  const poses = [];
  steps.forEach(({path, height}, i) => {
    if (i % 3 !== 1) return;
    let carry = 0;
    path.forEach((a, k) => {
      const b = path[(k + 1) % path.length], length = a.distanceTo(b);
      const yaw = Math.atan2(-(b.y - a.y), b.x - a.x);
      for (let t = 3.4 - carry; t < length; t += 6.8) {
        const p = a.clone().lerp(b, t / length);
        // Local +Z faces the court, down the flight.
        const inwards = Math.sin(yaw) * p.x + Math.cos(yaw) * p.y < 0 ? yaw : yaw + Math.PI;
        poses.push(new THREE.Matrix4().makeRotationY(inwards).setPosition(p.x, height - .082, p.y));
      }
      carry = (carry + length) % 6.8;
    });
  });
  return [
    [new THREE.BoxGeometry(.24, .062, .012), new THREE.MeshStandardMaterial({color: 0xb98a45, roughness: .35, metalness: .8})],
    [new THREE.BoxGeometry(.20, .036, .020), new THREE.MeshBasicMaterial({color: 0xffd79a, toneMapped: false})]
  ].map(([geometry, material]) => {
    const mesh = new THREE.InstancedMesh(geometry, material, poses.length);
    mesh.name = 'Terrace • recessed step lights';
    poses.forEach((pose, i) => mesh.setMatrixAt(i, pose));
    finishInstances(mesh, true);
    return mesh;
  });
}

export function buildWorld(scene, renderer) {
  const terrain = makeTerrain();
  const map = surface('paving');
  const group = new THREE.Group();
  group.name = 'Mataf • ground and terraces';
  scene.add(group);

  // The ~120 m central field and level apron share one reflection plane.
  const disc = builder();
  const field = scaled(.75);
  disc.strip(field.map(() => new THREE.Vector2()), field, 0);
  disc.strip(field, inner, 0);
  const geometry = disc.build().rotateX(Math.PI / 2);
  const floor = new Reflector(geometry, {
    textureWidth: 910, textureHeight: 512, multisample: 0, clipBias: .0001
  });
  floor.name = 'Polished Mataf';
  floor.rotation.x = -Math.PI / 2;
  const mirrorMaterial = floor.material;
  floor.material = stone(map, mirrorMaterial.uniforms);
  mirrorMaterial.dispose();
  floor.receiveShadow = true;
  group.add(floor);
  const walkableFloors = [floor];

  const marble = builder(), dark = builder(), risers = builder();
  for (const [i, step] of terrain.steps.entries()) {
    const { path, height, t } = step;
    const next = terrain.steps[i + 1]?.path ?? outer;
    risers.strip(path, path, height - .16, height);
    const lip = contour(t + .0028);
    dark.strip(path, lip, height);
    if (i % 6 === 5) {
      const bandIn = contour(t + .024);
      const bandOut = contour(t + .030);
      marble.strip(lip, bandIn, height);
      dark.strip(bandIn, bandOut, height);
      marble.strip(bandOut, next, height);
    } else {
      marble.strip(lip, next, height);
    }
  }
  // Pairs of stone inlays delineate the central field and border the apron.
  for (const t of [.75, .755, .974, .98]) dark.strip(scaled(t), scaled(t + .002), .003);
  const top = terrain.steps.at(-1).height;
  const cap = outer.map(p => p.clone().multiplyScalar(1.004));
  risers.strip(outer, outer, top, top + .48);
  marble.strip(outer, cap, top + .48);
  risers.strip(cap, cap, top + .48, -3);

  for (const [name, surface, material] of [
    ['Marble landings', marble, stone(map)],
    ['Nosing and borders', dark, new THREE.MeshStandardMaterial({color: 0x84848c, roughness: .35})],
    ['Risers', risers, new THREE.MeshStandardMaterial({color: 0xd3cdc3, roughness: .65})]
  ]) {
    const mesh = new THREE.Mesh(surface.build(), material);
    mesh.name = name;
    mesh.receiveShadow = true;
    group.add(mesh);
    if (surface !== risers) walkableFloors.push(mesh);
  }
  group.add(...stepLights(terrain.steps));
  return {
    walkableFloors,
    heightAt: terrain.heightAt,
    constrain: terrain.constrain,
    bounds: new THREE.Box2().setFromPoints(outer),
    resize(width, height) {
      // Half resolution, at most 512 lines high.
      const factor = Math.min(.5, 512 / height);
      floor.getRenderTarget().setSize(Math.ceil(width * factor), Math.ceil(height * factor));
    }
  };
}
