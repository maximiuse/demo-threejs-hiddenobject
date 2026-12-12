// Экраны, меню, сохранение и запуск партий.
import { DIFFICULTIES, LEVELS_PER_DIFFICULTY, createDeal, levelSeed, answersFor } from './generator.js';
import { newGame, starsFor } from './game.js';
import { Board } from './board.js';
import { store } from './storage.js';
import { play, unlockAudio } from './audio.js';

const $ = (sel) => document.querySelector(sel);
const screens = ['menu', 'levels', 'game'];

const app = {
  screen: 'menu',
  diff: 'easy',
  level: 1,
  timer: null,
};

// ---------- Экраны ----------

function show(name) {
  app.screen = name;
  for (const s of screens) $(`#screen-${s}`).classList.toggle('active', s === name);
  if (name === 'menu') renderMenu();
  if (name === 'levels') renderLevels();
  if (name === 'game') requestAnimationFrame(() => board.relayout());
}

function starsText(n, total = 3) {
  return Array.from({ length: total }, (_, i) => `<span class="${i < n ? 'on' : ''}">★</span>`).join('');
}

function renderMenu() {
  const list = $('#difficulty-list');
  list.innerHTML = '';
  const marks = { start: 'I', easy: 'II', medium: 'III', hard: 'IV' };
  for (const d of Object.values(DIFFICULTIES)) {
    const btn = document.createElement('button');
    btn.className = 'diff-card';
    btn.innerHTML = `
      <div class="diff-badge ${d.id}">${marks[d.id]}</div>
      <div class="diff-info">
        <div class="diff-name">${d.name}</div>
        <div class="diff-desc">${d.desc}</div>
        <div class="diff-stars">★ ${store.totalStars(d.id)} / ${LEVELS_PER_DIFFICULTY * 3}</div>
      </div>`;
    btn.addEventListener('click', () => {
      app.diff = d.id;
      show('levels');
    });
    list.appendChild(btn);
  }
  const cur = store.current;
  $('#btn-continue').classList.toggle('hidden', !cur || cur.state.won);
  if (cur) $('#btn-continue').textContent = `Продолжить: ${DIFFICULTIES[cur.diff].name}, ур. ${cur.level}`;
  $('#btn-sound').textContent = `Звук: ${store.settings.sound ? 'вкл' : 'выкл'}`;
}

function renderLevels() {
  const d = DIFFICULTIES[app.diff];
  $('#levels-title').textContent = d.name;
  $('#levels-desc').textContent = d.desc;
  $('#levels-stars').textContent = `★ ${store.totalStars(d.id)}`;
  const grid = $('#level-grid');
  grid.innerHTML = '';
  let nextMarked = false;
  for (let lvl = 1; lvl <= LEVELS_PER_DIFFICULTY; lvl++) {
    const stars = store.stars(d.id, lvl);
    const unlocked = store.isUnlocked(d.id, lvl);
    const tile = document.createElement('button');
    tile.className = 'level-tile';
    if (!unlocked) {
      tile.classList.add('locked');
      tile.innerHTML = '🔒';
    } else {
      tile.innerHTML = `${lvl}<div class="tile-stars">${starsText(stars)}</div>`;
      if (!stars && !nextMarked) { tile.classList.add('next'); nextMarked = true; }
      tile.addEventListener('click', () => startLevel(d.id, lvl));
    }
    grid.appendChild(tile);
  }
}

// ---------- Партия ----------

function startLevel(diff, level, saved = null) {
  app.diff = diff;
  app.level = level;
  let state;
  let history = [];
  if (saved) {
    state = saved.state;
    history = saved.history || [];
  } else {
    state = newGame(createDeal(diff, levelSeed(diff, level), answersFor(diff, level)));
  }
  $('#game-title').textContent = DIFFICULTIES[diff].name;
  $('#game-sub').textContent = `Уровень ${level}`;
  show('game');
  board.start(state, history);
  updateStats(state);
  save(state, history);
  startTimer();
}

function startTimer() {
  clearInterval(app.timer);
  app.timer = setInterval(() => {
    const s = board.state;
    if (app.screen !== 'game' || !s || s.won || document.hidden || !$('#modal').classList.contains('hidden')) return;
    s.time++;
    updateStats(s);
    if (s.time % 10 === 0) save(s, board.history);
  }, 1000);
}

const fmtTime = (t) => `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`;

function updateStats(s) {
  $('#stat-mistakes').textContent = s.mistakes;
  $('#stat-time').textContent = fmtTime(s.time);
}

function save(state, history) {
  store.saveCurrent({ diff: app.diff, level: app.level, state, history: history.slice(-60) });
}

const board = new Board($('#board'), {
  onChange(state, history) {
    updateStats(state);
    save(state, history);
  },
  onMistake() {
    const el = $('#stat-mistakes').parentElement;
    el.classList.remove('bump');
    void el.offsetWidth;
    el.classList.add('bump');
  },
  onWin(state) {
    const stars = starsFor(state);
    store.setStars(app.diff, app.level, stars);
    store.clearCurrent();
    play('win');
    confetti();
    showWin(state, stars);
  },
  toast,
});

// ---------- Модальные окна ----------

function openModal(html, bind) {
  $('#modal-card').innerHTML = html;
  $('#modal').classList.remove('hidden');
  bind?.($('#modal-card'));
}

function closeModal() {
  $('#modal').classList.add('hidden');
}

function showWin(state, stars) {
  const hasNext = app.level < LEVELS_PER_DIFFICULTY;
  const titles = ['', 'Пройдено!', 'Отлично!', 'Безупречно!'];
  openModal(
    `<h2>${titles[stars]}</h2>
     <p class="sub">${DIFFICULTIES[app.diff].name} · уровень ${app.level}</p>
     <div class="big-stars">${starsText(stars)}</div>
     <div class="result-grid">
       <div><b>${fmtTime(state.time)}</b><small>время</small></div>
       <div><b>${state.moves}</b><small>ходов</small></div>
       <div><b>${state.mistakes}</b><small>ошибок</small></div>
       <div><b>${state.hints}</b><small>подсказок</small></div>
     </div>
     ${hasNext ? '<button class="btn btn-primary" data-m="next">Следующий уровень</button>' : ''}
     <div class="modal-row">
       <button class="btn" data-m="retry">Ещё раз</button>
       <button class="btn" data-m="levels">Уровни</button>
     </div>`,
    (card) => {
      card.querySelector('[data-m="next"]')?.addEventListener('click', () => { closeModal(); startLevel(app.diff, app.level + 1); });
      card.querySelector('[data-m="retry"]').addEventListener('click', () => { closeModal(); startLevel(app.diff, app.level); });
      card.querySelector('[data-m="levels"]').addEventListener('click', () => { closeModal(); show('levels'); });
    },
  );
}

function showRules() {
  openModal(
    `<h2>Как играть</h2>
     <ol class="rules">
       <li>На каждой карте — пример. Считайте в уме: ответы на картах не написаны.</li>
       <li><b>★ Карта-ответ</b> открывает слот вверху. Кладите в этот слот все примеры с таким же ответом. Когда соберёте нужное число, стопка исчезнет и слот освободится.</li>
       <li>В колоннах пример можно положить только на пример <b>с тем же ответом</b>. После этого ответ появится под чертой — пересчитывать не нужно. Одинаковые по ответу карты переносятся вместе.</li>
       <li>В пустую колонну можно положить любую карту, а в ячейку <b>+</b> — отложить одну карту.</li>
       <li>Нажмите на колоду, чтобы открыть карту. Когда колода кончится, нажмите ещё раз — она перевернётся.</li>
       <li>Карты можно перетаскивать или нажимать: сначала на карту, потом на место.</li>
       <li>Неверный ответ — ошибка. Три звезды — без ошибок и подсказок.</li>
     </ol>
     <button class="btn btn-primary" data-m="ok">Понятно</button>`,
    (card) => card.querySelector('[data-m="ok"]').addEventListener('click', closeModal),
  );
}

function confirmRestart() {
  openModal(
    `<h2>Начать заново?</h2>
     <p class="sub">Расклад останется тем же, счёт обнулится.</p>
     <div class="modal-row">
       <button class="btn" data-m="no">Отмена</button>
       <button class="btn btn-primary" data-m="yes">Заново</button>
     </div>`,
    (card) => {
      card.querySelector('[data-m="no"]').addEventListener('click', closeModal);
      card.querySelector('[data-m="yes"]').addEventListener('click', () => { closeModal(); startLevel(app.diff, app.level); });
    },
  );
}

let toastTimer = null;
function toast(text) {
  const el = $('#toast');
  el.textContent = text;
  el.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('show'), 2200);
}

function confetti() {
  const colors = ['#ffc44d', '#ff9a3c', '#5fd0ff', '#5be0ad', '#f8f5ee', '#ff6b6b'];
  for (let i = 0; i < 70; i++) {
    const c = document.createElement('div');
    c.className = 'confetti';
    c.style.left = `${Math.random() * 100}vw`;
    c.style.background = colors[i % colors.length];
    c.style.animationDuration = `${1.8 + Math.random() * 1.6}s`;
    c.style.animationDelay = `${Math.random() * 0.4}s`;
    c.style.setProperty('--dx', `${(Math.random() - 0.5) * 160}px`);
    c.style.setProperty('--rot', `${360 + Math.random() * 720}deg`);
    document.body.appendChild(c);
    setTimeout(() => c.remove(), 4000);
  }
}

// ---------- Обработчики ----------

document.addEventListener('click', (e) => {
  const btn = e.target.closest('[data-action]');
  if (!btn) return;
  const action = btn.dataset.action;
  if (action === 'to-menu') show('menu');
  if (action === 'to-levels') {
    if (board.state) save(board.state, board.history);
    show('levels');
  }
  if (action === 'undo') board.undo();
  if (action === 'hint') board.hint();
  if (action === 'restart') confirmRestart();
});

$('#btn-continue').addEventListener('click', () => {
  const cur = store.current;
  if (cur) startLevel(cur.diff, cur.level, cur);
});
$('#btn-rules').addEventListener('click', showRules);
$('#btn-sound').addEventListener('click', () => {
  store.setSetting('sound', !store.settings.sound);
  renderMenu();
  play('pick');
});
$('#modal').addEventListener('click', (e) => {
  if (e.target.id === 'modal' && !board.state?.won) closeModal();
});

// Разблокировка звука на iOS по первому касанию.
document.addEventListener('pointerdown', unlockAudio, { once: true });
// Запрет масштабирования жестами в Safari.
document.addEventListener('gesturestart', (e) => e.preventDefault());
document.addEventListener('dblclick', (e) => e.preventDefault());
document.addEventListener('visibilitychange', () => {
  if (document.hidden && board.state && app.screen === 'game') save(board.state, board.history);
});

if ('serviceWorker' in navigator && window.isSecureContext) {
  navigator.serviceWorker.register('sw.js').catch(() => {});
}

// Для автотестов.
window.__svetylik = { board, startLevel, show };

show('menu');
if (!localStorage.getItem('svetylikmath.seenRules')) {
  try { localStorage.setItem('svetylikmath.seenRules', '1'); } catch { /* ignore */ }
  showRules();
}
