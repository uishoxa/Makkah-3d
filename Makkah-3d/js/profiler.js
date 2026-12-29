// Frame statistics, and the F3 overlay that shows them. While the overlay is
// closed and nobody asks for GPU times, the cost is two clock reads per frame.

const HISTORY = 600, PASSES = ['mirror', 'scene', 'post'];

// GPU time of the parts of a frame, read some frames later without waiting.
function gpuTimers(gl) {
  const ext = gl.getExtension('EXT_disjoint_timer_query_webgl2');
  const free = [], waiting = [], times = {mirror: 0, scene: 0, post: 0, total: 0, at: -1};
  let open = null, frame = 0;
  const sums = new Map();
  function stop() {
    if (!open) return;
    gl.endQuery(ext.TIME_ELAPSED_EXT);
    waiting.push(open);
    open = null;
  }
  return {
    supported: Boolean(ext), times,
    frame() { frame++; sums.set(frame, {mirror: 0, scene: 0, post: 0, left: 0, closed: false}); },
    mark(name) {
      if (open?.name === name) return;
      stop();
      if (!name) { const sum = sums.get(frame); if (sum) sum.closed = true; return; }
      const query = free.pop() ?? {handle: gl.createQuery(), name, frame};
      query.name = name; query.frame = frame;
      sums.get(frame).left++;
      gl.beginQuery(ext.TIME_ELAPSED_EXT, query.handle);
      open = query;
    },
    // Calls back with each finished frame.
    poll(done) {
      const broken = waiting.length && gl.getParameter(ext.GPU_DISJOINT_EXT);
      while (waiting.length && (broken || gl.getQueryParameter(waiting[0].handle, gl.QUERY_RESULT_AVAILABLE))) {
        const query = waiting.shift(), sum = sums.get(query.frame);
        if (sum) {
          if (broken) sum.broken = true;
          else sum[query.name] += gl.getQueryParameter(query.handle, gl.QUERY_RESULT) / 1e6;
          if (!--sum.left && sum.closed) {
            sums.delete(query.frame);
            if (!sum.broken) {
              for (const name of PASSES) times[name] = sum[name];
              times.total = sum.mirror + sum.scene + sum.post;
              times.at = query.frame;
              done?.(times, query.frame);
            }
          }
        }
        free.push(query);
      }
    },
    get index() { return frame; }
  };
}

export function createProfiler(renderer, atmosphere, {scene, mirrors}) {
  const gl = renderer.getContext(), timers = gpuTimers(gl), {info} = renderer;
  const debug = gl.getExtension('WEBGL_debug_renderer_info');
  const device = gl.getParameter(debug ? debug.UNMASKED_RENDERER_WEBGL : gl.RENDERER);
  info.autoReset = false;                          // a frame has several passes
  const intervals = new Float32Array(HISTORY), sorted = new Float32Array(HISTORY);
  let count = 0, last, started = 0, cpu = 0, gpu = 0, watchers = 0, watched = false, visible = false, painted = 0;
  const stats = {
    device, cpu: 0, gpu: 0, frame: 0, calls: 0, triangles: 0, captures: 0,
    get timed() { return timers.supported && timers.times.at >= 0; },
    times: timers.times
  };

  function summary() {
    const n = Math.min(count, HISTORY);
    let sum = 0;
    for (let i = 0; i < n; i++) sum += sorted[i] = intervals[i];
    for (let i = n; i < HISTORY; i++) sorted[i] = Infinity;
    sorted.sort();
    const slow = Math.max(1, Math.round(n / 100));
    let tail = 0;
    for (let i = n - slow; i < n; i++) tail += sorted[i];
    return {average: n ? sum / n : 0, low: n ? tail / slow : 0, p95: sorted[Math.max(0, Math.ceil(n * .95) - 1)]};
  }

  const panel = document.createElement('section');
  panel.id = 'stats';
  panel.hidden = true;
  panel.setAttribute('aria-label', 'Performance');
  const plot = document.createElement('canvas'), pen = plot.getContext('2d'), table = document.createElement('dl');
  plot.width = 300; plot.height = 60;
  const cells = {};
  for (const name of ['FPS', '1% low', 'Frame', 'CPU', 'GPU', 'Mirrors', 'Scene', 'Post', 'Draw calls', 'Triangles', 'Batches',
    'Buffers', 'Textures', 'Programs', 'Resolution', 'Quality', 'Device']) {
    const row = document.createElement('div'), key = document.createElement('dt'), value = document.createElement('dd');
    key.textContent = name; row.append(key, value); table.append(row); cells[name] = value;
  }
  panel.append(plot, table);
  document.querySelector('#viewer').append(panel);

  const ms = value => value.toFixed(1) + ' ms';
  function paint(now) {
    painted = now;
    const s = summary(), t = timers.times, timed = stats.timed;
    pen.clearRect(0, 0, 300, 60);
    pen.fillStyle = '#ffffff30';
    for (const line of [16.67, 33.33]) pen.fillRect(0, 60 - line * 1.5, 300, 1);
    for (let i = 0; i < Math.min(count, 300); i++) {
      const value = intervals[(count - 1 - i) % HISTORY];
      pen.fillStyle = value > 33.4 ? '#ff7a66' : value > 20 ? '#f3d398' : '#8fd6a8';
      pen.fillRect(299 - i, 60 - Math.min(60, value * 1.5), 1, 60);
    }
    let batches = 0, instances = 0;
    scene.traverseVisible(o => {
      if ((o.isMesh || o.isPoints) && o.layers.test(atmosphere.composer.passes[0].camera.layers)) { batches++; instances += o.isInstancedMesh ? o.count : 1; }
    });
    const text = {
      'FPS': (stats.frame ? 1000 / stats.frame : 0).toFixed(0) + ' · average ' + (s.average ? 1000 / s.average : 0).toFixed(1),
      '1% low': (s.low ? 1000 / s.low : 0).toFixed(1) + ' FPS · p95 ' + ms(s.p95 || 0), 'Frame': ms(stats.frame), 'CPU': ms(stats.cpu),
      'GPU': timed ? ms(t.total) : 'no timer', 'Mirrors': timed ? ms(t.mirror) + ' · ' + stats.captures + ' /s' : stats.captures + ' /s',
      'Scene': timed ? ms(t.scene) : '–', 'Post': timed ? ms(t.post) : '–',
      'Draw calls': stats.calls.toLocaleString('en'), 'Triangles': (stats.triangles / 1e6).toFixed(2) + ' M',
      'Batches': batches.toLocaleString('en') + ' · ' + instances.toLocaleString('en') + ' instances',
      'Buffers': info.memory.geometries, 'Textures': info.memory.textures, 'Programs': info.programs.length,
      'Resolution': atmosphere.size.x + ' × ' + atmosphere.size.y + ' · ' + Math.round(atmosphere.scale * 100) + '%',
      'Quality': panel.dataset.quality ?? '', 'Device': device
    };
    for (const name in text) if (cells[name].textContent !== String(text[name])) cells[name].textContent = text[name];
  }

  let captured = 0, second = 0;
  const listeners = new Set();
  function mark(name) { timers.mark(name); }
  return {
    stats, summary, panel,
    get visible() { return visible; },
    set visible(value) { visible = value; panel.hidden = !value; painted = 0; },
    // Ask for GPU times. `every` is the spacing of the measured frames.
    watch(callback) { listeners.add(callback); watchers++; return () => { listeners.delete(callback); watchers--; }; },
    begin(now) {
      if (last !== undefined) intervals[count++ % HISTORY] = stats.frame = now - last;
      last = now;
      info.reset();
      if (timers.supported) {
        timers.poll((times, index) => { stats.gpu = times.total; for (const f of listeners) f(times, index); });
        watched = visible || watchers > 0;
        atmosphere.mark = watched ? mark : null;
        if (watched) timers.frame();
      }
      started = performance.now();
    },
    end() {
      cpu = performance.now() - started;
      stats.cpu += (cpu - stats.cpu) * .1;
      stats.now = cpu;
      stats.calls = info.render.calls;
      stats.triangles = info.render.triangles;
      if (last - second > 1000) {
        const total = mirrors.reduce((n, m) => n + m.clock.captures, 0);
        stats.captures = Math.round((total - captured) / (last - second) * 1000);
        captured = total; second = last;
      }
      if (visible && last - painted > 250) paint(last);
    },
    // Time spent in a hidden tab is not a slow frame.
    pause() { last = undefined; }
  };
}
