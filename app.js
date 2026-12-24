import { scene } from './scene.js?v=9071f5d0';
import art from './art.js?v=e3cea327';
import { api, launcher, pad, roll } from './api.js?v=b3f9ddd7';

const $ = (q, el = document) => el.querySelector(q), $$ = (q, el = document) => [...el.querySelectorAll(q)];

// Номер игрока: случайный, но один и тот же при каждом заходе.
const memory = {
  get(k) { try { return localStorage.getItem(k); } catch { return null; } },
  set(k, v) { try { localStorage.setItem(k, v); } catch { /* приватный режим */ } }
};
let number = memory.get('squid-number');
if (!/^\d{3}$/.test(number || '')) memory.set('squid-number', number = String(1 + Math.floor(Math.random() * 456)).padStart(3, '0'));
for (const n of $$('.num')) n.textContent = number;
const still = matchMedia('(prefers-reduced-motion:reduce)');

// ---- Скачивание ----
const steps = $$('.steps li');
const stand = i => steps.forEach((s, k) => { s.classList.toggle('done', k < i); s.classList.toggle('now', k === i); });
function downloaded() { stand(2); runTo(2); }
for (const a of $$('[data-download]')) a.addEventListener('click', e => {
  if (!a.href) return;
  burst(a, e);
  downloaded();
  // Сам файл отдаёт браузер по обычной ссылке; тут только показываем, что дальше.
  if (!a.closest('#steps')) setTimeout(() => $('#steps').scrollIntoView(), 900);
});
launcher();
const ua = navigator.userAgent;
if (!/Windows NT/.test(ua) && /Android|iPhone|iPad|Mac OS|Linux|CrOS/.test(ua)) document.body.classList.add('no-windows');

async function copy(button, text) {
  const label = button.textContent;
  try { await navigator.clipboard.writeText(text); button.textContent = 'Скопировано'; }
  catch { button.textContent = 'Не вышло, выдели сам'; }
  setTimeout(() => { button.textContent = label; }, 1800);
}
$('[data-copy-link]').addEventListener('click', e => copy(e.currentTarget, location.href.split('#')[0]));

// Круги, треугольники и квадраты из-под курсора.
function burst(el, e) {
  if (still.matches || !el.animate) return;
  const r = el.getBoundingClientRect(), x = e.clientX || r.left + r.width / 2, y = e.clientY || r.top + r.height / 2;
  for (let i = 0; i < 26; i++) {
    const s = document.createElement('i'), a = Math.random() * 6.28, d = 60 + Math.random() * 200;
    s.className = 'spark ' + 'ots'[i % 3]; s.style.cssText = `left:${x}px;top:${y}px;color:${['#fa80a6', '#84ecd2', '#fcdc84', '#f7e1e4'][i & 3]}`;
    document.body.append(s);
    const X = Math.cos(a) * d, Y = Math.sin(a) * d;
    s.animate([{ transform: 'none', opacity: 1 }, { transform: `translate(${X}px,${Y - 50}px) rotate(${a * 40}deg)`, opacity: 1, offset: .55, easing: 'ease-in' }, { transform: `translate(${X * 1.25}px,${Y + 190}px) rotate(${a * 80}deg)`, opacity: 0 }], { duration: 900 + Math.random() * 500, easing: 'cubic-bezier(.1,.8,.3,1)' }).onfinish = () => s.remove();
  }
}

// ---- Появление разделов ----
const watch = new IntersectionObserver(list => {
  for (const e of list) if (e.isIntersecting) {
    watch.unobserve(e.target); e.target.classList.remove('wait'); e.target.classList.add('on');
    if (e.target.matches('.steps')) setTimeout(() => runTo(steps.findIndex(s => s.classList.contains('now'))), 500);
  }
}, { rootMargin: '0px 0px -14% 0px', threshold: .12 });
for (const el of $$('[data-show]')) {
  [...el.children].forEach((c, k) => c.style.setProperty('--k', k));
  // То, что уже на экране или выше, не прячем.
  if (!el.offsetParent || el.getBoundingClientRect().top > innerHeight * .9) el.classList.add('wait');
  watch.observe(el);
}

// ---- Бегун на линии шагов ----
const path = $('.steps'), runner = document.createElement('i'), SCALE = 2;
runner.className = 'runner'; runner.setAttribute('aria-hidden', 'true');
runner.style.backgroundSize = art.sheet[0] * SCALE + 'px ' + art.sheet[1] * SCALE + 'px';
path.append(runner);
let at = -90, goal = -90, home = 0, ticking = 0, before = 0, beat = 0;
// Место рядом с номером шага, чтобы не закрывать цифру.
const place = i => steps[i].offsetLeft + 82;
function pose(name, left) {
  const f = art.frames[name];
  runner.style.width = f[2] * SCALE + 'px'; runner.style.height = f[3] * SCALE + 'px';
  runner.style.backgroundPosition = `${-f[0] * SCALE}px ${-f[1] * SCALE}px`;
  runner.style.transform = `translate(${Math.round(at / 2) * 2 + (left ? -f[4] - f[2] : f[4]) * SCALE}px,${24 + f[5] * SCALE}px)${left ? ' scaleX(-1)' : ''}`;
}
function run(now) {
  // Кадр мог начаться раньше, чем его заказали: тогда время идёт назад.
  const dt = Math.max(0, Math.min(.5, (now - before) / 1000)); before = now; beat += dt;
  const d = goal - at, step = 330 * dt;
  if (Math.abs(d) <= step) { at = goal; ticking = 0; pose('idle1'); return; }
  at += Math.sign(d) * step; pose('run' + Math.floor(beat * 21) % 12, d < 0);
  ticking = requestAnimationFrame(run);
}
function go(i) {
  goal = place(i); if (still.matches) at = goal;
  if (!ticking) { before = performance.now(); ticking = requestAnimationFrame(run); }
}
function runTo(i) { home = Math.max(0, i); go(home); }
pose('idle1');
steps.forEach((s, i) => s.addEventListener('pointerenter', e => { if (e.pointerType === 'mouse' && path.classList.contains('on')) go(i); }));
path.addEventListener('pointerleave', () => { if (path.classList.contains('on')) go(home); });
addEventListener('resize', () => { if (path.classList.contains('on')) { at = goal = place(home); if (!ticking) pose('idle1'); } });

// ---- Игроки на лестницах за страницей ----
const maze = $('.maze'), { doors, paths } = art.stairs;
const put = (el, x, y, flip) => { el.style.transform = `translate(calc(${x}*var(--t)),calc(${y}*var(--t)))${flip ? ' scaleX(-1)' : ''}`; };
const spawn = (name, x, y) => { const el = document.createElement('i'); el.className = name; put(el, x, y); maze.append(el); return el; };
const lights = doors.map(([x, y]) => ({ x, y, el: spawn('door', x, y) }));
// Под текстом и карточками огни и человечки гаснут, чтобы не мешать читать.
let blocks = [];
const cover = (el, x, y) => el.classList.toggle('under', blocks.some(b => x > b[0] && x < b[2] && y > b[1] && y < b[3]));
function measure() {
  const m = maze.getBoundingClientRect(), t = parseFloat(getComputedStyle(maze).getPropertyValue('--t')) || 3, left = m.left + m.width / 2 - 320 * t;
  blocks = $$('main h2, .tabs, .window, .steps li, .faq').map(b => { const r = b.getBoundingClientRect(); return [(r.left - left) / t - 5, (r.top - m.top) / t - 2, (r.right - left) / t + 5, (r.bottom - m.top) / t + 14]; });
  for (const l of lights) cover(l.el, l.x, l.y);
}
new ResizeObserver(measure).observe(maze);
// Идут тройками, от края дорожки до края и обратно.
const crowd = paths.flatMap((path, p) => Array.from({ length: p < 4 ? 3 : 2 }, (_, k) => ({ path, el: spawn('walker', path[0], path[1]), at: 24 + p * 13 - k * 7 })));
function stroll() {
  for (const w of crowd) {
    const ends = w.path.length - 2, loop = ends * 2, s = ((w.at++ % loop) + loop) % loop, back = s > ends, k = back ? loop - s : s;
    const i = k >> 1, j = Math.min(i + 1, ends >> 1), half = k & 1 && j > i;
    const X = w.path[i * 2], Y = w.path[i * 2 + 1], dx = w.path[j * 2] - X, dy = w.path[j * 2 + 1] - Y, dir = back ? -1 : 1;
    if (dx) { w.flip = dx * dir < 0; w.up = dy * dir < 0; }
    cover(w.el, X, Y);
    put(w.el, half ? X + dx / 2 : X, half ? Math.round(Y + dy / 2) : Y, w.flip);
    w.el.style.backgroundPositionX = `calc(${-7 * ((w.up ? 2 : 0) + (w.at >> 1 & 1))}*var(--t))`;
  }
}
stroll();
let walking = 0, near = false;
function pace() {
  const go = near && !document.hidden && !still.matches;
  if (go && !walking) walking = setInterval(stroll, 110); else if (!go) { clearInterval(walking); walking = 0; }
}
new IntersectionObserver(([e]) => { near = e.isIntersecting; pace(); }).observe(maze);
document.addEventListener('visibilitychange', pace);
still.addEventListener('change', pace);

// ---- Запись на ивент: блоки появляются, только если сервер записи отвечает ----
api('api/me').then(r => {
  const { me, taken, places, date } = r;
  launcher(r);
  for (const el of $$('[data-join]')) el.hidden = false;
  // Сервер без заявок поле date не присылает.
  if (date !== undefined) $('.seat-text').textContent = 'Подай заявку. Когда её примут, получишь свой номер от 001 до 456. Нужен микрофон.' + (date ? ` Дата ивента: ${date}.` : '');
  if (me) {
    $('.staff').hidden = date === undefined || !me.admin && !me.mod;
    $('.enroll').textContent = me.number ? 'Игрок ' + pad(me.number) : 'Моя запись'; $('#join .btn').textContent = 'Моя запись';
    // Заявку приняли: первый шаг позади.
    if (me.number) { stand(1); home = 1; if (path.classList.contains('on')) go(1); }
    if (me.number) { memory.set('squid-number', pad(me.number)); for (const n of $$('.num')) n.textContent = pad(me.number); $('#board-label').textContent = 'Твой номер'; $('.seat-text').textContent = `Место за тобой, ${me.nick}. Увидимся на арене.`; }
    else if (me.status === 'wait') $('.seat-text').textContent = `Заявка на проверке, ${me.nick}. Загляни сюда позже.`;
    else if (me.status === 'no') $('.seat-text').textContent = 'Заявку не приняли. Причина на странице записи.';
    else if (me.joined) { $('#board-label').textContent = 'Твоё место в очереди'; $('.seat-text').textContent = 'Все места заняты. Освободится место, и номер достанется первому в очереди.'; }
  }
  const board = $('.board'), value = me?.number ?? me?.place ?? Math.max(0, places - taken);
  new IntersectionObserver((e, w) => { if (e.some(x => x.isIntersecting)) { w.disconnect(); roll(board, value); } }, { threshold: .4 }).observe(board);
}).catch(() => { /* сайт выложен без сервера: просто нет записи */ });

// ---- Окно лаунчера: можно нажимать прямо на снимок ----
const pages = [
  ['1-start-filled', 'Главная страница лаунчера: аккаунт, память и кнопка «Играть»', 'Аккаунт, память и одна большая кнопка. Пока ждёшь, кликни по кукле: в лаунчере с ней тоже можно сыграть.'],
  ['2-skin', 'Страница «Скин»: выбор PNG и поиск по нику', 'Выбери свой PNG или найди скин по нику Minecraft. На арене тебя переоденут в зелёный костюм, но лицо останется твоим.'],
  ['3-settings', 'Страница «Настройки»: папка игры, автозапуск, звуки', 'Игра живёт в отдельной папке, её можно сменить. Здесь же отключаются звуки, тряска и искры.'],
  ['4-downloads-minecraft', 'Страница «Загрузки»: шаг 3 из 5, Minecraft загружен на 73%', 'Видно, что качается и сколько осталось. Загрузку можно поставить на паузу, а после обрыва продолжить.']
];
const tabs = $$('[role=tab]'), panel = $('#screen'), shot = $('.shot img'), note = $('.note');
let page = 0, install = 0;
const load = name => { const i = new Image(); i.src = `img/${name}.webp`; return i.decode().then(() => i.src); };
async function show(name, alt) {
  const mine = ++install;
  try { const src = await load(name); if (mine === install) { shot.src = src; shot.alt = alt; } return mine === install; }
  catch { return false; }
}
function open(i, focus) {
  page = i;
  tabs.forEach((t, k) => { t.setAttribute('aria-selected', k === i); t.tabIndex = k === i ? 0 : -1; });
  if (focus) tabs[i].focus();
  panel.setAttribute('aria-labelledby', tabs[i].id);
  note.textContent = pages[i][2];
  play.hidden = i !== 0;
  return show(pages[i][0], pages[i][1]);
}
const wait = ms => new Promise(r => setTimeout(r, ms));
// Нажали «Играть» на снимке: показываем, как пойдёт установка.
async function pretend() {
  open(3);
  for (const [name, alt] of [['4-downloads-java', 'Загрузка Java 21, 37%'], ['4-downloads-minecraft', 'Загрузка Minecraft, 73%'], ['4-downloads-done', 'Установка закончена']]) {
    if (!await show(name, alt)) return;
    const mine = install; await wait(1300); if (mine !== install) return;
  }
}
function spot(x, y, w, h, click) {
  const b = document.createElement('button');
  b.type = 'button'; b.className = 'spot'; b.tabIndex = -1; b.setAttribute('aria-hidden', 'true');
  b.style.cssText = `left:${x / 3.6}%;top:${y / 2.4}%;width:${w / 3.6}%;height:${h / 2.4}%`;
  b.addEventListener('click', click); $('.shot').append(b); return b;
}
const play = spot(246, 184, 106, 42, pretend);
tabs.forEach((t, i) => {
  spot(8, 76 + i * 26, 92, 24, () => open(i));
  t.addEventListener('click', () => open(i));
  t.addEventListener('keydown', e => {
    const d = { ArrowDown: 1, ArrowRight: 1, ArrowUp: -1, ArrowLeft: -1 }[e.key];
    if (d) { e.preventDefault(); open((page + d + 4) % 4, true); }
  });
});

// ---- Кукла в конце следит за курсором ----
const doll = $('.doll');
addEventListener('pointermove', e => {
  const r = doll.getBoundingClientRect();
  if (r.top > innerHeight || r.bottom < 0) return;
  const k = Math.max(-1, Math.min(1, (e.clientX - r.left - r.width / 2) / (innerWidth * .45)));
  face(Math.round(3 + k * 3));
}, { passive: true });
function face(turn) {
  doll.style.setProperty('--turn', turn);
  $$('.eye', doll).forEach((e, i) => { e.style.setProperty('--ex', art.look[turn][i * 2]); e.style.setProperty('--ey', art.look[turn][i * 2 + 1]); });
}
face(3);
// Навёл на кнопку: кукла заметила.
const end = $('.end'), last = $('.end .big');
for (const n of ['pointerenter', 'focus']) last.addEventListener(n, () => end.classList.add('red'));
for (const n of ['pointerleave', 'blur']) last.addEventListener(n, () => end.classList.remove('red'));

scene({ hero: $('.hero'), canvas: $('.scene'), call: $('.call'), game: $('.game'), run: $('.run'), status: $('.game [role=status]'), button: $('#download'), number })
  .catch(() => { $('.hero').classList.add('still'); /* картинки не загрузились: остаётся фон из CSS и рабочая ссылка */ });
