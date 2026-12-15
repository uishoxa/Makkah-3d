import * as THREE from 'three';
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

// Periodic, seeded value noise with domain warping. Bake once at 2K, then let
// hardware mipmapping and anisotropic filtering resolve glancing angles.
function marbleTexture(renderer) {
  const size = 2048;
  let seed = 419;
  const random = () => ((seed = Math.imul(1664525, seed) + 1013904223 >>> 0) / 4294967296);
  const values = Float32Array.from({ length: 256 * 256 }, random);
  function noise(x, y, mask) {
    const ix = Math.floor(x), iy = Math.floor(y);
    const x0 = ix & mask, x1 = (ix + 1) & mask;
    const y0 = (iy & mask) << 8, y1 = ((iy + 1) & mask) << 8;
    x -= ix; y -= iy;
    x *= x * (3 - 2 * x); y *= y * (3 - 2 * y);
    return (values[y0 + x0] * (1 - x) + values[y0 + x1] * x) * (1 - y)
         + (values[y1 + x0] * (1 - x) + values[y1 + x1] * x) * y;
  }
  const data = new Uint8Array(size * size * 4);
  for (let y = 0, i = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const grain = noise(u * 256, v * 256, 255);
      const cloud = noise(u * 8, v * 8, 7);
      const warp = cloud * .42 + .18 * noise(u * 32, v * 32, 31)
        + .052 * noise(u * 128, v * 128, 127) + .024 * grain;
      const a = noise((u + v) * 8 + warp * 3, v * 4 + warp, 3);
      const b = Math.abs(a + .08 * grain - .54);
      const veins = 23 / (1 + b * b * 4700) + 12 / (1 + b * b * 155);
      const tone = 232 + 12 * cloud + (grain - .5) * 9 + (random() - .5) * 12 - veins;
      data[i++] = tone - 6;
      data[i++] = tone - 3;
      data[i++] = Math.min(255, tone + 1);
      data[i++] = 255;
    }
  }
  const texture = new THREE.DataTexture(data, size, size);
  texture.name = 'Veined marble • 8 m';
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.setScalar(1 / 8);
  texture.magFilter = THREE.LinearFilter;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.generateMipmaps = true;
  texture.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.needsUpdate = true;
  return texture;
}

// UVs are measured in metres. A derivative-filtered secondary grid keeps the
// dark inlays sharp at eye level without producing moiré from the plan camera.
const stonePattern = /* glsl */`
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

function stone(map, reflection) {
  const material = new THREE.MeshStandardMaterial({
    map, color: 0xe4e7ec, roughness: .28, metalness: 0
  });
  material.customProgramCacheKey = () => reflection ? 'polished' : 'satin';
  material.onBeforeCompile = shader => {
    let declarations = '';
    if (reflection) {
      shader.uniforms.uMirror = reflection.tDiffuse;
      shader.uniforms.uProjection = reflection.textureMatrix;
      shader.vertexShader = 'uniform mat4 uProjection; varying vec4 vMirror;\n' +
        shader.vertexShader.replace('#include <begin_vertex>', `
          #include <begin_vertex>
          vMirror = uProjection * vec4(position, 1.);
        `);
      declarations = 'uniform sampler2D uMirror; varying vec4 vMirror;\n';
    }
    shader.fragmentShader = declarations + stonePattern + shader.fragmentShader
      .replace('#include <map_fragment>', `
        vec2 metres = vMapUv * 8. + vec2(1.6, .23);
        vec2 cell = floor(metres / vec2(.8, .95));
        float variation = tileHash(cell);
        vec2 shift = vec2(variation, tileHash(cell.yx + 41.));
        vec3 plate = textureGrad(map, vMapUv + shift, dFdx(vMapUv), dFdy(vMapUv)).rgb;
        float grout = joint(metres, vec2(.8, .95), .005);
        float inlay = joint(metres, vec2(3.2, 1.9), .016);
        float seam = max(.79 * grout, .92 * inlay);
        diffuseColor.rgb *= plate * (.92 + .10 * variation) * (1. - seam);
      `)
      .replace('#include <roughnessmap_fragment>', `
        #include <roughnessmap_fragment>
        roughnessFactor += seam * .38 + .075 * variation;
      `);
    if (reflection) {
      shader.fragmentShader = shader.fragmentShader.replace('#include <opaque_fragment>', `
        vec2 uvR = vMirror.xy / vMirror.w;
        float grazing = 1. - clamp(dot(normal, geometryViewDir), 0., 1.);
        float polish = (.055 + .68 * pow(grazing, 3.4)) * (1. - seam);
        uvR.y += .003 * (variation - .5) + .007 * (plate.g - .8);
        float blur = .001 + .006 * grazing + .003 * variation;
        vec3 mirrored = texture2D(uMirror, uvR).rgb * .28;
        for (int i = 1; i <= 3; i++) {
          vec2 delta = vec2(.23, 1.) * float(i) * blur;
          mirrored += .12 * (texture2D(uMirror, uvR + delta).rgb
                           + texture2D(uMirror, uvR - delta).rgb);
        }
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

export function buildWorld(scene, renderer) {
  const terrain = makeTerrain();
  const map = marbleTexture(renderer);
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
    textureWidth: 768, textureHeight: 512, multisample: 0, clipBias: .0001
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
  return {
    walkableFloors,
    heightAt: terrain.heightAt,
    constrain: terrain.constrain,
    bounds: new THREE.Box2().setFromPoints(outer),
    resize(width, height) {
      const factor = Math.min(.65, 1024 / Math.max(width, height));
      floor.getRenderTarget().setSize(Math.ceil(width * factor), Math.ceil(height * factor));
    }
  };
}
