import { loadCards, loadCombos, cardName, cardImage, SUIT_ORDER, SUIT_LABEL } from './data.js';
import {
  makeQuestion, makeReverseQuestion, makeComboQuestion, makeStoryQuestion, SPREADS, shuffle,
} from './quiz.js';
import { loadProgress, saveProgress } from './storage.js';
import { review, pickCards, suitStats } from './srs.js';
import { currentStreak, recordLesson } from './streak.js';
import { dayKey } from './dates.js';

const app = document.getElementById('app');

const QUESTIONS_PER_LESSON = 10;
const MAX_HEARTS = 3;
const XP_PER_CORRECT = 10;
const XP_LESSON_BONUS = 20; // thưởng khi hoàn thành bài
const MATCH_ROUNDS = 5; // bài nối lá: 5 vòng, mỗi vòng 4 cặp
const MATCH_SIZE = 4;

// Ảnh minh họa trên nút chọn kiểu bài.
const MODE_ART = {
  mix: 'the-fool', meaning: 'the-star', card: 'the-magician', match: 'the-lovers',
  story: 'the-world', flash: 'the-sun', combo: 'the-empress',
};

// Kiểu bài: 'meaning' cho lá chọn nghĩa, 'card' cho nghĩa chọn lá, 'flash' lật thẻ ghi nhớ.
// 'match' nối 4 lá với 4 ý nghĩa. 'combo' ý nghĩa khi 2-3 lá đi cạnh nhau (chỉ có ở Ẩn chính).
// 'story' ghép nghĩa 3 lá theo một cách trải bài.
// 'mix' trộn các kiểu câu trong một bài, kiểu Duolingo (mặc định).
const MODES = ['mix', 'meaning', 'card', 'match', 'story', 'flash', 'combo'];
const MODE_LABEL = {
  mix: 'Trộn', meaning: 'Chọn nghĩa', card: 'Chọn lá', match: 'Nối lá',
  story: 'Ghép chuyện', flash: 'Lật thẻ', combo: 'Tổ hợp',
};
// Lá đại diện cho mỗi cấp trên màn chính.
const LEVEL_ART = {
  major: 'the-high-priestess', cups: 'ace-of-cups', wands: 'ace-of-wands',
  swords: 'ace-of-swords', pentacles: 'ace-of-pentacles',
};
const COMBO_SUITS = ['major'];
const MIX_MATCH = 2; // số vòng nối lá trong bài trộn
const MIX_COMBO = 2; // số câu tổ hợp trong bài trộn (chỉ cấp có tổ hợp)
const MIX_STORY = 1; // số câu ghép chuyện trong bài trộn
const MODE_HINT = {
  mix: 'Mỗi bài trộn nhiều kiểu: chọn nghĩa, chọn lá, nối lá, ghép chuyện (và tổ hợp ở Ẩn chính).',
  meaning: 'Cho tên lá, chọn ý nghĩa đúng.',
  card: 'Cho ý nghĩa, chọn lá đúng.',
  match: 'Nối 4 lá với 4 ý nghĩa rồi bấm Kiểm tra. Còn cặp sai thì mất 1 tim.',
  story: 'Rút 3 lá theo một cách trải bài, chọn lời giải ghép đúng nghĩa từng lá.',
  flash: 'Lật thẻ xem từ khóa và nghĩa, rồi tự đánh giá. Không mất tim, không mở bộ mới.',
  combo: 'Chọn ý nghĩa khi 2-3 lá đi cạnh nhau. Chỉ có ở Ẩn chính, không mở bộ mới.',
};

function currentMode() {
  return MODES.includes(state.progress.mode) ? state.progress.mode : MODES[0];
}

const state = {
  cards: [],
  combos: [],
  progress: loadProgress(),
  suit: 'major',
  lesson: [],
  index: 0,
  score: 0,
  hearts: MAX_HEARTS,
  xpGained: 0,
  answered: false,
};

function el(tag, attrs = {}, children = []) {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (k === 'onclick') node.addEventListener('click', v);
    else if (k === 'text') node.textContent = v;
    else node.setAttribute(k, v);
  }
  for (const c of [].concat(children)) node.append(c);
  return node;
}

// Cấp độ mở khi là cấp đầu tiên hoặc cấp ngay trước đã qua.
function isUnlocked(suit) {
  const i = SUIT_ORDER.indexOf(suit);
  return i === 0 || state.progress.completed.includes(SUIT_ORDER[i - 1]);
}

// Ảnh lá; thiếu ảnh thì tự ẩn, thẻ vẫn còn tên lá bằng chữ.
function cardImg(card, size) {
  const img = el('img', { class: `card-img ${size}`, src: cardImage(card), alt: card.name_en, decoding: 'async' });
  img.addEventListener('error', () => img.remove());
  return img;
}

// Quạt lá bài trang trí (màn chính, màn kết quả).
function fanView(cards) {
  const mid = (cards.length - 1) / 2;
  return el('div', { class: 'fan', 'aria-hidden': 'true' }, cards.map((c, i) => {
    const img = cardImg(c, 'fan-card');
    img.setAttribute('style', `--i:${i - mid};--a:${Math.abs(i - mid)}`);
    return img;
  }));
}

// 5 lá cho màn chính, bốc ngẫu nhiên từ các cấp đã mở, giữ nguyên tới lần mở game sau.
let homeFan = null;
function homeCards() {
  homeFan ??= shuffle(state.cards.filter((c) => isUnlocked(c.suit))).slice(0, 5);
  return homeFan;
}

const ICON = {
  lock: 'M6 11h12v9H6zM8.5 11V8a3.5 3.5 0 0 1 7 0v3',
  star: 'M12 3l2 7 7 2-7 2-2 7-2-7-7-2 7-2z',
};
function icon(name) {
  const span = el('span', { class: `icon ${name}`, 'aria-hidden': 'true' });
  span.innerHTML = `<svg viewBox="0 0 24 24"><path d="${ICON[name]}"/></svg>`;
  return span;
}

function heartsView(n) {
  const label = `${n} tim`;
  return el('span', { class: 'hearts', 'aria-label': label, title: label },
    Array.from({ length: MAX_HEARTS }, (_, i) =>
      el('span', { class: i < n ? 'heart' : 'heart lost', 'aria-hidden': 'true', text: '♥' })));
}

// n lá khác `lead` trong pool, ngẫu nhiên, ý nghĩa ngắn không trùng nhau và không trùng lead.
function distinctMates(lead, pool, n) {
  const used = new Set([lead.meaning_short]);
  return shuffle(pool.filter((c) => c.id !== lead.id)).filter((c) => {
    if (used.has(c.meaning_short)) return false;
    used.add(c.meaning_short);
    return true;
  }).slice(0, n);
}

const storyQ = (lead, pool) =>
  makeStoryQuestion(shuffle([lead, ...distinctMates(lead, pool, 2)]), shuffle(SPREADS)[0]);

// ---------- Màn chính: chọn cấp độ ----------

function renderHome() {
  const list = el('ol', { class: 'levels' });
  SUIT_ORDER.forEach((suit, i) => {
    const comboMode = currentMode() === 'combo';
    const noCombo = comboMode && !COMBO_SUITS.includes(suit);
    const unlocked = isUnlocked(suit) && !noCombo;
    const done = state.progress.completed.includes(suit);
    const pool = state.cards.filter((c) => c.suit === suit);
    const { learned, due } = suitStats(pool, state.progress.srs);
    let meta;
    if (noCombo) meta = 'Sách chưa có tổ hợp cho cấp này';
    else if (!unlocked) meta = `${pool.length} lá · Đang khóa`;
    else if (comboMode) meta = `${state.combos.length} câu tổ hợp`;
    else if (learned === 0) meta = `${pool.length} lá · Bắt đầu`;
    else meta = `Đã học ${learned}/${pool.length} lá` + (due ? ` · ${due} lá cần ôn` : '');
    // Cấp đã mở: lá ngửa (lá đầu của bộ). Cấp khóa: lá úp.
    const btn = el('button', {
      class: `level ${done ? 'done' : ''} ${unlocked ? '' : 'locked'}`,
      type: 'button',
      'aria-label': `${SUIT_LABEL[suit]}: ${meta}`,
    }, [
      el('span', { class: 'level-card' }, [
        unlocked ? cardImg(pool.find((c) => c.id === LEVEL_ART[suit]), 'level-img') : icon(noCombo ? 'star' : 'lock'),
        done && unlocked ? el('span', { class: 'level-done', text: '✓' }) : '',
      ]),
      el('span', { class: 'level-name', text: SUIT_LABEL[suit] }),
      el('span', { class: 'level-meta', text: !unlocked ? (noCombo ? 'Chưa có' : 'Khóa')
        : comboMode ? `${state.combos.length} câu`
          : due ? `Ôn ${due} lá` : `${learned}/${pool.length} lá` }),
    ]);
    if (unlocked) btn.addEventListener('click', () => startLesson(suit));
    else btn.disabled = true;
    list.append(el('li', {}, btn));
  });

  app.replaceChildren(
    el('header', { class: 'home-top' }, [
      el('span', { class: 'streak', title: 'Số ngày học liên tiếp', text: `🔥 ${currentStreak(state.progress)} ngày` }),
      el('h1', { class: 'title', text: 'Tarocat' }),
      el('span', { class: 'xp', text: `${state.progress.xp} XP` }),
    ]),
    fanView(homeCards()),
    dailyButton(),
    modeSwitch(),
    el('p', { class: 'mode-hint', text: MODE_HINT[currentMode()] }),
    el('h2', { class: 'levels-title', text: 'Chọn bộ bài để bắt đầu' }),
    list,
    el('p', { class: 'home-note', text: 'Xong một bài của bộ này để mở bộ tiếp theo.' }),
  );
}

// Chọn kiểu bài; lựa chọn được lưu lại cho lần sau.
function modeSwitch() {
  const current = currentMode();
  return el('div', { class: 'modes', role: 'radiogroup', 'aria-label': 'Kiểu bài' },
    MODES.map((m) => el('button', {
      class: m === current ? 'mode active' : 'mode',
      type: 'button',
      role: 'radio',
      'aria-checked': String(m === current),
      onclick: () => {
        state.progress.mode = m;
        saveProgress(state.progress);
        renderHome();
      },
    }, [cardImg(state.cards.find((c) => c.id === MODE_ART[m]), 'mode-img'), el('span', { text: MODE_LABEL[m] })])));
}

// ---------- Lá bài hôm nay ----------
// Bốc một lần mỗi ngày, lưu ở progress.daily = { day, id, reversed }. Không tính XP, streak hay lịch ôn.

function todaysDraw() {
  const d = state.progress.daily;
  const card = d?.day === dayKey() && state.cards.find((c) => c.id === d.id);
  return card ? { card, reversed: d.reversed } : null;
}

const dirLabel = (reversed) => (reversed ? 'Chiều ngược' : 'Chiều xuôi');

function dailyImg({ card, reversed }, size) {
  return cardImg(card, reversed ? `${size} reversed` : size);
}

function dailyButton() {
  const draw = todaysDraw();
  return el('button', { class: 'daily-btn', type: 'button', onclick: () => renderDaily() }, [
    draw ? dailyImg(draw, 'daily-thumb') : el('span', { class: 'card-back daily-thumb' }, icon('star')),
    el('span', {}, [
      el('span', { class: 'daily-btn-title', text: 'Lá bài hôm nay' }),
      el('span', { class: 'daily-btn-sub', text: draw
        ? `${cardName(draw.card)} · ${dirLabel(draw.reversed)}`
        : 'Bốc một lá, xem năng lượng của ngày' }),
    ]),
  ]);
}

function renderDaily() {
  const draw = todaysDraw();
  scrollTo(0, 0);
  app.replaceChildren(
    el('header', { class: 'top' }, [
      el('button', { class: 'close', type: 'button', 'aria-label': 'Về màn chính', text: '✕', onclick: renderHome }),
      el('h1', { class: 'daily-title', text: 'Lá bài hôm nay' }),
    ]),
    ...(draw ? dailyResult(draw) : dailyDeck()),
  );
}

// Cả bộ 78 lá đã xáo, úp thành vòng tròn; chạm vào đâu thì rút lá ở đó.
// Vòng hở 24 độ ở đáy để lá cuối không che các lá đầu.
// Cả vòng là một nút: bấm bằng bàn phím (không có điểm chạm) thì rút một lá ngẫu nhiên.
function dailyDeck() {
  const cards = shuffle(state.cards);
  const backs = cards.map((_, i) => el('span', { class: 'deck-card', style: `--turn:${192 + (i / (cards.length - 1)) * 336}deg` }));
  const deck = el('button', { class: 'deck', type: 'button', 'aria-label': `Bộ bài ${cards.length} lá úp, chạm để rút một lá` }, [
    ...backs, el('span', { class: 'deck-hint', text: 'Chạm vào một lá bất kỳ' }),
  ]);
  deck.addEventListener('click', (event) => {
    let i = backs.indexOf(event.target);
    if (i < 0) {
      if (event.detail) return; // chạm vào khoảng trống giữa vòng
      i = Math.floor(Math.random() * cards.length);
    }
    deck.disabled = true;
    backs[i].classList.add('drawn');
    state.progress.daily = { day: dayKey(), id: cards[i].id, reversed: Math.random() < 0.5 };
    saveProgress(state.progress);
    // Chờ lá trượt ra khỏi bộ bài; nếu đã thoát màn này thì thôi.
    setTimeout(() => { if (deck.isConnected) renderDaily(); }, 500);
  });
  return [
    el('p', { class: 'prompt', text: 'Hít một hơi, nghĩ về ngày hôm nay rồi rút một lá.' }),
    deck,
    el('p', { class: 'home-note', text: 'Mỗi ngày rút một lá.' }),
  ];
}

function dailyResult(draw) {
  const { card, reversed } = draw;
  return [
    el('div', { class: 'card-face daily-face' }, [
      dailyImg(draw, 'big'),
      el('span', { class: 'suit', text: `${SUIT_LABEL[card.suit]} · ${dirLabel(reversed)}` }),
      el('h2', { class: 'card-name', text: cardName(card) }),
    ]),
    el('div', { class: 'daily-meaning' },
      flashSide('Năng lượng của ngày hôm nay', card, reversed ? 'reversed' : 'upright')),
    el('p', { class: 'home-note', text: 'Ngày mai quay lại để rút lá mới nhé.' }),
  ];
}

// ---------- Bài học ----------

function startLesson(suit) {
  const pool = state.cards.filter((c) => c.suit === suit);
  const mode = currentMode();
  let lesson;
  if (mode === 'mix') {
    lesson = makeMixLesson(suit, pool);
  } else if (mode === 'combo') {
    lesson = shuffle(state.combos).slice(0, QUESTIONS_PER_LESSON)
      .map((item) => makeComboQuestion(item, state.combos));
  } else if (mode === 'match') {
    // Lấy cả bộ theo thứ tự lịch ôn rồi đi vòng; 4 lá liên tiếp luôn khác nhau.
    const order = pickCards(pool, state.progress.srs, pool.length, shuffle);
    lesson = Array.from({ length: MATCH_ROUNDS }, (_, r) => ({
      type: 'match',
      cards: Array.from({ length: MATCH_SIZE }, (_, i) => order[(r * MATCH_SIZE + i) % order.length]),
    }));
  } else {
    const make = {
      meaning: makeQuestion,
      card: (card) => makeReverseQuestion(card, pool),
      story: (card) => storyQ(card, pool),
      flash: (card) => ({ type: 'flash', card }),
    }[mode];
    lesson = pickCards(pool, state.progress.srs, QUESTIONS_PER_LESSON, shuffle).map(make);
  }
  Object.assign(state, {
    suit,
    mode,
    lesson,
    index: 0,
    score: 0,
    hearts: MAX_HEARTS,
    xpGained: 0,
  });
  renderQuestion();
}

// Bài trộn: câu đầu luôn là "Chọn nghĩa" (dễ vào bài), sau đó xen kẽ ngẫu nhiên
// chọn nghĩa / chọn lá, MIX_MATCH vòng nối lá, MIX_STORY câu ghép chuyện
// và (nếu có) MIX_COMBO câu tổ hợp. Hai câu lớn (nối lá/tổ hợp/ghép chuyện) không đứng liền nhau khi xếp được.
function makeMixLesson(suit, pool) {
  const combos = COMBO_SUITS.includes(suit) ? shuffle(state.combos).slice(0, MIX_COMBO) : [];
  const nCards = QUESTIONS_PER_LESSON - combos.length;
  const cards = pickCards(pool, state.progress.srs, nCards, shuffle);
  const single = (card) => (Math.random() < 0.5 ? makeQuestion(card) : makeReverseQuestion(card, pool));
  const leads = cards.slice();
  const matches = leads.splice(0, MIX_MATCH)
    .map((lead) => ({ type: 'match', cards: [lead, ...distinctMates(lead, pool, MATCH_SIZE - 1)] }));
  const stories = leads.splice(0, MIX_STORY).map((lead) => storyQ(lead, pool));
  const singles = leads.map(single);
  const first = makeQuestion(singles.shift().card);
  const rest = [...singles, ...matches, ...stories,
    ...combos.map((item) => makeComboQuestion(item, state.combos))];
  const big = (q) => q.type === 'match' || q.type === 'combo' || q.type === 'story';
  let order = shuffle(rest);
  for (let t = 0; t < 30 && order.some((q, i) => i && big(q) && big(order[i - 1])); t++) order = shuffle(rest);
  return [first, ...order];
}

function lessonTop(withHearts) {
  return el('header', { class: 'top' }, [
    el('button', { class: 'close', type: 'button', 'aria-label': 'Thoát bài học', text: '✕', onclick: quitLesson }),
    el('div', { class: 'progress' }, [
      el('div', { class: 'progress-bar', style: `width:${(state.index / state.lesson.length) * 100}%` }),
    ]),
    withHearts ? heartsView(state.hearts) : '',
  ]);
}

function renderQuestion() {
  const q = state.lesson[state.index];
  scrollTo(0, 0);
  if (q.type === 'flash') return renderFlash(q);
  if (q.type === 'match') return renderMatch(q);
  state.answered = false;
  const total = state.lesson.length;

  const options = el('div', { class: `options ${q.type === 'story' ? 'story-options' : q.type === 'card' ? 'card-options' : ''}` });
  q.options.forEach((opt) => {
    // Ghép chuyện: mỗi vị trí một cột, thẳng dưới lá của vị trí đó.
    const btn = opt.parts
      ? el('button', { class: 'option', type: 'button', 'aria-label': opt.text },
        opt.parts.map((m) => el('span', { text: m })))
      : opt.card
        ? el('button', { class: 'option card-option', type: 'button' }, [
          cardImg(opt.card, 'pick'), el('span', { text: opt.text })])
        : el('button', { class: 'option', type: 'button', text: opt.text });
    btn.addEventListener('click', () => answer(btn, opt, options));
    options.append(btn);
  });

  app.replaceChildren(
    lessonTop(true),
    ...questionHead(q, `Câu ${state.index + 1}/${total}`),
    options,
    el('footer', { class: 'feedback', id: 'feedback' }),
  );
  fitImages(q.type === 'card' ? 2 : 1);
}

// Câu hỏi dài hơn màn hình thì thu nhỏ ảnh lá cho vừa, khỏi phải kéo. rows: số hàng ảnh xếp chồng.
const MIN_IMG = 84;
function fitImages(rows) {
  const overflow = () => app.offsetHeight - parseFloat(getComputedStyle(app).minHeight);
  const over = overflow();
  if (over <= 0) return;
  for (const img of app.querySelectorAll('.card-img')) {
    img.style.height = `${Math.max(MIN_IMG, img.offsetHeight - Math.ceil(over / rows))}px`;
  }
  // Vẫn còn dài (đáp án nhiều chữ): thu cả chữ và khoảng cách.
  if (overflow() > 0) app.querySelector('.options').classList.add('tight');
}

// ---------- Nối lá ----------
// Chạm một ô bên trái (tên lá) và một ô bên phải (ý nghĩa), thứ tự nào cũng được: hai ô thành cặp,
// mang cùng số và màu. Chạm lại ô đã nối để gỡ và chọn lại. Chỉ chấm khi bấm "Kiểm tra":
// cặp đúng khóa lại, cặp sai được gỡ ra để nối lại; mỗi lần kiểm tra còn cặp sai mất 1 tim.

function renderMatch(q) {
  const total = state.lesson.length;
  const missed = new Set();
  const tiles = [];
  const pairs = Array(q.cards.length).fill(null); // số cặp -> { name, meaning }
  let picked = null;

  const makeTile = (side, card) => {
    const btn = el('button', {
      class: `tile ${side}`,
      type: 'button',
    }, side === 'name'
      ? [cardImg(card, 'tile-img'), el('span', { text: cardName(card) })]
      : el('span', { text: card.meaning_short }));
    const badge = el('span', { class: 'pair-badge' });
    btn.append(badge);
    const tile = { side, id: card.id, btn, badge, pair: -1, locked: false };
    btn.addEventListener('click', () => pick(tile));
    tiles.push(tile);
    return btn;
  };
  const left = el('div', { class: 'match-col' }, shuffle(q.cards).map((c) => makeTile('name', c)));
  const right = el('div', { class: 'match-col' }, shuffle(q.cards).map((c) => makeTile('meaning', c)));
  const note = el('p', { class: 'match-note', role: 'status' });
  const checkBtn = el('button', { class: 'next', type: 'button', text: 'Kiểm tra', onclick: check });

  function unpair(n) {
    if (n < 0) return;
    pairs[n].name.pair = -1;
    pairs[n].meaning.pair = -1;
    pairs[n] = null;
  }

  function pick(tile) {
    if (tile.locked) return;
    if (picked && picked.side !== tile.side) {
      unpair(tile.pair); // ô này đang nối với ô khác: chuyển sang cặp mới
      const n = pairs.indexOf(null);
      pairs[n] = { [picked.side]: picked, [tile.side]: tile };
      picked.pair = n;
      tile.pair = n;
      picked = null;
    } else if (picked === tile) {
      picked = null;
    } else {
      unpair(tile.pair);
      picked = tile;
    }
    note.textContent = '';
    paint();
  }

  function paint() {
    for (const t of tiles) {
      t.btn.classList.toggle('picked', t === picked);
      t.btn.classList.toggle('matched', t.locked);
      t.btn.disabled = t.locked;
      if (t.pair < 0) delete t.btn.dataset.pair;
      else t.btn.dataset.pair = t.pair + 1;
      t.badge.textContent = t.locked ? '✓' : t.pair < 0 ? '' : t.pair + 1;
    }
    const left4 = pairs.filter((p) => !p).length;
    checkBtn.disabled = left4 > 0;
    checkBtn.textContent = left4 ? `Còn ${left4} cặp chưa nối` : 'Kiểm tra';
    if (!note.textContent) note.textContent = 'Muốn đổi? Chạm lại ô đã nối để chọn lại.';
  }

  function check() {
    const wrong = [];
    pairs.forEach((p, n) => {
      if (p.name.id === p.meaning.id) p.name.locked = p.meaning.locked = true;
      else wrong.push(n);
    });
    if (!wrong.length) {
      paint();
      return roundDone();
    }
    state.hearts--;
    document.querySelector('.top .hearts').replaceWith(heartsView(state.hearts));
    for (const n of wrong) {
      for (const t of [pairs[n].name, pairs[n].meaning]) {
        missed.add(t.id);
        t.btn.classList.add('mismatch');
        setTimeout(() => t.btn.classList.remove('mismatch'), 900);
      }
      unpair(n);
    }
    note.textContent = `${wrong.length} cặp chưa đúng, mất 1 tim. Nối lại các ô chưa có dấu ✓ nhé.`;
    paint();
    if (state.hearts <= 0) {
      for (const t of tiles) t.btn.disabled = true;
      roundDone();
    }
  }

  function roundDone() {
    const p = state.progress;
    const seen = new Set();
    for (const c of q.cards) {
      if (seen.has(c.id)) continue;
      seen.add(c.id);
      p.srs[c.id] = review(p.srs[c.id], !missed.has(c.id));
    }
    saveProgress(p);
    const perfect = state.hearts > 0 && missed.size === 0;
    if (state.hearts > 0) {
      state.score++;
      state.xpGained += XP_PER_CORRECT;
    }
    const fb = document.getElementById('feedback');
    fb.className = `feedback show ${state.hearts > 0 ? 'good' : 'bad'}`;
    checkBtn.parentNode.remove();
    fb.replaceChildren(
      el('p', { class: 'verdict', text: state.hearts <= 0
        ? 'Hết tim'
        : perfect ? `Hoàn hảo! +${XP_PER_CORRECT} XP` : `Xong ${state.mode === 'mix' ? 'câu' : 'vòng'} này · +${XP_PER_CORRECT} XP` }),
      el('button', { class: 'next', type: 'button', text: 'Tiếp tục', onclick: next }),
    );
  }

  app.replaceChildren(
    lessonTop(true),
    el('p', { class: 'prompt', text: `${state.mode === 'mix' ? 'Câu' : 'Vòng'} ${state.index + 1}/${total}: nối mỗi lá với ý nghĩa của nó (chiều xuôi).` }),
    el('div', { class: 'match' }, [left, right]),
    el('div', { class: 'match-check' }, [note, checkBtn]),
    el('footer', { class: 'feedback', id: 'feedback' }),
  );
  paint();
}

// ---------- Flashcard ----------

function keywordList(words) {
  return el('ul', { class: 'keywords' }, words.map((w) => el('li', { text: w })));
}

function flashSide(label, card, dir) {
  const words = card[`keywords_${dir}`];
  const meaning = card[`meaning_${dir}`];
  return el('section', { class: `flash-side ${dir}` }, [
    el('h2', { text: label }),
    words.length ? keywordList(words) : '',
    meaning ? el('p', { class: 'flash-meaning', text: meaning }) : '',
  ]);
}

function renderFlash(q) {
  const { card } = q;
  const total = state.lesson.length;
  const face = el('button', { class: 'card-face flash-front', type: 'button', 'aria-label': 'Lật thẻ' }, [
    cardImg(card, 'big'),
    el('span', { class: 'suit', text: SUIT_LABEL[card.suit] }),
    el('h1', { class: 'card-name', text: cardName(card) }),
    el('span', { class: 'flip-hint', text: 'Chạm để lật thẻ' }),
  ]);
  const footer = el('footer', { class: 'feedback flash-rate', id: 'feedback' });

  const flip = () => {
    face.replaceWith(el('div', { class: 'card-face flash-back' }, [
      el('div', { class: 'flash-head' }, [
        cardImg(card, 'small'),
        el('div', {}, [
          el('span', { class: 'suit', text: SUIT_LABEL[card.suit] }),
          el('h1', { class: 'card-name', text: cardName(card) }),
        ]),
      ]),
      flashSide('Chiều xuôi', card, 'upright'),
      flashSide('Chiều ngược', card, 'reversed'),
    ]));
    footer.className = 'feedback flash-rate show';
    footer.replaceChildren(el('div', { class: 'rate-buttons' }, [
      el('button', { class: 'secondary', type: 'button', text: 'Chưa nhớ', onclick: () => rateFlash(false) }),
      el('button', { class: 'next', type: 'button', text: 'Đã nhớ', onclick: () => rateFlash(true) }),
    ]));
  };
  face.addEventListener('click', flip);

  app.replaceChildren(
    lessonTop(false),
    el('p', { class: 'prompt', text: `Thẻ ${state.index + 1}/${total}: nhớ lại từ khóa và ý nghĩa của lá này.` }),
    face,
    footer,
  );
}

function rateFlash(remembered) {
  const q = state.lesson[state.index];
  const p = state.progress;
  p.srs[q.card.id] = review(p.srs[q.card.id], remembered);
  saveProgress(p);
  if (remembered) state.score++;
  next();
}

function comboPart(text, extra) {
  return el('span', { class: `combo-part ${extra || ''}`, text });
}

function questionHead(q, counter) {
  if (q.type === 'combo') {
    const byId = (id) => state.cards.find((c) => c.id === id);
    const { item } = q;
    const withText = item.with_cards.length
      ? item.with_cards.map((id) => cardName(byId(id))).join(' / ')
      : item.with_suits.map((s) => `nhiều lá ${SUIT_LABEL[s]} (${s[0].toUpperCase()}${s.slice(1)})`).join(', ');
    return [
      el('p', { class: 'prompt', text: `${counter}: các lá này đi cạnh nhau nói lên điều gì?` }),
      el('div', { class: 'card-face combo-face' }, [
        el('div', { class: 'combo-imgs' }, [
          ...[item.card, ...item.with_cards].map((id) => cardImg(byId(id), 'small')),
          // "Nhiều lá một bộ": xếp chồng ba lá đầu của bộ đó.
          ...item.with_suits.map((s) => el('div', { class: 'combo-stack' },
            state.cards.filter((c) => c.suit === s).slice(0, 3).map((c) => cardImg(c, 'small')))),
        ]),
        el('span', { class: 'suit', text: 'Tổ hợp' }),
        comboPart(cardName(byId(item.card)), 'main'),
        el('span', { class: 'combo-plus', 'aria-hidden': 'true', text: '+' }),
        comboPart(withText),
        item.context ? el('p', { class: 'combo-context', text: item.context }) : '',
      ]),
    ];
  }
  if (q.type === 'story') {
    return [
      el('p', { class: 'prompt', text: `${counter}: ghép đúng nghĩa từng lá (chiều xuôi)` }),
      el('div', { class: 'card-face story-face' }, [
        el('p', { class: 'story-intro', text: q.spread.intro }),
        el('div', { class: 'story-cards' }, q.cards.map((c, i) => el('div', { class: 'story-card' }, [
          el('span', { class: 'story-pos', text: q.spread.positions[i] }),
          cardImg(c, 'small'),
          el('span', { class: 'story-name', text: cardName(c) }),
        ]))),
      ]),
    ];
  }
  if (q.type === 'card') {
    return [
      el('p', { class: 'prompt', text: `${counter}: lá nào mang ý nghĩa này (chiều xuôi)?` }),
      el('h1', { class: 'card-meaning', text: q.card.meaning_short }),
    ];
  }
  return [
    el('p', { class: 'prompt', text: `${counter}: lá bài này mang ý nghĩa gì (chiều xuôi)?` }),
    el('div', { class: 'card-face with-img' }, [
      cardImg(q.card, 'medium'),
      el('span', { class: 'suit', text: SUIT_LABEL[q.card.suit] }),
      el('h1', { class: 'card-name', text: cardName(q.card) }),
    ]),
  ];
}

function answer(btn, opt, optionsBox) {
  if (state.answered) return;
  state.answered = true;
  const q = state.lesson[state.index];
  const p = state.progress;
  // Câu tổ hợp không gắn với một lá nên không ghi vào lịch ôn.
  if (q.card) {
    p.srs[q.card.id] = review(p.srs[q.card.id], opt.correct);
    saveProgress(p);
  }
  // Ghép chuyện: lá nào bị đặt sai nghĩa trong lời giải đã chọn thì ghi "sai", còn lại ghi "đúng".
  if (q.type === 'story') {
    q.cards.forEach((c, i) => { p.srs[c.id] = review(p.srs[c.id], opt.parts[i] === c.meaning_short); });
    saveProgress(p);
  }
  if (opt.correct) {
    state.score++;
    state.xpGained += XP_PER_CORRECT;
  } else {
    state.hearts--;
    document.querySelector('.top .hearts').replaceWith(heartsView(state.hearts));
  }

  [...optionsBox.children].forEach((b, i) => {
    b.disabled = true;
    if (q.options[i].correct) b.classList.add('correct');
  });
  if (!opt.correct) btn.classList.add('wrong');

  const fb = document.getElementById('feedback');
  fb.className = `feedback show ${opt.correct ? 'good' : 'bad'}`;
  fb.replaceChildren(
    el('p', { class: 'verdict', text: opt.correct ? `Chính xác! +${XP_PER_CORRECT} XP` : 'Chưa đúng' }),
    opt.correct ? ''
      : q.type === 'story'
        ? el('p', { class: 'answer', text: `Ghép sai ở: ${q.spread.positions
          .filter((_, i) => opt.parts[i] !== q.cards[i].meaning_short).join(', ')}. Đáp án đúng tô xanh ở trên.` })
        : el('p', { class: 'answer', text: `Đáp án: ${q.answer}` }),
    q.type === 'combo' && q.item.source
      ? el('p', { class: 'combo-source', text: `Theo sách: ${q.item.source}` })
      : '',
    el('button', { class: 'next', type: 'button', text: 'Tiếp tục', onclick: next }),
  );
}

function next() {
  if (state.hearts <= 0) return renderOutOfHearts();
  state.index++;
  if (state.index < state.lesson.length) renderQuestion();
  else finishLesson();
}

function quitLesson() {
  if (confirm('Thoát bài học? Bài này sẽ không được tính XP.')) renderHome();
}

// Tối đa 5 lá khác nhau đã gặp trong bài, để xòe quạt ở màn kết quả.
function lessonCards() {
  const seen = new Map();
  for (const q of state.lesson) {
    for (const c of q.cards ?? (q.card ? [q.card] : [state.cards.find((x) => x.id === q.item.card)])) seen.set(c.id, c);
  }
  return [...seen.values()].slice(0, 5);
}

function finishLesson() {
  const p = state.progress;
  const isFlash = state.mode === 'flash';
  const unlocks = !isFlash && state.mode !== 'combo';
  state.xpGained += XP_LESSON_BONUS;
  p.xp += state.xpGained;
  // Lật thẻ là tự đánh giá nên không mở cấp mới.
  const firstPass = unlocks && !p.completed.includes(state.suit);
  if (firstPass) p.completed.push(state.suit);
  const streakUp = recordLesson(p);
  saveProgress(p);

  const nextSuit = SUIT_ORDER[SUIT_ORDER.indexOf(state.suit) + 1];
  const total = state.lesson.length;
  app.replaceChildren(
    el('section', { class: 'result' }, [
      fanView(lessonCards()),
      el('h1', { text: 'Hoàn thành bài học!' }),
      el('p', { class: 'score', text: isFlash
        ? `Đã nhớ ${state.score}/${total} lá · +${state.xpGained} XP`
        : state.mode === 'match'
          ? `Xong ${total} vòng nối lá · +${state.xpGained} XP`
          : `Đúng ${state.score}/${total} câu · +${state.xpGained} XP` }),
      streakUp ? el('p', { class: 'streak-up', text: `🔥 Chuỗi ${p.streak} ngày học liên tiếp` }) : '',
      firstPass && nextSuit
        ? el('p', { class: 'unlock', text: `Đã mở cấp mới: ${SUIT_LABEL[nextSuit]}` })
        : '',
      el('button', { class: 'next', type: 'button', text: 'Về màn chính', onclick: renderHome }),
      el('button', { class: 'secondary', type: 'button', text: 'Học lại', onclick: () => startLesson(state.suit) }),
    ]),
  );
}

function renderOutOfHearts() {
  app.replaceChildren(
    el('section', { class: 'result' }, [
      fanView(lessonCards()),
      el('h1', { text: 'Hết tim rồi' }),
      heartsView(0),
      el('p', { class: 'score', text: state.mode === 'match'
        ? `Xong ${state.score} vòng. Bài này chưa được tính, hãy thử lại nhé.`
        : `Đúng ${state.score} câu. Bài này chưa được tính, hãy thử lại nhé.` }),
      el('button', { class: 'next', type: 'button', text: 'Thử lại', onclick: () => startLesson(state.suit) }),
      el('button', { class: 'secondary', type: 'button', text: 'Về màn chính', onclick: renderHome }),
    ]),
  );
}

Promise.all([loadCards(), loadCombos()])
  .then(([cards, combos]) => {
    state.cards = cards;
    state.combos = combos;
    renderHome();
  })
  .catch((err) => {
    app.replaceChildren(el('p', { class: 'error', text: err.message }));
  });
