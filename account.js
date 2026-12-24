import { api, launcher, pad, roll } from './api.js?v=b3f9ddd7';
import art from './art.js?v=e3cea327';

const $ = (q, el = document) => el.querySelector(q), $$ = (q, el = document) => [...el.querySelectorAll(q)];
const board = $('.board'), form = $('#enter'), figure = $('.figure');
let me = null, state = { open: true, taken: 0, places: 456 }, shown, was, status;
// Сервер прошлой версии не знает про заявки: номер он даёт сразу. Поля date в его ответах нет.
const simple = () => !('date' in state);

// ---- Игрок у табло: бежит, пока крутятся цифры ----
const SCALE = 3; let beat = 0, legs = 0;
figure.style.backgroundSize = art.sheet.map(v => v * SCALE + 'px').join(' ');
function pose(name) {
  const f = art.frames[name].map(v => v * SCALE);
  figure.style.cssText += `;width:${f[2]}px;height:${f[3]}px;background-position:${-f[0]}px ${-f[1]}px;transform:translate(${f[4]}px,${f[5]}px)`;
}
function spin(number, happy) {
  if (shown === number) return;
  shown = number; clearInterval(legs);
  legs = setInterval(() => pose('run' + beat++ % 12), 50);
  roll(board, number, () => {
    clearInterval(legs); let k = 0;
    if (!happy) return pose('idle1');
    legs = setInterval(() => { pose('won' + k++ % 6); if (k > 24) { clearInterval(legs); pose('idle1'); } }, 90);
  });
}
pose('idle1');

// ---- Что видно на странице ----
function draw(answer, happy) {
  ({ me, ...state } = answer);
  launcher(state);
  $('.wait-text').hidden = true;
  status = !me ? null : me.status ?? (me.joined ? 'in' : 'none');
  const fresh = was !== status; was = status;
  $('.guest').hidden = !!me; for (const el of $$('.player')) el.hidden = !me;
  $('.player-title').hidden = status !== 'in'; $('.guest-title').hidden = status === 'in';
  $('[data-admin]').hidden = !me?.admin; $('[data-mod]').hidden = simple() || !me?.admin && !me?.mod;
  for (const el of $$('[data-date]')) el.textContent = state.date ? `Дата: ${state.date}` : 'Дату ещё не объявили, она появится здесь. Не сможешь прийти, откажись от места.';
  const left = Math.max(0, state.places - state.taken), label = $('#board-label');
  const again = !!me && !simple() && state.open && (status === 'none' || status === 'no' && me.left > 0);
  form.hidden = !!me && !again;
  if (!me) {
    label.textContent = 'Свободных мест'; spin(left);
    mode(form.classList.contains('is-old'));
    return;
  }
  $('.nick-title').textContent = me.nick;
  for (const el of $$('[data-when]')) el.hidden = !el.dataset.when.split(' ').includes(status);
  $('.again-rules').hidden ||= simple(); $('#join').hidden = !simple() || me.joined || !state.open;
  if (again) { mode(false); if (fresh) refill(); }
  $('.not-admin').hidden = me.admin;
  $('#change [name=username]').value = me.nick;
  const text = $('.status'), mark = $('.mark'), [word, tone] = { in: me.number ? ['Заявка принята', 'good'] : ['В очереди', 'late'], wait: ['Заявка на проверке', 'late'], no: ['Заявку не приняли', 'bad'], none: ['', ''] }[status];
  mark.textContent = simple() ? '' : word; mark.className = 'mark ' + tone;
  $('.reason').hidden = !me.reason; $('.reason').textContent = me.reason ? `Причина: ${me.reason}` : '';
  if (me.number) {
    label.textContent = 'Твой номер'; spin(me.number, happy);
    text.textContent = `Место за тобой. В лаунчере войди с этим же ником и паролем.` + (state.event === false ? ' Файлы можно скачать заранее, играть он даст, когда начнётся ивент.' : '') + (simple() ? '' : state.date ? ` Дата ивента: ${state.date}.` : ' Дату ивента ещё не объявили, она появится здесь.');
    try { localStorage.setItem('squid-number', pad(me.number)); } catch { /* приватный режим */ }
  } else if (me.joined) {
    label.textContent = 'Твоё место в очереди'; spin(me.place);
    text.textContent = 'Все 456 мест заняты. Если кто-то откажется, номер достанется первому в очереди.';
  } else {
    label.textContent = 'Свободных мест'; spin(left);
    const closed = 'Приём заявок сейчас закрыт.';
    text.textContent = simple() ? !state.open ? 'Запись сейчас закрыта.' : left ? 'Ты пока не записан.' : 'Мест нет, но можно встать в очередь.'
      : status === 'wait' ? 'Организаторы скоро её посмотрят. Когда заявку примут, здесь появится твой номер.'
      : status === 'no' ? me.left ? `Можно всё исправить и подать ещё раз. Осталось попыток: ${me.left}.` + (state.open ? '' : ' ' + closed) : 'Больше подать заявку нельзя. Если это ошибка, напиши организаторам.'
      : state.open ? 'Заполни заявку. Когда её примут, получишь номер.' : closed;
  }
}

function mode(old) {
  form.classList.toggle('is-old', old); form.classList.toggle('is-new', !old);
  for (const [id, on] of [['#t-new', !old], ['#t-old', old]]) { $(id).setAttribute('aria-selected', on); $(id).tabIndex = on ? 0 : -1; }
  if (me) form.removeAttribute('role'); else form.setAttribute('role', 'tabpanel');
  form.setAttribute('aria-labelledby', me ? 'ask-title' : old ? 't-old' : 't-new');
  $('.login').hidden = !!me; $('.ask').hidden = old || simple() || !state.open; $('.only-new').hidden = $('.only-old').hidden = !!me;
  $('#pass').autocomplete = old ? 'current-password' : 'new-password';
  const left = state.places - state.taken;
  $('[type=submit]', form).textContent = old ? 'Войти' : !state.open ? 'Занять ник' : !simple() ? 'Отправить заявку' : left > 0 ? 'Получить номер' : 'Встать в очередь';
  if (!old && !state.open) $('#form-error').textContent = 'Приём заявок сейчас закрыт. Можно занять ник, а заявку подать, когда его откроют.';
  else clear(form);
}
const tabs = $$('.switch button');
tabs.forEach((t, i) => {
  t.addEventListener('click', () => mode(i === 1));
  t.addEventListener('keydown', e => { if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') { mode(i === 0); tabs[1 - i].focus(); } });
});

function clear(el) { for (const e of $$('.error', el)) e.textContent = ''; for (const i of $$('input,textarea', el)) i.removeAttribute('aria-invalid'); }
function fail(el, e, input) {
  const box = input && $(`#${input.id}-error`, el) || $('#form-error', el) || $('.error', el);
  box.textContent = e.message;
  if (input) { input.setAttribute('aria-invalid', 'true'); input.focus(); }
  el.classList.remove('shake'); void el.offsetWidth; el.classList.add('shake');
}
// Пока ответ не пришёл, кнопка не нажимается второй раз.
async function send(el, work) {
  const button = el.matches('form') ? $('[type=submit]', el) : el; if (button.disabled) return;
  button.disabled = true; try { await work(); } finally { button.disabled = false; }
}

const FIELDS = ['nick', 'pass', 'mic', 'free', 'rules', 'pc', 'net', 'note'];
const answers = () => ({ mic: $('#mic').checked, free: $('#free').checked, rules: $('#rules').checked, pc: Number($('[name=pc]:checked')?.value ?? 0), net: Number($('[name=net]:checked')?.value ?? 0), note: $('#note').value });
// Новая заявка начинается с прошлых ответов. Обязательное подтверждают каждый раз.
function refill() {
  for (const n of ['pc', 'net']) for (const i of $$(`[name=${n}]`)) i.checked = Number(i.value) === me[n];
  for (const id of ['mic', 'free', 'rules']) $('#' + id).checked = false;
  $('#note').value = me.note ?? '';
}
function sent(r, happy) { form.reset(); hide(); draw(r, happy); const t = $('.nick-title'); t.tabIndex = -1; t.focus({ preventScroll: true }); if (t.getBoundingClientRect().top < 0) t.scrollIntoView({ block: 'center' }); }
form.addEventListener('submit', e => {
  e.preventDefault(); clear(form);
  const nick = $('#nick'), pass = $('#pass'), old = form.classList.contains('is-old'), field = x => FIELDS.includes(x.field) ? $('#' + x.field) : null;
  if (me) return send(form, async () => { try { sent(await api('api/apply', answers())); } catch (x) { if (x.status === 401) return load(); fail(form, x, field(x)); } });
  nick.value = nick.value.trim();
  if (!/^\w{3,16}$/.test(nick.value)) return fail(form, { message: 'От 3 до 16 символов: латиница, цифры и подчёркивание.' }, nick);
  if (!pass.value) return fail(form, { message: 'Впиши пароль.' }, pass);
  send(form, async () => {
    try { sent(await api('api/' + (old ? 'login' : 'register'), { nick: nick.value, pass: pass.value, ...(old || simple() || !state.open ? {} : answers()) }), !old); }
    catch (x) { fail(form, x, field(x)); }
  });
});
const peek = $('.eye-button');
function hide() { $('#pass').type = 'password'; peek.textContent = 'Показать'; peek.setAttribute('aria-pressed', 'false'); }
peek.addEventListener('click', () => { if ($('#pass').type === 'text') return hide(); $('#pass').type = 'text'; peek.textContent = 'Скрыть'; peek.setAttribute('aria-pressed', 'true'); });

for (const b of $$('[data-do]')) b.addEventListener('click', () => send(b, async () => {
  $('#player-error').textContent = '';
  try { const r = await api('api/' + b.dataset.do, {}); for (const d of $$('.player details')) d.open = false; draw(r, b.dataset.do === 'join'); }
  catch (x) { if (x.status === 401) return load(); $('#player-error').textContent = x.message; }
}));
function small(id, path, data, after) {
  const f = $(id);
  f.addEventListener('submit', e => {
    e.preventDefault(); clear(f);
    send(f, async () => {
      try { const r = await api(path, data()); f.reset(); draw(r); after?.(f); }
      catch (x) { if (x.status === 401) return load(); fail(f, x, x.field === 'pass' ? $('#next') : $('input[type=password]', f)); }
    });
  });
}
small('#change', 'api/password', () => ({ old: $('#old').value, pass: $('#next').value }), f => { f.closest('details').open = false; $('.status').textContent = 'Пароль сменён. На других устройствах нужно войти заново.'; });
small('#erase', 'api/delete', () => ({ old: $('#sure').value }));

async function load() { try { draw(await api('api/me')); } catch (x) { $('.wait-text').hidden = false; $('.wait-text').textContent = x.message; } }
launcher();
$('.again-rules div').append($('.rules').cloneNode(true));
// Кто ждёт решения, тот увидит его сам.
setInterval(() => { if (!document.hidden && me && !me.number && status !== 'none' && status !== 'no') api('api/me').then(r => draw(r, true)).catch(() => {}); }, 60000);
if (location.hash === '#login') mode(true); else mode(false);
load();
