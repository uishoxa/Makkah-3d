import * as THREE from 'three';

// Pay every first-use cost before the walk begins: compile the programs in
// parallel, send the textures and buffers to the GPU, and draw each cluster
// once at every level into a corner of the frame. Without this, each new view
// stops while the driver builds what it needs.
const breathe = () => new Promise(resolve => {
  const channel = new MessageChannel();
  channel.port1.onmessage = () => { channel.port1.close(); resolve(); };
  channel.port2.postMessage(0);
});

export async function warmUp({renderer, scene, camera, atmosphere, detail, controls}) {
  const report = {}, started = performance.now(), target = atmosphere.composer.readBuffer;
  let mark = started;
  const lap = name => { const now = performance.now(); report[name] = Math.round(now - mark); mark = now; };
  let shown = 0;
  async function step(share) {
    if (performance.now() - shown < 40) return;
    controls.progress('Preparing scene… ' + Math.round(share * 100) + '%');
    await breathe();
    shown = performance.now();
  }
  await step(0);

  // The programs depend on the target they draw into.
  renderer.setRenderTarget(target);
  camera.updateMatrixWorld();
  const parallel = renderer.getContext().getExtension('KHR_parallel_shader_compile');
  const compiled = parallel ? renderer.compileAsync(scene, camera) : renderer.compile(scene, camera);
  renderer.setRenderTarget(null);
  if (parallel) await compiled;
  lap('programs');

  const textures = new Set();
  const collect = value => { if (value?.isTexture && !value.isRenderTargetTexture && value.image) textures.add(value); };
  scene.traverse(({material}) => {
    for (const m of [material].flat()) {
      if (!m) continue;
      for (const key in m) collect(m[key]);
      for (const key in m.uniforms) collect(m.uniforms[key].value);
    }
  });
  let done = 0;
  for (const texture of textures) {
    renderer.initTexture(texture);
    await step(.3 + .4 * ++done / textures.size);
  }
  lap('textures');

  await detail.ready;
  lap('levels');

  const {parts} = detail, choose = scene.onBeforeRender, drawn = new WeakSet(), jobs = [];
  for (const part of parts) for (const geometry of new Set(part.levels)) {
    // One draw per buffer set is enough. Clusters own their matrices.
    if (geometry !== part.levels[0] && drawn.has(geometry)) continue;
    drawn.add(geometry);
    jobs.push([part, geometry]);
  }
  jobs.sort((a, b) => a[0].levels.indexOf(a[1]) - b[0].levels.indexOf(b[1]));
  const view = camera.clone();
  view.layers.enableAll();
  for (let at = 0; at < jobs.length;) {
    for (const {mesh} of parts) mesh.layers.mask = 0;
    const busy = new Set();
    let load = 0;
    for (; at < jobs.length && load < 4e5 && busy.size < 160; at++) {
      const [{mesh, mask}, geometry] = jobs[at];
      if (busy.has(mesh)) break;
      busy.add(mesh);
      mesh.layers.mask = mask;
      mesh.geometry = geometry;
      load += (geometry.index ?? geometry.attributes.position).count / 3 * (mesh.isInstancedMesh ? mesh.count : 1);
    }
    scene.onBeforeRender = () => {};
    renderer.setRenderTarget(target);
    target.viewport.set(0, 0, 16, 16);
    renderer.setRenderTarget(target);
    renderer.render(scene, view);
    scene.onBeforeRender = choose;
    target.viewport.set(0, 0, target.width, target.height);
    renderer.setRenderTarget(null);
    await step(.7 + .28 * at / jobs.length);
  }
  lap('geometry');
  // One complete frame captures the shadow and the mirrors and builds the
  // full-screen programs.
  atmosphere.render(controls.view, 0);
  // The commands above only queue the work. Opening the start button before
  // the GPU is through would turn the rest into one long first frame.
  const gl = renderer.getContext(), fence = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
  gl.flush();
  while (gl.getSyncParameter(fence, gl.SYNC_STATUS) !== gl.SIGNALED && !gl.isContextLost()) await new Promise(resolve => setTimeout(resolve, 20));
  gl.deleteSync(fence);
  lap('frame');
  report.total = Math.round(performance.now() - started);
  controls.open();
  return report;
}
