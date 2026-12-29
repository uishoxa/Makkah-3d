// Graphics settings and the automatic governor.
//
// Every option changes a number that the renderer reads. Nothing rebuilds the
// scene, reloads a texture or compiles a program, so presets can be switched
// at any time.

const KEY = 'makkah-3d.graphics';
// scale       internal resolution as a share of the display
// dynamic     lower that share while the GPU stays overloaded
// reflections mirror quality: [lines, refreshes per second, detail factor]
// bloom       share of the frame the blur works on, 0 is off
// detail      largest departure from the full geometry, in pixels, 0 is none
// filtering   texture anisotropy
const PRESETS = {
  ultra: {scale: 1, dynamic: false, reflections: 'ultra', bloom: 'full', detail: 'full', filtering: 16, antialias: true},
  high: {scale: 1, dynamic: false, reflections: 'high', bloom: 'full', detail: 'high', filtering: 16, antialias: true},
  balanced: {scale: 1, dynamic: false, reflections: 'balanced', bloom: 'full', detail: 'balanced', filtering: 8, antialias: true},
  performance: {scale: 1, dynamic: true, reflections: 'low', bloom: 'half', detail: 'low', filtering: 4, antialias: true}
};
const REFLECTIONS = {ultra: [512, 240, 0], high: [512, 30, 1.6], balanced: [448, 30, 2.4], low: [320, 20, 4]};
const DETAIL = {full: 0, high: .6, balanced: 1, low: 2};
const BLOOM = {full: 1, half: .5, off: 0};
const DEFAULT = {preset: 'auto', overlay: false};
const LADDER = ['high', 'balanced'];               // what AUTO tries before resolution
const SCALES = [1, .92, .84, .75];

export function createQuality(app) {
  const {renderer, atmosphere, detail, mirrors, scene, profiler, resize} = app;
  const panel = document.querySelector('#graphics'), fields = panel ? [...panel.querySelectorAll('[data-setting]')] : [];
  const gl = renderer.getContext(), aniso = gl.getExtension('EXT_texture_filter_anisotropic');
  const most = renderer.capabilities.getMaxAnisotropy();
  const query = new URLSearchParams(location.search).get('quality');
  let saved = DEFAULT, applied = {};
  try { saved = {...DEFAULT, ...JSON.parse(localStorage.getItem(KEY) ?? '{}')}; } catch { /* private window */ }
  if (query === 'auto' || PRESETS[query]) saved = {...DEFAULT, preset: query};
  const auto = {rung: 0, scale: 0};

  // The settings in force: preset, then the user's own changes to it.
  function current() {
    const base = saved.preset === 'auto' ? {...PRESETS[LADDER[auto.rung]], dynamic: true} : PRESETS[saved.preset] ?? PRESETS.high;
    return {...base, ...saved.custom};
  }

  // Three.js writes the anisotropy of a texture only when it uploads the
  // picture. Set the sampler of the finished texture instead.
  function filter(level) {
    if (!aniso) return;
    const seen = new Set();
    const set = texture => {
      if (!texture?.isTexture || texture.isRenderTargetTexture || seen.has(texture) || texture.anisotropy <= 1) return;
      seen.add(texture);
      texture.userData.anisotropy ??= texture.anisotropy;
      texture.anisotropy = Math.min(texture.userData.anisotropy, level, most);
      const handle = renderer.properties.get(texture).__webglTexture;
      if (!handle) return;
      renderer.state.bindTexture(gl.TEXTURE_2D, handle);
      gl.texParameterf(gl.TEXTURE_2D, aniso.TEXTURE_MAX_ANISOTROPY_EXT, texture.anisotropy);
    };
    scene.traverse(({material}) => {
      for (const m of [material].flat()) {
        if (!m) continue;
        for (const key in m) set(m[key]);
        for (const key in m.uniforms) set(m.uniforms[key].value);
      }
    });
    renderer.state.unbindTexture();
  }

  function apply(first = false) {
    const next = current();
    const scale = Math.max(.5, next.scale * (next.dynamic ? SCALES[auto.scale] : 1));
    const changed = key => first || applied[key] !== next[key];
    detail.setTolerance(DETAIL[next.detail]);
    const [lines, rate, coarser] = REFLECTIONS[next.reflections];
    app.mirrorDetail = coarser;
    for (const mirror of mirrors) {
      mirror.clock.rate = rate;
      if (mirror.lines !== lines) { mirror.lines = lines; mirror.resize(window.innerWidth, window.innerHeight); }
    }
    if (changed('bloom')) atmosphere.bloomQuality = BLOOM[next.bloom];
    if (changed('antialias')) atmosphere.antialias = next.antialias;
    if (changed('filtering')) filter(next.filtering);
    atmosphere.scale = scale;
    applied = next;
    profiler.panel.dataset.quality = saved.preset + (saved.custom && Object.keys(saved.custom).length ? ' · custom' : '') +
      (saved.preset === 'auto' ? ' → ' + LADDER[auto.rung] : '');
    profiler.visible = Boolean(saved.overlay);
    for (const field of fields) {
      const value = field.dataset.setting in saved ? saved[field.dataset.setting] : next[field.dataset.setting];
      if (field.type === 'checkbox') field.checked = Boolean(value); else field.value = String(value);
    }
  }

  function store() {
    try { localStorage.setItem(KEY, JSON.stringify(saved)); } catch { /* private window */ }
  }
  function set(name, value) {
    if (name === 'preset') { saved = {preset: value, overlay: saved.overlay}; auto.rung = auto.scale = 0; govern.rest(); }
    else if (name === 'overlay') saved = {...saved, overlay: value};
    else {
      saved = {...saved, custom: {...saved.custom, [name]: value}};
      if (name === 'dynamic' || name === 'scale') auto.scale = 0;
    }
    store();
    apply();
  }
  for (const field of fields) field.addEventListener('change', () => {
    const {setting} = field.dataset;
    set(setting, field.type === 'checkbox' ? field.checked : Number.isNaN(Number(field.value)) ? field.value : Number(field.value));
    field.blur();                                  // W A S D belong to the walk
  });
  panel?.querySelector('button')?.addEventListener('click', event => {
    saved = DEFAULT;
    auto.rung = auto.scale = 0;
    govern.rest();
    store();
    apply();
    event.currentTarget.blur();
  });
  window.addEventListener('keydown', event => {
    if (event.code !== 'F3' || event.repeat || event.ctrlKey || event.metaKey || event.altKey) return;
    event.preventDefault();                        // the browser opens its search box
    set('overlay', !saved.overlay);
  });

  // The governor. It acts on two-second windows, needs three slow ones in a
  // row, waits after each change, and climbs back only with clear headroom.
  // Every step back up that fails doubles the wait before the next attempt.
  const govern = (() => {
    let frames = 0, long = 0, begun = 0, gpu = 0, samples = 0, cpu = 0, slow = 0, calm = 0, hold = 0, patience = 12000, climbed = -Infinity, before;
    let unwatch;
    const listen = times => { gpu += times.total; samples++; };
    const clear = now => { frames = long = gpu = samples = cpu = 0; begun = now; };
    function step(now, down) {
      const {dynamic} = applied, can = {rung: saved.preset === 'auto', scale: dynamic};
      if (down) {
        if (can.rung && auto.rung < LADDER.length - 1) auto.rung++;
        else if (can.scale && auto.scale < SCALES.length - 1) auto.scale++;
        else return;
        if (now - climbed < 15000) patience = Math.min(240000, patience * 2);
      } else {
        if (can.scale && auto.scale > 0) auto.scale--;
        else if (can.rung && auto.rung > 0) auto.rung--;
        else return;
        climbed = now;
      }
      hold = now + 4000;
      slow = calm = 0;
      apply();
    }
    return {
      rest() { slow = calm = 0; hold = performance.now() + 4000; },
      // GPU times are measured only while there is something to govern.
      update(now) {
        const active = saved.preset === 'auto' || applied.dynamic;
        if (active && !unwatch) unwatch = profiler.watch(listen);
        if (!active) { unwatch?.(); unwatch = before = undefined; return; }
        const interval = before === undefined ? 0 : now - before;
        before = now;
        if (interval > 250) { clear(now); return; }                    // a hidden tab or a preset change
        frames++; cpu += profiler.stats.now;
        if (interval > 20) long++;
        if (now - begun < 2000 || frames < 20) return;
        const mean = (now - begun) / frames, work = samples ? gpu / samples : 0, script = cpu / frames;
        // Only a lack of GPU time justifies fewer pixels or triangles.
        const bound = work ? work > 13.5 : script < 9;
        const late = mean > 17.6 || long > frames * .12;
        clear(now);
        if (now < hold) return;
        slow = late && bound ? slow + 1 : 0;
        // Without a GPU timer the headroom is unknown, so only time decides.
        calm = !late && (work ? work < 9.5 : true) ? calm + 2000 : 0;
        if (slow >= 3) step(now, true);
        else if (calm >= (work ? patience : patience * 3)) step(now, false);
      }
    };
  })();

  apply(true);
  return {
    presets: Object.keys(PRESETS), set, auto,
    get settings() { return {preset: saved.preset, ...current(), scale: atmosphere.scale}; },
    // For a benchmark: a fixed state that is not saved.
    pin(preset) {
      saved = {preset, overlay: false, custom: preset === 'auto' ? {} : {dynamic: false}};
      auto.rung = auto.scale = 0;
      apply(true);
    },
    update: now => govern.update(now)
  };
}
