// Живая арена первого экрана: всё рисуется в текселях на маленьком холсте и увеличивается в целое число раз.
import art from './art.js?v=e3cea327';

const F = art.frames, calm = matchMedia('(prefers-reduced-motion:reduce)');
const picture = src => { const i = new Image(); i.src = src; return i.decode().then(() => i); };
const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), rnd = (a, b) => a + Math.random() * (b - a);
const TURN = ['turn0', 'turn1', 'turn2', 'turn3', 'turn4', 'turn5', 'turn6'];
// Поворот головы за курсором, слева направо.
const LOOK = ['look0', 'look1', 'turn0', 'look2', 'look3', 'turn2', 'look4'];
const LEAF = ['#7b3040', '#8f4245', '#9c5a48', '#a5704f'];
const ROWS = { 0: [7, 5, 5, 5, 7], 1: [2, 6, 2, 2, 7], 2: [7, 1, 7, 4, 7], 3: [7, 1, 7, 1, 7], 4: [5, 5, 7, 1, 1], 5: [7, 4, 7, 1, 7], 6: [7, 4, 7, 5, 7], 7: [7, 1, 1, 1, 1], 8: [7, 5, 7, 5, 7], 9: [7, 5, 7, 1, 7] };

export async function scene({ hero, canvas, call, game, run, status, button, number }) {
  const [arena, night, people] = await Promise.all(['arena', 'arena-dark', 'people'].map(n => picture(`img/${n}.webp`)));
  const g = canvas.getContext('2d', { alpha: false });
  // Две готовые подложки: прожекторы горят и погашены.
  const layer = image => { const c = document.createElement('canvas'); return { image, c, b: c.getContext('2d', { willReadFrequently: true }) }; };
  const lit = layer(arena), dark = layer(night);
  let W, H, S, ox, oy, startX;
  const doll = art.doll, line = art.line, ground = line[1];

  // Состояние: idle, green, red, out, won.
  let mode = calm.matches ? 'idle' : 'enter', clock = 0, next = 0, x = 0, speed = 0, held = false, phase = 0, turn = 0, red = 0, time = 0, look = 2, wantLook = 2, scan = 9;
  const leaves = [], sparks = [], dust = [];

  function size() {
    const w = hero.clientWidth, h = hero.clientHeight;
    S = Math.max(2, Math.ceil(h / art.h), Math.ceil(w / art.w));
    W = Math.ceil(w / S); H = Math.ceil(h / S);
    canvas.width = W; canvas.height = H;
    canvas.style.width = W * S + 'px'; canvas.style.height = H * S + 'px';
    const narrow = w < 641;
    ox = clamp(Math.round(doll[0] - W * (narrow ? .78 : .74)), 0, art.w - W);
    // На телефоне под ареной стоят кнопка и подсказка, поэтому дорожка выше.
    oy = clamp(Math.round(ground - H * (narrow ? .76 : .865)), 0, art.h - H);
    for (const l of [lit, dark]) { l.c.width = W; l.c.height = H; l.b.drawImage(l.image, -ox, -oy); calmSky(l.b); }
    findStars();
    const before = startX; startX = ox + Math.max(14, Math.round(W * .07));
    if (mode === 'enter') { if (before === undefined) x = ox - 24; } else if (mode === 'idle') x = startX;
    hero.style.setProperty('--cx', (doll[0] - ox) * S + 'px');
    hero.style.setProperty('--cy', (doll[1] - 112 - oy) * S + 'px');
    paint();
  }

  // Звёзды и лампы за текстом мешают читать: под строками небо без них.
  function calmSky(b) {
    const top = hero.getBoundingClientRect();
    for (const el of hero.querySelectorAll('.pitch h1 .w, .pitch p, nav a')) {
      const r = el.getBoundingClientRect(); if (!r.width) continue;
      const X = clamp(Math.floor((r.left - top.left) / S) - 2, 0, W - 1), Y = clamp(Math.floor((r.top - top.top) / S) - 2, 0, H - 1);
      const w = clamp(Math.ceil(r.width / S) + 4, 1, W - X), h = clamp(Math.ceil(r.height / S) + 4, 1, H - Y);
      const d = b.getImageData(X, Y, w, h), p = d.data;
      for (let j = 0; j < h; j++) {
        let q = -1;
        for (let i = 0; i < w; i++) {
          const k = (j * w + i) * 4, star = p[k] + p[k + 1] + p[k + 2] > 330;
          if (!star) q = k; else if (q >= 0) { p[k] = p[q]; p[k + 1] = p[q + 1]; p[k + 2] = p[q + 2]; }
        }
      }
      b.putImageData(d, X, Y);
    }
  }

  // Мерцают самые яркие звёзды.
  const stars = [];
  function findStars() {
    stars.length = 0;
    const h = Math.min(H, 160 - oy); if (h < 8) return;
    const p = lit.b.getImageData(0, 0, W, h).data;
    for (let y = 1; y < h - 1; y++) for (let X = 2; X < W - 2; X++) {
      const k = (y * W + X) * 4, sum = i => p[i] + p[i + 1] + p[i + 2];
      if (sum(k) > 330 && p[k + 2] > p[k] && sum(k - 8) < 200 && Math.random() < .5) stars.push({ x: X, y, a: rnd(0, 6), f: rnd(.8, 2.6) });
    }
  }
  // Лампы включаются рывками: чётные отрезки времени темно, нечётные светло.
  const BLINK = [.55, .62, .74, .8, .92];
  const lampsOn = () => calm.matches || BLINK.filter(t => time > t).length % 2 === 1;

  const say = (word, text) => { call.hidden = !word; call.dataset.on = word || ''; if (text !== undefined) status.textContent = text; };
  function set(m) {
    mode = m; clock = 0;
    if (m === 'green') { next = rnd(1.3, 2.7); say('run', 'Зелёный свет, беги'); }
    if (m === 'red') { next = rnd(1.1, 1.9); scan = 0; say('stop', 'Красный свет, замри'); }
    if (m === 'out') { say('out', `Игрок ${number} выбыл`); }
    if (m === 'won') {
      say('won', 'Ты дошёл до линии. Теперь по-настоящему: скачай лаунчер');
      button.classList.remove('shine'); void button.offsetWidth; button.classList.add('shine');
      for (let i = 0; i < 46; i++) sparks.push({ x: x + rnd(-6, 6), y: ground - 30, u: rnd(-46, 46), v: rnd(-95, -30), t: rnd(.7, 1.5), c: ['#fcdc84', '#ecac4a', '#fa80a6', '#84ecd2'][i & 3] });
    }
    if (m === 'idle') { say(''); x = startX; speed = 0; }
  }

  function step(dt) {
    time += dt; clock += dt; scan += dt;
    const turnTo = mode === 'green' ? 6 : 0;
    // Кукла отворачивается медленно, а оборачивается резко.
    turn += clamp(turnTo - turn, -dt * 24, dt * 15);
    const hot = mode === 'red' || mode === 'out';
    red += clamp((hot ? 1 : 0) - red, -dt * 4, dt * 6);
    if (mode === 'enter' && time > 1) {
      speed = 52; x += speed * dt; phase = (phase + dt * 1.8) % 1;
      if (x >= startX) set('idle');
    }
    if (mode === 'idle') {
      look += clamp(wantLook - look, -dt * 9, dt * 9);
      if (held) set('green');
    }
    if (mode === 'green' || mode === 'red') {
      const full = (line[0] - startX) / 5.2;
      speed += ((held ? full : 0) - speed) * Math.min(1, dt * (held ? 9 : 26));
      if (speed < 1) speed = 0;
      x += speed * dt; phase = (phase + dt * (speed ? .7 + 1.35 * speed / full : 0)) % 1;
      if (mode === 'red' && clock > .5 && speed > full * .25) { speed = 0; set('out'); }
      else if (x >= line[0]) { x = line[0]; speed = 0; set('won'); }
      else if (clock > next) set(mode === 'green' ? 'red' : 'green');
      // Ушли от кнопки: игра не должна мигать без игрока.
      if (!held && !speed) { if ((idle += dt) > 7) set('idle'); } else idle = 0;
    }
    if (mode === 'out' && clock > 2.1 || mode === 'won' && clock > 4.2) { held = false; run.classList.remove('held'); set('idle'); }
    if (!calm.matches) {
      if (Math.random() < dt * .9) leaves.push({ x: ox + rnd(W * .72, W), y: rnd(110, 170), a: rnd(0, 6), f: rnd(9, 16), c: LEAF[Math.random() * 4 | 0] });
      for (const l of leaves) { l.a += dt * 1.7; l.x += (Math.sin(l.a) * 9 - 5) * dt; l.y += l.f * dt; }
      while (leaves.length && leaves[0].y > ground + 40) leaves.shift();
    }
    if (speed > 20 && !calm.matches && Math.random() < dt * 22) dust.push({ x: x - rnd(4, 9), y: ground + rnd(-1, 3), u: rnd(-14, -4), v: rnd(-16, -5), t: rnd(.25, .5) });
    for (const d of dust) { d.t -= dt; d.x += d.u * dt; d.y += d.v * dt; }
    while (dust.length && dust[0].t < 0) dust.shift();
    for (const s of sparks) { s.t -= dt; s.v += 150 * dt; s.x += s.u * dt; s.y += s.v * dt; }
    for (let i = sparks.length; i--;) if (sparks[i].t < 0) sparks.splice(i, 1);
  }
  let idle = 0;
  // Пылинки в лучах прожекторов.
  const specks = Array.from({ length: 16 }, () => ({ x: rnd(250, 480), y: rnd(150, 262), a: rnd(0, 6), f: rnd(.3, .9) }));
  function motes() {
    if (calm.matches || !lampsOn()) return;
    for (const m of specks) { const n = Math.sin(time * m.f + m.a); if (n > 0) dot(m.x + Math.sin(time * .3 + m.a) * 10, m.y + ((time * m.f * 5 + m.a * 20) % 40) - 20, 1, 1, `rgba(255,233,200,${n > .5 ? .5 : .25})`); }
  }

  const put = (name, X, Y) => { const f = F[name]; g.drawImage(people, f[0], f[1], f[2], f[3], Math.round(X) + f[4] - ox, Math.round(Y) + f[5] - oy, f[2], f[3]); };
  const dot = (X, Y, w, h, c) => { g.fillStyle = c; g.fillRect(Math.round(X) - ox, Math.round(Y) - oy, w, h); };
  function shadow(X, Y, r) {
    g.fillStyle = 'rgba(20,12,34,.42)';
    for (let j = -3; j <= 3; j++) { const w = Math.round(r * Math.sqrt(1 - j * j / 12.5)); g.fillRect(Math.round(X) - ox - w, Y + j - oy, w * 2, 1); }
  }
  function tag(X, Y) {
    dot(X - 8, Y, 17, 9, '#120c1c'); dot(X - 7, Y + 1, 15, 7, '#e9e4e2');
    [...number].forEach((d, k) => ROWS[d].forEach((bits, j) => { for (let i = 0; i < 3; i++) if (bits >> (2 - i) & 1) dot(X - 6 + k * 5 + i, Y + 2 + j, 1, 1, '#0e5246'); }));
  }
  function person() {
    if (mode === 'won') {
      const hop = Math.abs(Math.sin(clock * 5.2)) * 9;
      return ['won' + (Math.floor(clock * 8.6) % 6), hop];
    }
    if (mode === 'out') return ['fall' + Math.min(3, Math.floor(clock * 13)), 0];
    if (speed > 3) return ['run' + Math.floor(phase * 12), 0];
    if (mode === 'red' || mode === 'green') return ['halt0', 0];
    const k = Math.floor(time * 2.4) % 6; return ['idle' + (calm.matches ? 0 : k < 4 ? k : 6 - k), 0];
  }
  function paint() {
    g.drawImage((lampsOn() ? lit : dark).c, 0, 0);
    if (!calm.matches) for (const s of stars) { const n = Math.sin(time * s.f + s.a); if (n > .35) { g.fillStyle = n > .75 ? 'rgba(16,13,34,.85)' : 'rgba(16,13,34,.45)'; g.fillRect(s.x - 1, s.y - 1, 3, 3); } }
    put((mode === 'idle' || mode === 'enter') && turn < .5 ? LOOK[Math.round(look)] : TURN[Math.round(turn)], ...doll);
    if (scan < 1.1 && !calm.matches) {
      // Красный взгляд проходит по песку от куклы к старту.
      const at = doll[0] - scan / 1.1 * (doll[0] - ox + 50);
      for (let k = 0; k < 4; k++) { g.fillStyle = `rgba(255,58,72,${.24 - k * .055})`; g.fillRect(Math.round(at) + k * 11 - ox, ground - 28 - oy, 11, H); }
    }
    const [frame, hop] = person();
    shadow(x, ground, frame.startsWith('fall') ? 17 : 11 - hop * .3);
    put(frame, x, ground - hop);
    if (mode !== 'out') tag(x, ground - 62 - hop);
    for (const d of dust) dot(d.x, d.y, d.t > .2 ? 2 : 1, d.t > .2 ? 2 : 1, 'rgba(214,160,104,.6)');
    if (mode !== 'idle' || lampsOn()) motes();
    for (const l of leaves) { dot(l.x, l.y, 1, 1, l.c); if (Math.sin(l.a * 2) > -.3) dot(l.x + 1, l.y, 1, 1, l.c); }
    if (red > .02) {
      const c = k => Math.round(255 * (1 - k * red));
      g.globalCompositeOperation = 'multiply'; g.fillStyle = `rgb(255,${c(.42)},${c(.34)})`; g.fillRect(0, 0, W, H); g.globalCompositeOperation = 'source-over';
      if (turn < 1.5) for (const [X, Y] of art.eyes) {
        g.globalAlpha = red;
        for (const [r, a] of [[4, .16], [3, .22], [2, .34]]) { g.fillStyle = `rgba(255,44,58,${a})`; for (let j = -r; j <= r; j++) { const w = r - Math.abs(j); g.fillRect(X - w - ox, Y + j - oy, 2 * w + 1, 1); } }
        dot(X - 1, Y, 3, 1, '#ff4a48'); dot(X, Y - 1, 1, 3, '#ff4a48'); dot(X, Y, 1, 1, '#ffe6d0');
        g.globalAlpha = 1;
      }
    }
    for (const s of sparks) dot(s.x, s.y, s.t > .5 ? 2 : 1, s.t > .5 ? 2 : 1, s.c);
  }

  // 30 кадров в секунду хватает для пикселей; вне экрана и в фоне ничего не считается.
  let seen = true, frame = 0, last = 0;
  const alive = () => seen && !document.hidden && (!calm.matches || mode !== 'idle' || held || red > .02);
  function tick(now) {
    frame = 0;
    if (!last) last = now - 33;
    if (now - last >= 31) {
      // Выход на арену идёт по настоящим часам, чтобы на слабом компьютере свет не ждали долго.
      let left = Math.min(mode === 'enter' ? 1 : .05, (now - last) / 1000);
      for (; left > .001; left -= .05) step(Math.min(.05, left));
      last = now; paint();
    }
    wake();
  }
  function wake() { if (!frame && alive()) frame = requestAnimationFrame(tick); }
  new IntersectionObserver(([e]) => { seen = e.isIntersecting; if (!seen) held = false; wake(); }).observe(hero);
  document.addEventListener('visibilitychange', () => { held = false; run.classList.remove('held'); wake(); });

  const press = on => { if (on && mode === 'enter') { time = Math.max(time, 1); set('idle'); } held = on && mode !== 'out' && mode !== 'won'; run.classList.toggle('held', held); wake(); };
  run.addEventListener('pointerdown', e => { if (e.button) return; run.setPointerCapture(e.pointerId); press(true); });
  for (const n of ['pointerup', 'pointercancel', 'lostpointercapture', 'blur']) run.addEventListener(n, () => press(false));
  run.addEventListener('keydown', e => { if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); if (!e.repeat) press(true); } });
  run.addEventListener('keyup', e => { if (e.key === ' ' || e.key === 'Enter') press(false); });
  run.addEventListener('contextmenu', e => e.preventDefault());
  hero.addEventListener('pointermove', e => { if (e.pointerType === 'mouse') wantLook = clamp(e.clientX / hero.clientWidth * 7 - .5, 0, 6); }, { passive: true });

  new ResizeObserver(size).observe(hero);
  document.fonts?.ready.then(size);
  size(); game.hidden = false; wake();
}
