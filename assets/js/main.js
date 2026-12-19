// Navigation
{
  document.documentElement.classList.add('js');
  const menu = document.querySelector('.menu'), nav = document.querySelector('.bar nav');
  const set = open => { nav.classList.toggle('open', open); menu.setAttribute('aria-expanded', open); };
  menu.addEventListener('click', () => set(!nav.classList.contains('open')));
  nav.addEventListener('click', e => e.target.closest('a') && set(false));
  const links = [...nav.querySelectorAll('a[href^="#"]')];
  const spy = new IntersectionObserver(entries => {
    for (const e of entries) if (e.isIntersecting)
      for (const a of links) a.hash === '#' + e.target.id ? a.setAttribute('aria-current', 'true') : a.removeAttribute('aria-current');
  }, { rootMargin: '-40% 0px -55% 0px' });
  links.forEach(a => spy.observe(document.querySelector(a.hash)));
}

// Simulated LiDAR scan. Every point is a ray cast from a sensor on the road
// against simple shapes, so rings and shadows behind objects come out naturally.
{
  const canvas = document.getElementById('scan'), ctx = canvas.getContext('2d');
  const ROAD = 0, PATH = 1, BUILDING = 2, CAR = 3, TREE = 4, PERSON = 5;
  const COLORS = ['#6fa0a4', '#4f7f84', '#e6d9bb', '#ff7a59', '#86cf8e', '#ffd34d'];
  const RAW = ['#3f7f88', '#8fc3c6', '#e9fbf8'];
  let seed = 7;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;

  const boxes = [], balls = [];
  const box = (c, x, y, z, l, w, h) => boxes.push([c, x - l / 2, y - w / 2, z, x + l / 2, y + w / 2, z + h]);
  const car = (x, y, d = 1) => { box(CAR, x, y, .3, 4.4, 1.8, .65); box(CAR, x - .25 * d, y, .95, 2.3, 1.6, .6); };
  const person = (x, y) => { box(PERSON, x, y, 0, .45, .5, 1.45); balls.push([PERSON, x, y, 1.65, .19]); };
  const tree = (x, y, r = 1.7) => { box(TREE, x, y, 0, .3, .3, 2.6); balls.push([TREE, x, y, 2.4 + r, r]); };
  car(9, 1.9, -1); car(19, -1.8); car(-10, -1.8); car(-19, 1.9, -1);
  car(6, -4.9); car(12.2, -4.9); car(-5, -4.9); car(3, 5.1, -1); car(15.5, 5.1, -1); car(-9, 5.1, -1);
  person(8.6, -8); person(9.5, -8.4); person(1.6, 8); person(13, .1); person(-6, 8.2);
  [-20, -12, -3, 7.5, 16, 25].forEach(x => tree(x, 7.6, 1.5 + rnd() * .5));
  [-16, -8, 2.5, 14, 22].forEach(x => tree(x, -7.6, 1.5 + rnd() * .5));
  [[-21, 14, 9], [-6, 13, 7], [9, 13, 10], [24, 14, 8]].forEach(([x, l, h]) => box(BUILDING, x, 15, 0, l, 8, h));
  [[-18, 15, 8], [-1, 14, 10], [15, 13, 7], [28, 10, 9]].forEach(([x, l, h]) => box(BUILDING, x, -15, 0, l, 8, h));

  const H = 1.9, pts = [];
  const beams = 60, turns = innerWidth < 860 ? 420 : 640;
  for (let b = 0; b < beams; b++) {
    const el = (-26 + 50 * b / (beams - 1)) * Math.PI / 180;
    for (let t = 0; t < turns; t++) {
      const az = t / turns * 2 * Math.PI;
      const d = [Math.cos(el) * Math.cos(az), Math.cos(el) * Math.sin(az), Math.sin(el)], o = [0, 0, H];
      let best = 38, cls = -1;
      if (d[2] < 0 && -H / d[2] < best) { best = -H / d[2]; cls = Math.abs(best * d[1]) < 6 ? ROAD : PATH; }
      for (const q of boxes) {
        let lo = 0, hi = best;
        for (let i = 0; i < 3 && lo < hi; i++) {
          const a = (q[1 + i] - o[i]) / d[i], c = (q[4 + i] - o[i]) / d[i];
          lo = Math.max(lo, Math.min(a, c)); hi = Math.min(hi, Math.max(a, c));
        }
        if (lo < hi && lo > 0) { best = lo; cls = q[0]; }
      }
      for (const [c, x, y, z, r] of balls) {
        const oz = H - z, B = -x * d[0] - y * d[1] + oz * d[2], D = B * B - (x * x + y * y + oz * oz - r * r);
        if (D <= 0) continue;
        if (c === TREE && rnd() < .35) continue;               // some rays pass through leaves
        const k = -B - Math.sqrt(D) + (c === TREE ? rnd() * r * .8 : 0);
        if (k > 0 && k < best) { best = k; cls = c; }
      }
      if (cls < 0) continue;
      best += (rnd() - .5) * .05;
      const z = H + best * d[2];
      pts.push([best * d[0], best * d[1], z, cls, z < .4 ? 0 : z < 3 ? 1 : 2, az]);
    }
  }

  // The same points can form four scenes. Each scene holds a position, a colour
  // and a phase per point. The phase drives the bright wave that runs through it.
  const PULSE = 9, PALETTE = [...COLORS, ...RAW, '#ffffff'];
  const N = pts.length;
  const scene = (labels, speed, width, fill) => {
    const s = { labels, speed, width, pos: new Float32Array(N * 3), col: new Uint8Array(N), ph: new Float32Array(N) };
    for (let i = 0; i < N; i++) {
      const [x, y, z, c, ph] = fill(i);
      s.pos.set([x, y, z], i * 3); s.col[i] = c; s.ph[i] = ph;
    }
    return s;
  };
  const onBall = (x, y, z, r) => {
    const u = rnd() * 2 - 1, a = rnd() * 2 * Math.PI, k = Math.sqrt(1 - u * u);
    return [x + r * k * Math.cos(a), y + r * k * Math.sin(a), z + r * u];
  };

  const street = scene([['Car', 9, 1.9, 1.9, CAR], ['Tree', 7.5, 7.6, 6, TREE], ['Building', 9, 11, 10.3, BUILDING], ['Pedestrian', 8.8, -8, 2.2, PERSON], ['Road', -5, 0, 0, ROAD]],
    .12, .018, i => { const p = pts[i]; return [p[0], p[1], p[2], p[3], p[5] / (2 * Math.PI)]; });

  const LAYERS = 6, TOKENS = 9, node = (l, t) => [(l - 2.5) * 5, (t - 4) * 2.5, l * 1.7 - 2.5];
  const path = [4, 2, 5, 3, 6, 4], links = [];
  for (let l = 0; l < LAYERS - 1; l++) {
    for (let t = 0; t < TOKENS; t++) for (let k = 0; k < 3; k++) links.push([l, t, Math.floor(rnd() * TOKENS), 0]);
    for (let k = 0; k < 8; k++) links.push([l, path[l], path[l + 1], 1]);
  }
  const language = scene([['Words in', -12.5, 0, -1.6, BUILDING], ['Attention', 0, 3, 3, CAR], ['Next word', 12.5, 0, 7, PERSON]], .22, .09, i => {
    if (i % 5 < 2) {
      const l = Math.floor(rnd() * LAYERS), t = Math.floor(rnd() * TOKENS), hot = path[l] === t;
      return [...onBall(...node(l, t), hot ? .8 : .5), hot ? (l === LAYERS - 1 ? PERSON : CAR) : BUILDING, l / LAYERS];
    }
    const [l, a, b, hot] = links[Math.floor(rnd() * links.length)], A = node(l, a), B = node(l + 1, b), t = rnd();
    const j = hot ? .12 : .03;
    return [0, 1, 2].map(k => A[k] + (B[k] - A[k]) * t + (rnd() - .5) * j).concat(hot ? CAR : ROAD, (l + t) / LAYERS);
  });

  const electrodes = Array.from({ length: 64 }, (_, i) => {
    const u = 1 - (i + .5) / 64 * .95, a = i * 2.39996, k = Math.sqrt(1 - u * u);
    return [k * Math.cos(a) * 11.6, k * Math.sin(a) * 8.6, u * 8.2 + 2.5];
  });
  const brain = scene([['Electrode', 0, 0, 11, PERSON], ['Visual cortex', -10.5, -1, 4, CAR], ['Cerebellum', -6.5, -4, -3.4, TREE]], .3, .07, i => {
    if (i % 8 === 0) return [...onBall(...electrodes[(i / 8) % 64], .38), PERSON, 2];
    if (i % 8 === 1) {                                        // cerebellum, in fine stripes, and brainstem
      if (i % 24 === 1) { const a = rnd() * 2 * Math.PI, t = rnd(); return [-2.6 - t * 1.4 + 1.3 * Math.cos(a), 1.3 * Math.sin(a), -2 - t * 6, BUILDING, 2]; }
      const [x, y, z] = onBall(0, 0, 0, 1);
      return [-6.6 + x * 3.6, y * 4.6, -3.6 + Math.round(z * 6) / 6 * 2.4, TREE, 2];
    }
    for (;;) {
      const [x, y, z] = onBall(0, 0, 0, 1);
      if (z < -.5 || Math.abs(y) < .03) continue;
      const fold = Math.sin(9 * x + 3 * Math.sin(5 * z + 2 * y)) + Math.sin(8 * z + 3 * Math.sin(6 * y + 2 * x));
      if (Math.abs(fold) < .28) continue;                     // gaps between folds
      const r = 1 + .035 * Math.min(Math.abs(fold), 1.2);
      return [x * 10.6 * r, y * 7.4 * r + Math.sign(y) * .35, z * 7 * r + 2.5, x < -.72 ? CAR : fold > 0 ? BUILDING : ROAD, (x + 1) / 2];
    }
  });

  const jobs = [];
  for (let m = 0; m < 6; m++) for (let x = -14; x < 12;) {
    const len = 2.5 + rnd() * 5, end = Math.min(x + len, 14);
    jobs.push([x, (m - 2.5) * 3.6, end, [CAR, BUILDING, TREE, PERSON][Math.floor(rnd() * 4)], .8 + rnd() * 2.2]);
    x = end + .5;
  }
  const planning = scene([['Batch', jobs[1][0] + 1, jobs[1][1], jobs[1][4] + .2, jobs[1][3]], ['Production line', -14, 9, .4, ROAD]], .12, .03, i => {
    if (i % 5 === 0) { const x = -15 + rnd() * 30; return [x, Math.round(rnd() * 6 - 3) * 3.6, 0, ROAD, (x + 15) / 30]; }
    const [a, y, b, c, h] = jobs[Math.floor(rnd() * jobs.length)], f = rnd();
    let X = a + rnd() * (b - a), Yy = y + (rnd() - .5) * 2.4, Z = rnd() * h;
    if (f < .45) Z = h; else if (f < .85) Yy = y + (f < .65 ? -1.2 : 1.2); else X = f < .925 ? a : b;
    return [X, Yy, Z, c, (X + 15) / 30];
  });

  const scenes = [street, language, brain, planning];
  const views = [[-2.25, .5], [.3, .3], [.35, .16], [.3, .75]];  // opening angle of each scene
  const say = [
    ['A street the way a LiDAR sensor sees it.', 'See the work', '#work-lidar'],
    ['A language model passing words through attention.', 'Read the research', '#paper-mtex'],
    ['A brain response travelling forward from the visual cortex.', 'See the EEG project', '#work-eeg'],
    ['A factory schedule, one row per production line.', 'See the planner', '#work-gantt'],
  ];
  const pos = street.pos.slice(), delay = Float32Array.from({ length: N }, () => rnd() * .45);
  let now = street, from = null, fromCol = null, morph = 1, clock = 0, turn = null;

  let w = 0, h = 0, yaw = -2.25, tilt = .5, segmented = true, sweep = 1, visible = true, drag = null, last = 0, queued = false, paused = false;
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const still = () => paused || reduced.matches;
  const buckets = Array.from({ length: PALETTE.length * 3 }, () => []);

  function draw() {
    const wide = innerWidth > 860, cx = wide ? w * .7 : w / 2, cy = h * (wide ? .47 : .56);
    const f = wide ? Math.min(w * .75, h * 1.2) : w * 1.05, dist = 33;
    const cyaw = Math.cos(yaw), syaw = Math.sin(yaw), ct = Math.cos(tilt), st = Math.sin(tilt);
    const project = (x, y, z) => {
      const a = x * cyaw - y * syaw, b = x * syaw + y * cyaw, depth = dist + b * ct - (z - 1.5) * st;
      return [cx + a * f / depth, cy - (b * st + (z - 1.5) * ct) * f / depth, depth];
    };
    ctx.clearRect(0, 0, w, h);
    for (const b of buckets) b.length = 0;
    const wave = clock * now.speed % 1, isStreet = now === street, lit = !still();
    for (let i = 0; i < N; i++) {
      const k = i * 3;
      let c = now.col[i];
      if (morph < 1) {
        const t = Math.max(0, Math.min(1, (morph * 1.45 - delay[i]))), e = t * t * (3 - 2 * t);
        for (let q = 0; q < 3; q++) pos[k + q] = from[k + q] + (now.pos[k + q] - from[k + q]) * e;
        if (t < .5) c = fromCol[i];
      }
      const x = pos[k], y = pos[k + 1], z = pos[k + 2];
      const b = x * syaw + y * cyaw, depth = dist + b * ct - (z - 1.5) * st;
      if (depth < 4) continue;
      const X = cx + (x * cyaw - y * syaw) * f / depth, Y = cy - (b * st + (z - 1.5) * ct) * f / depth;
      if (X < 0 || X > w || Y < 0 || Y > h) continue;
      if (isStreet && morph === 1 && (now.ph[i] <= sweep ? !segmented : segmented)) c = 6 + pts[i][4];
      if (lit && morph === 1 && now.ph[i] <= 1 && (wave - now.ph[i] + 1) % 1 < now.width) c = PULSE;
      buckets[c * 3 + (depth < 28 ? 0 : depth < 42 ? 1 : 2)].push(X, Y);
    }
    buckets.forEach((g, n) => {
      if (!g.length) return;
      const k = n % 3, size = [2.1, 1.6, 1.2][k] * (wide ? 1 : .8);
      ctx.fillStyle = PALETTE[(n - k) / 3]; ctx.globalAlpha = [1, .85, .55][k];
      ctx.beginPath();
      for (let i = 0; i < g.length; i += 2) ctx.rect(g[i], g[i + 1], size, size);
      ctx.fill();
    });
    ctx.globalAlpha = 1;
    if (morph < 1 || (isStreet && (!segmented || sweep < 1))) return;
    ctx.font = '600 14px Barlow, sans-serif'; ctx.textBaseline = 'middle';
    const placed = [];
    for (const [text, x, y, z, c] of now.labels) {
      const [X, Y] = project(x, y, z), tw = ctx.measureText(text).width + 16;
      const r = [X - tw / 2, Y - 40, tw, 24];
      if (r[0] < (wide ? w * .5 : 4) || r[0] + tw > w - 4 || r[1] < 4 || Y > h - (wide ? 150 : 0)) continue;
      if (placed.some(q => r[0] < q[0] + q[2] + 4 && q[0] < r[0] + tw + 4 && r[1] < q[1] + 28 && q[1] < r[1] + 28)) continue;
      placed.push(r);
      ctx.fillStyle = COLORS[c];
      ctx.fillRect(X - .75, Y - 16, 1.5, 16);
      ctx.beginPath(); ctx.roundRect(...r, 4); ctx.fill();
      ctx.fillStyle = '#10262a'; ctx.fillText(text, r[0] + 8, r[1] + 12.5);
    }
  }
  function frame(time) {
    queued = false;
    const dt = Math.min(time - last, 60);
    if (dt >= 30) {                                            // about 30 frames a second is enough
      last = time;
      if (!still()) { clock += dt / 1000; if (!drag) yaw += dt * .00006; }
      if (sweep < 1) sweep = Math.min(1, sweep + dt / 1400);
      if (morph < 1) {
        morph = Math.min(1, morph + dt / 1500);
        const e = morph * morph * (3 - 2 * morph);
        if (!drag) { yaw = turn[0] + (turn[2] - turn[0]) * e; tilt = turn[1] + (turn[3] - turn[1]) * e; }
        canvas.dataset.morph = morph;
      }
      draw();
    }
    if (visible && (!still() || sweep < 1 || morph < 1)) ask();
  }
  const ask = () => { if (!queued) { queued = true; requestAnimationFrame(frame); } };

  const size = new ResizeObserver(() => {
    const dpr = Math.min(devicePixelRatio || 1, 2);
    w = canvas.clientWidth; h = canvas.clientHeight;
    canvas.width = w * dpr; canvas.height = h * dpr; ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    draw();
  });
  size.observe(canvas);
  const seen = new IntersectionObserver(([e]) => { visible = e.isIntersecting; if (visible) ask(); });
  seen.observe(canvas);

  canvas.addEventListener('pointerdown', e => { drag = [e.clientX, e.clientY, yaw, tilt]; canvas.setPointerCapture(e.pointerId); });
  canvas.addEventListener('pointermove', e => {
    if (!drag) return;
    yaw = drag[2] - (e.clientX - drag[0]) * .005;
    if (e.pointerType === 'mouse') tilt = Math.max(.15, Math.min(1.35, drag[3] + (e.clientY - drag[1]) * .004));
    if (still()) draw();
  });
  for (const t of ['pointerup', 'pointercancel']) canvas.addEventListener(t, () => { drag = null; });

  const $ = id => document.getElementById(id), raw = $('raw'), tabs = [...$('scenes').children];
  tabs.forEach((b, i) => b.addEventListener('click', () => {
    if (scenes[i] === now) return;
    from = pos.slice(); fromCol = now.col; now = scenes[i];
    segmented = true; sweep = 1; raw.setAttribute('aria-pressed', false); raw.textContent = 'Raw scan';
    raw.hidden = i !== 0;
    const full = 2 * Math.PI, spin = ((views[i][0] - yaw) % full + full * 1.5) % full - Math.PI;   // shortest way round
    turn = [yaw, tilt, yaw + spin, views[i][1]];
    if (reduced.matches) { pos.set(now.pos); morph = 1; yaw = turn[2]; tilt = turn[3]; } else morph = 0;
    canvas.dataset.morph = morph;
    tabs.forEach(x => x.setAttribute('aria-pressed', x === b));
    $('say').textContent = say[i][0]; $('sayl').textContent = say[i][1]; $('sayl').setAttribute('href', say[i][2]);
    reduced.matches ? draw() : ask();
  }));
  raw.addEventListener('click', () => {
    segmented = !segmented; sweep = still() ? 1 : 0;
    raw.textContent = segmented ? 'Raw scan' : 'Show classes';
    still() ? draw() : ask();
  });
  $('pause').addEventListener('click', e => {
    paused = !paused;
    document.documentElement.classList.toggle('paused', paused);
    e.target.textContent = paused ? 'Resume motion' : 'Pause motion';
    paused ? draw() : ask();
  });
}

// Project cards: filter, open in a dialog, and share by link (#work-...)
{
  const $ = id => document.getElementById(id), dlg = $('dlg');
  const items = [...document.querySelectorAll('.item')], filters = [...document.querySelectorAll('.filters button')];
  const shown = () => items.filter(i => !i.hidden);
  let current = null;

  const filter = f => {
    for (const i of items) i.hidden = !!f && !i.dataset.tags.split(' ').includes(f);
    filters.forEach(b => b.setAttribute('aria-pressed', b.dataset.f === f));
    $('count').textContent = `${shown().length} projects`;
  };
  filters.forEach(b => b.addEventListener('click', () => {
    filter(b.dataset.f);
    // A short fade on the cards only, so the rest of the page stays clickable
    if (!matchMedia('(prefers-reduced-motion: reduce)').matches)
      shown().forEach((i, n) => i.firstElementChild.animate([{ opacity: .2, transform: 'translateY(14px)' }, {}], { duration: 260, delay: n * 25, fill: 'backwards', easing: 'ease-out' }));
  }));
  filter('');

  const show = item => {
    current = item;
    $('dart').replaceChildren(item.querySelector('.art').cloneNode(true));
    $('dt').textContent = item.querySelector('h3').textContent;
    $('dm').textContent = item.querySelector('.meta').textContent;
    $('dc').replaceChildren(...[...item.querySelector('.more').children].map(n => n.cloneNode(true)));
    if (!dlg.open) dlg.showModal();
    dlg.scrollTop = 0; $('dt').focus({ preventScroll: true });
    history.replaceState(null, '', '#' + item.id);
  };
  const step = d => { const l = shown(), i = l.indexOf(current); show(l[(i + d + l.length) % l.length]); };
  $('prev').addEventListener('click', () => step(-1));
  $('next').addEventListener('click', () => step(1));
  $('close').addEventListener('click', () => dlg.close());
  dlg.addEventListener('click', e => { if (e.target === dlg) dlg.close(); });
  dlg.addEventListener('keydown', e => { if (e.key === 'ArrowLeft') step(-1); if (e.key === 'ArrowRight') step(1); });
  dlg.addEventListener('close', () => {
    history.replaceState(null, '', location.pathname + location.search);
    if (current) current.querySelector('.card').focus({ preventScroll: true });
  });
  // A link to a paper inside the dialog closes it, then goes there
  $('dc').addEventListener('click', e => {
    const a = e.target.closest('a[href^="#paper-"]');
    if (!a) return;
    e.preventDefault();
    dlg.addEventListener('close', () => { location.hash = a.hash; }, { once: true });
    dlg.close();
  });
  // Any link to a project opens it, wherever it sits on the page
  document.addEventListener('click', e => {
    const a = e.target.closest('a[href^="#work-"]');
    if (!a || e.metaKey || e.ctrlKey || e.shiftKey) return;
    const item = document.querySelector(a.hash);
    if (!item) return;
    e.preventDefault();
    if (item.hidden) filter('');
    show(item);
  });
  const linked = () => { const i = items.find(x => '#' + x.id === location.hash); if (i) show(i); };
  addEventListener('hashchange', linked); linked();
}

// Interactive papers
{
  const pick = (id, fn) => {
    const all = [...document.getElementById(id).children];
    all.forEach(b => b.addEventListener('click', () => { all.forEach(x => x.setAttribute('aria-pressed', x === b)); fn(b); }));
  };
  const text = {
    pig: 'People who said "pig" looked at the far left. So did the model.',
    bear: 'People who said "bear" looked at the far right. Made to give the same answer, the model shifted its attention right by 53% of the image width.',
  };
  pick('answer', b => {
    document.querySelector('.scene').dataset.a = b.dataset.a;
    document.getElementById('gaze').textContent = text[b.dataset.a];
  });
  const stage = [...document.getElementById('stage').children];
  stage[0].classList.add('on');
  pick('steps', b => stage.forEach((el, i) => el.classList.toggle('on', i === +b.dataset.s)));
  pick('kernel', b => {
    document.querySelector('.kernel').dataset.k = b.dataset.k;
    document.getElementById('ktext').textContent = b.dataset.k === 'snake'
      ? 'A snake filter bends to follow the crack from end to end. My own illustration.'
      : 'A square filter sees mostly plain concrete around the crack. My own illustration.';
  });
  const heat = document.getElementById('heat');
  pick('method', b => {
    heat.src = `assets/img/research/heat-${b.dataset.m}.webp`;
    heat.alt = `The question and its context, with more relevant words shaded darker red, using ${b.textContent}`;
  });
}

// MelodyMesh explorer. The data loads when the section comes near the screen.
{
  const $ = id => document.getElementById(id), list = $('mlist'), rec = $('mrec');
  const make = (tag, text, ...kids) => { const e = document.createElement(tag); if (text) e.textContent = text; e.append(...kids); return e; };
  const esc = t => t.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  const region = new Intl.DisplayNames(['en'], { type: 'region' });
  const place = c => { try { return /^[A-Z]{2}$/.test(c) && !c.startsWith('X') ? region.of(c) : ''; } catch { return ''; } };
  let artists = [], chosen = null, view = 'page';

  const xml = a => [
    '<artist>', `  <name>${esc(a.n)}</name>`, `  <sortName>${esc(a.s)}</sortName>`,
    a.t && `  <type>${esc(a.t)}</type>`, a.c && `  <country>${esc(a.c)}</country>`,
    a.b && `  <lifeSpan>\n    <begin>${a.b}</begin>${a.e ? `\n    <end>${a.e}</end>` : ''}\n  </lifeSpan>`, '</artist>',
    ...a.a.map(([t, y, k]) => ['<album>', `  <title>${esc(t)}</title>`, k && `  <primaryType>${esc(k)}</primaryType>`, y && `  <firstReleaseDate>${y}</firstReleaseDate>`, '</album>'].filter(Boolean).join('\n')),
  ].filter(Boolean).join('\n');

  const render = () => {
    if (!chosen) return;
    rec.scrollTop = 0;
    if (view === 'xml') return rec.replaceChildren(make('pre', xml(chosen)));
    const years = chosen.b && (chosen.e ? `${chosen.b} to ${chosen.e}` : `since ${chosen.b}`);
    rec.replaceChildren(
      make('h4', chosen.n),
      make('p', [chosen.t, place(chosen.c), chosen.t === 'Person' && !chosen.e && chosen.b ? `born ${chosen.b}` : years].filter(Boolean).join(', ')),
      make('ul', '', ...chosen.a.map(([t, y, k]) => make('li', '', make('time', y || 'n/a'), make('span', k && k !== 'Album' ? `${t} (${k})` : t)))));
  };
  const search = () => {
    const q = $('mq').value.trim().toLowerCase();
    const hits = artists.filter(a => !q || a.c.toLowerCase() === q || [a.n, a.s, place(a.c), ...a.a.map(x => x[0])].some(t => t.toLowerCase().includes(q)));
    $('mcount').textContent = hits.length ? `${hits.length} of ${artists.length} artists` : 'No matches. Try a shorter word.';
    if (hits.length && !hits.includes(chosen)) chosen = hits[0];
    list.replaceChildren(...hits.map(a => {
      const b = make('button', a.n); b.type = 'button'; b.setAttribute('aria-pressed', a === chosen);
      b.addEventListener('click', () => { chosen = a; for (const x of list.children) x.setAttribute('aria-pressed', x === b); render(); });
      return b;
    }));
    render();
  };
  const buttons = [...$('mview').children];
  buttons.forEach(b => b.addEventListener('click', () => { view = b.dataset.v; buttons.forEach(x => x.setAttribute('aria-pressed', x === b)); render(); }));
  $('mq').addEventListener('input', search);
  const near = new IntersectionObserver(async ([e]) => {
    if (!e.isIntersecting) return;
    near.disconnect();
    try {
      const r = await fetch('assets/data/melodymesh.json');
      if (!r.ok) throw new Error(r.status);
      artists = await r.json();
      chosen = artists.find(a => a.n.includes('Beethoven')) || artists[0];
      search();
    } catch { $('mcount').textContent = 'The collection could not be loaded. Please reload the page.'; }
  }, { rootMargin: '800px' });
  near.observe($('paper-melody'));
}
