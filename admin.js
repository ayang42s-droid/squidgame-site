import { api, link, pad } from './api.js?v=b3f9ddd7';

const $ = (q, el = document) => el.querySelector(q), $$ = (q, el = document) => [...el.querySelectorAll(q)];
const make = (tag, text, name) => { const el = document.createElement(tag); if (text !== undefined) el.textContent = text; if (name) el.className = name; return el; };
const when = t => t ? new Date(t).toLocaleString('ru', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }) : '';
// who - ответ api/me, bids - заявки, data - игроки (их видит только админ). На сервере прошлой версии заявок нет: bids пуст.
let who, bids, data, seen = '';

const ACTS = {
  reset: ['Новый пароль', p => `Выдать ${p.nick} новый пароль?`, 'Старый перестанет работать, а игрока выбросит со всех устройств.', 'Выдать'],
  quit: ['Снять', p => `Снять ${p.nick} с ивента?`, 'Номер достанется первому в очереди. Чтобы вернуться, игроку придётся записаться заново.', 'Снять'],
  ban: ['Заблокировать', p => `Заблокировать ${p.nick}?`, 'Игрок потеряет номер и не сможет войти.', 'Заблокировать'],
  unban: ['Разблокировать', p => `Разблокировать ${p.nick}?`, 'Игрок снова сможет войти и записаться. Номер не вернётся.', 'Разблокировать'],
  mod: ['Модератор', p => `Сделать ${p.nick} модератором?`, 'Сможет принимать заявки и отказывать. Пароли, баны и остальное останутся только у админов.', 'Сделать'],
  unmod: ['Не модератор', p => `Убрать ${p.nick} из модераторов?`, 'Заявки больше не будут ему видны. Место на ивенте останется.', 'Убрать'],
  remove: ['Удалить', p => `Удалить ${p.nick}?`, 'Запись сотрётся навсегда, ник сможет занять кто угодно.', 'Удалить']
};

const box = $('dialog');
// field - поле ввода в окне: номер, дата или причина. Причина обязательна.
function ask(title, text, yes, { secret, field } = {}) {
  for (const f of $$('input,textarea', box)) { f.hidden = f !== field; f.required = f === field && f.id === 'reason'; }
  $('h2', box).textContent = title; $('.text', box).textContent = text;
  $('.secret', box).hidden = !secret; $('.secret', box).textContent = secret ?? '';
  $('#yes').textContent = yes; $('#no').hidden = !!secret; box.returnValue = 'no'; box.showModal(); field?.focus(); field?.select();
  return new Promise(done => box.addEventListener('close', () => { $('.secret', box).textContent = ''; done(box.returnValue === 'yes'); }, { once: true }));
}
async function renumber(p) {
  const field = $('#number'); field.value = pad(p.number);
  if (!await ask(`Новый номер для ${p.nick}`, 'От 001 до 456. Номер должен быть свободен.', 'Сменить', { field })) return;
  try { await api('api/admin/act', { do: 'number', id: p.id, number: /^\d{1,3}$/.test(field.value.trim()) ? Number(field.value) : 0 }); } catch (x) { return problem(x); }
  await load();
}
async function act(name, p) {
  const [, title, text, yes] = ACTS[name];
  if (!await ask(title(p), text, yes)) return;
  try {
    const r = await api('api/admin/act', { do: name, id: p.id });
    if (r.pass) await ask(`Пароль для ${p.nick}`, 'Передай его игроку. Больше он нигде не покажется.', 'Готово', { secret: r.pass });
  } catch (x) { return problem(x); }
  await load();
}
const problem = x => { $('.panel .error').textContent = x.message; };

// ---- Заявки ----
const PC = ['', 'хороший', 'слабый', 'не знает'], NET = ['', 'стабильный', 'бывают обрывы', 'не знает'];
async function review(p, ok) {
  const field = $('#reason');
  if (!ok && !await ask(`Отказать ${p.nick}?`, 'Напиши причину, игрок её увидит.' + (p.refused < 2 ? ' Он сможет исправить заявку и подать ещё раз.' : ' Это третий отказ: больше подать заявку он не сможет.'), 'Отказать', { field })) return;
  let bad; try { await api('api/admin/review', { id: p.id, at: p.applied, ok, reason: ok ? '' : field.value }); } catch (x) { bad = x; }
  await load(); if (bad) problem(bad); else $('.bids button')?.focus({ preventScroll: true });
}
function bid(p) {
  const el = make('article', undefined, 'card bid'), body = make('div'), title = make('h2', p.nick), list = make('dl');
  const [word, tone] = { wait: ['На проверке', 'late'], in: [p.number ? `Игрок ${pad(p.number)}` : 'В очереди', 'good'], no: ['Отказ', 'bad'] }[p.status];
  title.append(make('span', word, tone)); body.append(title);
  for (const [name, value] of [['Микрофон', 'есть'], ['День ивента', 'свободен'], ['Правила', 'принимает'], ['ПК', PC[p.pc]], ['Интернет', NET[p.net]], ['Подана', when(p.applied)]]) { const row = make('div'); row.append(make('dt', name), make('dd', value)); list.append(row); }
  body.append(list); el.append(body);
  if (p.note) body.append(make('p', `«${p.note}»`, 'said'));
  if (p.reason) body.append(make('p', (p.status === 'wait' ? `Прошлый отказ (всего ${p.refused}): ` : 'Причина: ') + p.reason));
  if (p.by && p.status !== 'wait') body.append(make('p', `Решение: ${p.by}`));
  if (p.nick === who.me.nick && !who.me.admin) { if (p.status !== 'in') body.append(make('p', 'Свою заявку проверить нельзя, это сделает другой.')); return el; }
  const acts = make('div', undefined, 'buttons');
  for (const [text, ok, on, name] of [['Принять', true, p.status !== 'in', 'btn pink'], ['Отказать', false, p.status === 'wait', 'btn']]) if (on) {
    const b = make('button', text, name); b.type = 'button'; b.setAttribute('aria-label', `${text}: ${p.nick}`);
    b.addEventListener('click', async () => { if (b.disabled) return; b.disabled = true; try { await review(p, ok); } finally { b.disabled = false; } }); acts.append(b);
  }
  if (acts.children.length) el.append(acts);
  return el;
}
function drawBids() {
  const box = $('#bids'), show = $('[name=show]:checked').value, find = $('#find').value.trim().toLowerCase(), wait = bids.filter(p => p.status === 'wait').length;
  document.title = (wait ? `(${wait}) ` : '') + 'Игра в кальмара: организаторам'; $('#t-bids').textContent = wait ? `Заявки: ${wait}` : 'Заявки';
  $('.total', box).textContent = `Ждут проверки: ${wait}. Мест занято: ${who.taken} из ${who.places}` + (who.taken >= who.places ? '. Принятые попадут в очередь' : '') + (who.open ? '' : '. Приём закрыт');
  const list = bids.filter(p => (show === 'all' || p.status === show) && (!find || p.nick.toLowerCase().includes(find)));
  $('.bids').replaceChildren(...list.map(bid)); $('.empty', box).hidden = !!list.length;
  $('.empty', box).textContent = find ? 'Никого не нашлось.' : show === 'wait' ? 'Новых заявок нет.' : 'Пока пусто.';
}

// ---- Игроки ----
function draw() {
  const box = $('#list'), { players, open, launcher, taken, places } = data, wait = players.filter(p => p.joined && !p.number).length, find = $('#search').value.trim().toLowerCase();
  $('.total', box).textContent = `Мест занято: ${taken} из ${places}` + (wait ? `, в очереди: ${wait}` : '') + (open ? '' : '. Приём закрыт') + (launcher === false ? '. Скачивание закрыто' : '') + (data.event === undefined ? '' : data.event ? '. Ивент идёт' : '. Ивент не начат') + (data.gate ? '. В игру только через лаунчер' : '') + (data.date ? `. Дата: ${data.date}` : '');
  $('#when').hidden = data.date === undefined;
  $('#event').hidden = data.event === undefined; $('#event').textContent = data.event ? 'Закончить ивент' : 'Начать ивент';
  $('#toggle').textContent = open ? 'Закрыть приём' : 'Открыть приём';
  $('#launcher').hidden = launcher === undefined; $('#launcher').textContent = launcher ? 'Закрыть скачивание' : 'Открыть скачивание';
  $('#gate').hidden = data.gate === undefined; $('#gate').textContent = data.gate ? 'Пускать в игру всех' : 'В игру только через лаунчер';
  const seen = players.filter(p => !find || p.nick.toLowerCase().includes(find) || (p.number && pad(p.number).includes(find)));
  $('tbody').replaceChildren(...seen.map(p => {
    const tr = make('tr'), state = p.banned ? ['Заблокирован', 'bad'] : p.number ? ['Играет'] : p.joined ? ['В очереди', 'late'] : p.status === 'wait' ? ['На проверке', 'late'] : p.status === 'no' ? ['Отказ', 'bad'] : ['Не записан'];
    tr.append(make('td', p.number ? pad(p.number) : '–'), make('td', p.nick), make('td', state[0] + (p.admin ? ', админ' : p.mod ? ', модератор' : ''), state[1]), make('td', when(p.joined)));
    const acts = make('div', undefined, 'acts'), cell = make('td');
    if (p.number) { const b = make('button', 'Номер'); b.type = 'button'; b.setAttribute('aria-label', `Сменить номер: ${p.nick}`); b.addEventListener('click', () => renumber(p)); acts.append(b); }
    if (!p.admin) for (const n of ['reset', p.banned ? 'unban' : p.joined ? 'quit' : null, p.mod === undefined || p.banned ? null : p.mod ? 'unmod' : 'mod', p.banned ? null : 'ban', 'remove']) if (n) {
      const b = make('button', ACTS[n][0]); b.type = 'button'; b.setAttribute('aria-label', `${ACTS[n][0]}: ${p.nick}`); b.addEventListener('click', () => act(n, p)); acts.append(b);
    }
    cell.append(acts); tr.append(cell); return tr;
  }));
  $('.empty', box).hidden = !!seen.length; $('table').hidden = !seen.length;
  $('.empty', box).textContent = players.length ? 'Никого не нашлось.' : 'Пока никто не записался.';
}
const tabs = $$('.switch button');
function tab(i) { tabs.forEach((t, k) => { t.setAttribute('aria-selected', k === i); t.tabIndex = k === i ? 0 : -1; $('#' + t.getAttribute('aria-controls')).hidden = k !== i; });
  // У каждой панели свой заголовок и свой адрес.
  for (const h of $$('[data-title]')) h.hidden = h.dataset.title !== (i ? 'list' : 'bids');
  history.replaceState(null, '', i ? '#players' : location.pathname);
}
tabs.forEach((t, i) => {
  t.addEventListener('click', () => tab(i));
  t.addEventListener('keydown', e => { if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') { tab(1 - i); tabs[1 - i].focus(); } });
});
async function load(quiet) {
  try {
    const me = await api('api/me'), boss = me.me?.admin; if (!boss && !me.me?.mod) throw { status: me.me ? 404 : 401 };
    const [a, b] = await Promise.all([me.date === undefined ? null : api('api/admin/applications'), boss ? api('api/admin/players') : null]);
    const now = JSON.stringify([me, a, b]); if (quiet && (now === seen || box.open)) return;
    who = me; bids = a?.applications; data = b; seen = now;
    if ($('.panel').hidden) tab(!bids || data && location.hash === '#players' ? 1 : 0);
    $('.wait-text').hidden = true; $('.panel').hidden = false; $('.panel .error').textContent = ''; $('.switch').hidden = !bids || !data;
    if (bids) drawBids(); if (data) draw();
  } catch (x) {
    if (quiet) return;
    if (!$('.panel').hidden && !x.status) return problem(x);
    $('.panel').hidden = true; $('.wait-text').hidden = false;
    $('.wait-text').textContent = x.status === 401 || x.status === 404 ? 'Эта страница только для организаторов. ' : x.message;
    if (x.status === 401) { const a = make('a', 'Войти'); a.href = 'account.html#login'; $('.wait-text').append(a); }
  }
}
$('a[download]').href = link('api/admin/players.csv');
$('#search').addEventListener('input', draw);
$('#find').addEventListener('input', drawBids); for (const r of $$('[name=show]')) r.addEventListener('change', drawBids);
// Новые заявки появляются сами.
setInterval(() => { if (!document.hidden && who && !box.open) load(true); }, 30000);
$('#when').addEventListener('click', async () => {
  const field = $('#date'); field.value = data.date ?? '';
  if (!await ask('Дата ивента', 'Её увидят все на странице записи. Пустое поле: дата ещё не объявлена.', 'Сохранить', { field })) return;
  try { await api('api/admin/act', { do: 'date', date: field.value }); await load(); } catch (x) { problem(x); }
});
$('#toggle').addEventListener('click', async () => {
  const close = data.open;
  if (close && !await ask('Закрыть приём?', 'Новые заявки подать не получится. Уже поданные можно проверять, кто принят, останется.', 'Закрыть')) return;
  try { await api('api/admin/act', { do: close ? 'close' : 'open' }); await load(); } catch (x) { problem(x); }
});
$('#gate').addEventListener('click', async () => {
  const on = data.gate, words = on
    ? ['Пускать в игру всех?', 'Сервер перестанет проверять аккаунты: зайти сможет любой и под любым ником.', 'Пускать всех']
    : ['Пускать только через лаунчер?', 'На сервер зайдут только принятые игроки, которые вошли в аккаунт в новом лаунчере. Остальных выкинет с объяснением. Кто уже в игре, останется.', 'Включить'];
  if (!await ask(...words)) return;
  try { await api('api/admin/act', { do: on ? 'gate-off' : 'gate-on' }); await load(); } catch (x) { problem(x); }
});
$('#event').addEventListener('click', async () => {
  const on = data.event, words = on
    ? ['Закончить ивент?', 'Лаунчер перестанет запускать игру. Кто уже в игре, останется.', 'Закончить']
    : ['Начать ивент?', 'Кнопка «Играть» в лаунчере включится у всех принятых игроков в течение минуты.', 'Начать'];
  if (!await ask(...words)) return;
  try { await api('api/admin/act', { do: on ? 'event-off' : 'event-on' }); await load(); } catch (x) { problem(x); }
});
$('#launcher').addEventListener('click', async () => {
  const close = data.launcher, words = close
    ? ['Закрыть скачивание?', 'Кнопка на сайте погаснет, файл перестанет отдаваться. Кто уже скачал, у того лаунчер останется.', 'Закрыть']
    : ['Открыть скачивание?', 'Лаунчер смогут скачать те, чью заявку приняли.', 'Открыть'];
  if (!await ask(...words)) return;
  try { await api('api/admin/act', { do: close ? 'launcher-close' : 'launcher-open' }); await load(); } catch (x) { problem(x); }
});
load();
