// A fixed camera route for `benchmark.html`. The page loads one version of
// the viewer at a time in a frame, moves its camera by the clock, and times
// every frame from outside, in the same way for every version. The old
// version is measured with its own unchanged code, from the `.baseline` folder
// that `benchmark.bat` takes out of the Git history.

// [name, seconds, [eye x, y, z, target x, y, z], …]. Metres in world space.
const ROUTE = [
  ['Kaaba, standing', 3, [6.6, 1.75, -25.4, 1.5, 5.9, 0]],
  ['Around the Kaaba', 6, [6.6, 1.75, -25.4, 0, 5, 0], [26, 1.75, -6, 0, 5, 0], [15, 1.75, 21, 0, 5, 0], [-12, 1.75, 23, 0, 5, 0], [-26, 1.75, 0, 0, 5, 0], [-21, 1.75, -21, 0, 5, 0]],
  ['Across the Mataf', 4, [-21, 1.75, -21, 30, 6, 40], [20, 1.75, 34, 45, 6, 70]],
  ['Towards the Riwaq', 3, [0, 1.75, -30, -30, 5, -70], [-24, 1.75, -44, -45, 5, -78]],
  ['Riwaq gallery', 4, [-24, 13.75, -61, -60, 13, -44], [-35, 13.75, -57, -72, 13, -30], [-50, 13.75, -46, -84, 13, -10]],
  ['King Fahd expansion', 4, [4, 4.63, 120, 24, 7, 180], [22, 4.63, 176, 50, 7, 205]],
  ['King Abdullah expansion', 5, [-165, 4.63, -80, -242, 12, -118], [-236, 4.63, -115, -315, 9, -154]],
  ['Mas’a gallery', 5, [140, 4.68, -119, 40, 7, -166], [30, 4.68, -171, -60, 7, -213]],
  ['Safa', 3, [160, 4.68, -107, 184, 8.6, -95], [170, 4.68, -103, 187, 12, -92]],
  ['Marwah', 3, [-136, 4.68, -250, -160, 8.6, -261], [-146, 4.68, -254, -165, 10, -262]],
  ['Exterior gates', 4, [150, 4.63, 60, 135, 12, 66], [188.8, 4.63, 92, 135, 21, 66]],
  ['Outer piazza', 4, [188.8, 4.63, 92, 100, 12, 150], [150, 4.63, 150, 60, 14, 60]],
  ['Towards the skyline', 3, [120, 4.63, 60, 260, 60, 130], [166, 4.63, 81, 300, 160, 150]],
  ['Aerial overview', 4, [-180, 120, 200, 0, 0, 0], [60, 160, 260, 0, 0, 0], [220, 110, 100, 0, 10, 0]],
  ['Rapid turn', 4, 'turn', [0, 1.75, -27]],
  ['Teleports', 6, 'jump', [6.6, 1.75, -25.4, 1.5, 5.9, 0], [-181.6, 4.63, -88.6, -217.6, 11.7, -106], [150, 4.68, -114, 100, 7, -138], [188.8, 4.63, 92, 135, 21, 66],
    [-35.2, 13.75, -57, 0, 8.9, 0], [167, 4.68, -103.7, 184, 8.6, -95], [22, 4.63, 176, 0, 7, 120], [-180, 120, 200, 0, 0, 0]]
];
const LAP = ROUTE.reduce((n, s) => n + s[1], 0);
const MODES = ['', 'Day', 'Sunset', 'Night'];
const LENGTHS = {quick: [1], full: [1, 2, 3, 1], long: new Array(Math.ceil(600 / LAP)).fill(1)};
const $ = selector => document.querySelector(selector);
const query = new URLSearchParams(location.search), pace = Number(query.get('pace')) || 1;
const results = [];

function pose(camera, segment, t) {
  const [, seconds, ...rest] = segment, kind = typeof rest[0] === 'string' ? rest.shift() : 'walk';
  if (kind === 'turn') {
    const angle = t / seconds * Math.PI * 4;       // two full turns in four seconds
    const [x, y, z] = rest[0];
    camera.position.set(x, y, z);
    camera.lookAt(x + Math.sin(angle), y + .06, z + Math.cos(angle));
    return;
  }
  if (kind === 'jump') {
    const at = rest[Math.min(rest.length - 1, Math.floor(t / seconds * rest.length))];
    camera.position.set(at[0], at[1], at[2]);
    camera.lookAt(at[3], at[4], at[5]);
    return;
  }
  const along = Math.min(1, t / seconds) * (rest.length - 1), i = Math.min(rest.length - 2, Math.floor(along)), k = along - i;
  const a = rest[Math.max(0, i)], b = rest[Math.max(0, i) + 1] ?? a;
  const mix = n => a[n] + (b[n] - a[n]) * k;
  camera.position.set(mix(0), mix(1), mix(2));
  camera.lookAt(mix(3), mix(4), mix(5));
}

export function measure(times) {
  const sorted = Float64Array.from(times).sort(), n = sorted.length;
  if (!n) return {frames: 0};
  const at = share => sorted[Math.min(n - 1, Math.ceil(n * share) - 1)], sum = sorted.reduce((a, b) => a + b, 0);
  const slow = Math.max(1, Math.round(n / 100));
  let tail = 0;
  for (let i = n - slow; i < n; i++) tail += sorted[i];
  return {frames: n, fps: 1000 * n / sum, low: 1000 * slow / tail, p50: at(.5), p95: at(.95), p99: at(.99), max: sorted[n - 1],
    late: sorted.reduce((k, v) => k + (v > 33.34), 0)};
}
const mean = list => { const seen = list.filter(Number.isFinite); return seen.length ? seen.reduce((a, b) => a + b, 0) / seen.length : null; };

function timer(gl) {
  const ext = gl.getExtension('EXT_disjoint_timer_query_webgl2'), waiting = [], free = [];
  return {
    supported: Boolean(ext),
    begin(row) { if (!ext) return; const handle = free.pop() ?? gl.createQuery(); gl.beginQuery(ext.TIME_ELAPSED_EXT, handle); waiting.push([handle, row]); },
    end() { if (ext) gl.endQuery(ext.TIME_ELAPSED_EXT); },
    poll() {
      const broken = ext && waiting.length > 1 && gl.getParameter(ext.GPU_DISJOINT_EXT);
      while (waiting.length > 1 && gl.getQueryParameter(waiting[0][0], gl.QUERY_RESULT_AVAILABLE)) {
        const [handle, row] = waiting.shift();
        if (!broken) row.gpu = gl.getQueryParameter(handle, gl.QUERY_RESULT) / 1e6;
        free.push(handle);
      }
    }
  };
}

async function run(version, modes) {
  const frame = document.createElement('iframe'), live = $('#live');
  frame.allow = 'fullscreen';
  const base = new URL(version === 'before' ? './.baseline/Makkah-3d/' : './', location.href);
  const opened = performance.now();
  frame.src = new URL(version === 'before' ? 'index.html' : 'index.html?quality=' + version, base);
  live.hidden = false;
  live.textContent = version + ': loading';
  document.body.append(frame);
  await new Promise((resolve, reject) => { frame.onload = resolve; frame.onerror = reject; });
  const page = frame.contentWindow, errors = [];
  page.addEventListener('error', event => errors.push(String(event.message)));
  const problem = page.console.error;
  page.console.error = (...all) => { errors.push(all.map(String).join(' ')); problem.apply(page.console, all); };
  const app = await new page.Function('url', 'return import(url)')(new URL('js/main.js', base).href);
  const {renderer, camera, atmosphere, updatables} = app, {info} = renderer;
  if (version !== 'before') app.quality.pin(version);
  await new Promise(resolve => page.requestAnimationFrame(() => page.requestAnimationFrame(resolve)));
  const loading = performance.now() - opened;
  page.document.querySelector('#viewer').setAttribute('data-clean', '');
  const gl = renderer.getContext(), gpu = timer(gl), rows = [], debug = gl.getExtension('WEBGL_debug_renderer_info');
  const scales = new Set();
  info.autoReset = false;
  let start, previous, row, begun, lap = -1, finish;
  const done = new Promise(resolve => { finish = resolve; });
  // `update` runs before every frame, and `render` draws the whole of it.
  const driver = {update() {
    const now = page.performance.now();
    start ??= now;
    const total = (now - start) / 1000 * pace, turn = Math.floor(total / LAP);
    if (turn >= modes.length) { finish(); return; }
    let t = total - turn * LAP, i = 0;
    while (t >= ROUTE[i][1]) t -= ROUTE[i++][1];
    if (turn !== lap) { lap = turn; atmosphere.setMode(modes[turn]); }
    pose(camera, ROUTE[i], t);
    row = {lap: turn, mode: modes[turn], segment: i, name: ROUTE[i][0]};
    live.textContent = version + ' · ' + MODES[modes[turn]] + ' · ' + ROUTE[i][0];
  }};
  updatables.push(driver);
  const draw = atmosphere.render;
  atmosphere.render = function (...all) {
    if (!row) return draw.apply(this, all);
    gpu.poll();
    info.reset();
    const now = page.performance.now();
    gpu.begin(row);
    draw.apply(this, all);
    gpu.end();
    row.cpu = page.performance.now() - now;
    row.calls = info.render.calls;
    row.triangles = info.render.triangles;
    scales.add(atmosphere.scale ?? 1);
    // The time from this frame to the next belongs to this one.
    if (begun) { begun.interval = now - previous; rows.push(begun); }
    previous = now;
    begun = row;
  };
  await done;
  gpu.poll();
  const {width, height} = renderer.domElement;
  const memory = {geometries: info.memory.geometries, textures: info.memory.textures, programs: info.programs.length};
  const heap = page.performance.memory?.usedJSHeapSize;
  const result = {
    version, date: new Date().toISOString(), device: gl.getParameter(debug ? debug.UNMASKED_RENDERER_WEBGL : gl.RENDERER),
    browser: navigator.userAgent, width, height, pixelRatio: window.devicePixelRatio, scales: [...scales], loading, memory, heap,
    modes: modes.map(m => MODES[m]), errors, gpuTimer: gpu.supported, frames: rows
  };
  atmosphere.render = draw;
  renderer.setAnimationLoop(null);
  gl.getExtension('WEBGL_lose_context')?.loseContext();
  frame.remove();
  live.hidden = true;
  return result;
}

const pick = (result, test) => result.frames.filter(test);
function line(rows) {
  const stats = measure(rows.map(r => r.interval));
  return {...stats, cpu: mean(rows.map(r => r.cpu)), gpu: mean(rows.map(r => r.gpu)), calls: mean(rows.map(r => r.calls)), triangles: mean(rows.map(r => r.triangles))};
}
const COLUMNS = [['FPS', 'fps', 1], ['1% low', 'low', 1], ['p50 ms', 'p50', 1], ['p95 ms', 'p95', 1], ['p99 ms', 'p99', 1], ['Worst ms', 'max', 0], ['> 33.3 ms', 'late', 0],
  ['CPU ms', 'cpu', 1], ['GPU ms', 'gpu', 1], ['Draws', 'calls', 0], ['Triangles M', 'triangles', 2]];
const show = (value, [, key, digits]) => value == null ? '–' : (key === 'triangles' ? value / 1e6 : value).toFixed(digits);

function table(title, lines) {
  const box = document.createElement('div'), head = document.createElement('h2'), scroll = document.createElement('div'), grid = document.createElement('table');
  head.textContent = title;
  scroll.className = 'scroll';
  const row = (cells, tag) => { const tr = grid.insertRow(); for (const text of cells) { const cell = document.createElement(tag); cell.textContent = text; tr.append(cell); } };
  row(['', ...COLUMNS.map(c => c[0])], 'th');
  for (const [name, stats] of lines) row([name, ...COLUMNS.map(c => show(stats[c[1]], c))], 'td');
  scroll.append(grid);
  box.append(head, scroll);
  return box;
}

export function report() {
  const root = $('#results');
  root.replaceChildren();
  if (!results.length) return;
  const about = document.createElement('p'), r = results[0];
  about.textContent = r.device + ' · ' + r.width + ' × ' + r.height + (/swiftshader|llvmpipe|software|basic render/i.test(r.device) ? ' · SOFTWARE RENDERING, not a real GPU' : '') +
    (r.gpuTimer ? '' : ' · the browser offers no GPU timer');
  root.append(about, table('Whole route', results.map(r => [r.version, line(r.frames)])));
  const extra = document.createElement('p');
  extra.textContent = results.map(r => r.version + ': loaded in ' + (r.loading / 1000).toFixed(1) + ' s, ' + r.memory.geometries + ' geometries, ' + r.memory.textures +
    ' textures, ' + r.memory.programs + ' programs, render scale ' + r.scales.map(s => Math.round(s * 100) + '%').join('/') + ', ' + r.errors.length + ' errors').join(' · ');
  root.append(extra);
  for (const r of results) {
    const laps = r.modes.map((mode, i) => [mode + (r.modes.indexOf(mode) < i ? ', repeat' : ''), line(pick(r, f => f.lap === i))]);
    if (laps.length > 1) root.append(table(r.version + ' · by light', laps));
  }
  for (const r of results) root.append(table(r.version + ' · by place', ROUTE.map((s, i) => [s[0], line(pick(r, f => f.segment === i))])));
}

function save(name, text, type) {
  const link = document.createElement('a');
  link.href = URL.createObjectURL(new Blob([text], {type}));
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 10000);
}
const stamp = () => results[0].date.slice(0, 16).replace(/[:T]/g, '-');
$('#json').onclick = () => save('makkah-3d-' + stamp() + '.json', JSON.stringify(results), 'application/json');
$('#csv').onclick = () => save('makkah-3d-' + stamp() + '.csv', ['version,light,place,frame_ms,cpu_ms,gpu_ms,draws,triangles',
  ...results.flatMap(r => r.frames.map(f => [r.version, MODES[f.mode], f.name, f.interval?.toFixed(3), f.cpu?.toFixed(3), f.gpu?.toFixed(3) ?? '', f.calls, f.triangles].join()))].join('\n'), 'text/csv');

async function all(versions, length) {
  $('#run').disabled = true;
  results.length = 0;
  try {
    for (const version of versions) { results.push(await run(version, LENGTHS[length])); report(); }
    $('#status').textContent = 'Done. Save the JSON file to keep every frame.';
  } catch (error) {
    console.error(error);
    $('#status').textContent = 'Stopped: ' + error.message;
  }
  for (const id of ['#run', '#json', '#csv']) $(id).disabled = id !== '#run' && !results.length;
  if (document.fullscreenElement) document.exitFullscreen();
  return results;
}
const old = await fetch('./.baseline/Makkah-3d/index.html', {method: 'HEAD'}).then(r => r.ok, () => false);
if (!old) { const box = $('#old'); box.querySelector('input').checked = false; box.querySelector('input').disabled = true; box.append(' (start with benchmark.bat to include it)'); }
$('#run').onclick = async () => {
  await document.documentElement.requestFullscreen?.().catch(() => {});
  await new Promise(resolve => setTimeout(resolve, 600));
  all([...document.querySelectorAll('fieldset input[type=checkbox]:checked')].map(i => i.value), $('[name=length]:checked').value);
};
window.benchmark = {run: all, results, line, ROUTE};
