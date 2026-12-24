// Общение с сервером записи и крупные цифры-барабаны. Общее для всех страниц.
// Сервер записи стоит на игровом хостинге, страницы могут лежать отдельно. При просмотре у себя всё на одном адресе.
const away = document.querySelector('meta[name=api]').content, BASE = away && !/^(localhost|127\.0\.0\.1)$/.test(location.hostname) ? away + '/' : '';
export const link = path => BASE + path;
export async function api(path, data) {
  let r, out;
  try {
    r = await fetch(link(path), data === undefined ? { cache: 'no-store', credentials: 'include' } : { method: 'POST', credentials: 'include', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data) });
    out = await r.json();
  } catch { throw { message: 'Нет связи с сервером. Проверь интернет и попробуй ещё раз.' }; }
  if (!r.ok) throw { message: out.error ?? 'Что-то пошло не так. Попробуй ещё раз.', field: out.field, status: r.status };
  return out;
}

// Скачивание открывают организаторы, и только для тех, чью заявку приняли. Пока сервер не ответил, что можно, у кнопок нет ссылки.
// launcher: можно ли этому игроку, download: открыто ли вообще.
let timer = 0;
export function launcher({ launcher: on, download } = {}) {
  const need = !!download && !on, all = q => document.querySelectorAll(q);
  for (const a of all('[data-file]')) {
    if (on) { a.href = link(document.querySelector('meta[name=launcher]').content); a.download = 'SquidLauncher.exe'; a.removeAttribute('role'); a.removeAttribute('aria-disabled'); }
    else { a.removeAttribute('href'); a.setAttribute('role', 'link'); a.setAttribute('aria-disabled', 'true'); }
  }
  for (const el of all('[data-open]')) el.hidden = !on;
  for (const el of all('[data-closed]')) el.hidden = !!on || need;
  for (const el of all('[data-need]')) el.hidden = !need;
  // Кто ждёт на странице, у того кнопка включится сама.
  clearInterval(timer);
  if (!on) timer = setInterval(() => { if (!document.hidden) api('api/me').then(r => { launcher(r); }).catch(() => {}); }, 60000);
}

export const pad = n => String(n).padStart(3, '0');
export const plural = (n, one, few, many) => { const a = n % 100, b = n % 10; return a > 10 && a < 20 ? many : b === 1 ? one : b > 1 && b < 5 ? few : many; };

const still = matchMedia('(prefers-reduced-motion:reduce)');
// Барабаны крутятся и замирают по одному, слева направо.
export function roll(board, number, done) {
  const wheels = [...board.querySelectorAll('.digit')], text = pad(number), show = (w, d) => w.style.setProperty('--d', d);
  clearInterval(board.timer); board.setAttribute('aria-label', String(number));
  if (still.matches) { wheels.forEach((w, i) => show(w, text[i])); done?.(); return; }
  let tick = 0;
  wheels.forEach(w => w.classList.remove('hit'));
  board.timer = setInterval(() => {
    tick++;
    wheels.forEach((w, i) => {
      const stop = 9 + i * 7;
      if (tick < stop) show(w, (Number(w.style.getPropertyValue('--d') || i * 3) + 1) % 10);
      else if (tick === stop) { show(w, text[i]); w.classList.add('hit'); }
    });
    if (tick >= 9 + (wheels.length - 1) * 7) { clearInterval(board.timer); done?.(); }
  }, 55);
}
