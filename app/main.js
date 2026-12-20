import { loadCards, loadCombos, cardName, cardImage, SUIT_ORDER, SUIT_LABEL } from './data.js';
import {
  makeQuestion, makeReverseQuestion, makeComboQuestion, makeOddQuestion, makeStoryQuestion, SPREADS, shuffle,
} from './quiz.js';
import { loadProgress, saveProgress } from './storage.js';
import { review, pickCards, suitStats } from './srs.js';
import { currentStreak, recordLesson } from './streak.js';

const app = document.getElementById('app');

const QUESTIONS_PER_LESSON = 10;
const MAX_HEARTS = 3;
const XP_PER_CORRECT = 10;
const XP_LESSON_BONUS = 20; // thưởng khi hoàn thành bài
const MATCH_ROUNDS = 5; // bài nối lá: 5 vòng, mỗi vòng 4 cặp
const MATCH_SIZE = 4;

// Kiểu bài: 'meaning' cho lá chọn nghĩa, 'card' cho nghĩa chọn lá, 'flash' lật thẻ ghi nhớ.
// 'match' nối 4 lá với 4 ý nghĩa. 'combo' ý nghĩa khi 2-3 lá đi cạnh nhau (chỉ có ở Ẩn chính).
// 'odd' tìm ý nghĩa lạc nhóm (khác bộ). 'story' ghép nghĩa 3 lá theo một cách trải bài.
// 'mix' trộn các kiểu câu trong một bài, kiểu Duolingo (mặc định).
const MODES = ['mix', 'meaning', 'card', 'match', 'odd', 'story', 'flash', 'combo'];
const MODE_LABEL = {
  mix: 'Trộn', meaning: 'Chọn nghĩa', card: 'Chọn lá', match: 'Nối lá',
  odd: 'Tìm lá khác', story: 'Ghép chuyện', flash: 'Lật thẻ', combo: 'Tổ hợp',
};
const COMBO_SUITS = ['major'];
const MIX_MATCH = 2; // số vòng nối lá trong bài trộn
const MIX_COMBO = 2; // số câu tổ hợp trong bài trộn (chỉ cấp có tổ hợp)
const MIX_ODD = 1; // số câu tìm lá khác trong bài trộn
const MIX_STORY = 1; // số câu ghép chuyện trong bài trộn
const MODE_HINT = {
  mix: 'Mỗi bài trộn nhiều kiểu: chọn nghĩa, chọn lá, nối lá, tìm lá khác, ghép chuyện (và tổ hợp ở Ẩn chính).',
  meaning: 'Cho tên lá, chọn ý nghĩa đúng.',
  card: 'Cho ý nghĩa, chọn lá đúng.',
  match: 'Mỗi vòng nối 4 lá với 4 ý nghĩa. Nối sai mất 1 tim.',
  odd: 'Có 4 ý nghĩa: 3 cái cùng một bộ, 1 cái thuộc bộ khác. Tìm ý nghĩa lạc nhóm.',
  story: 'Rút 3 lá theo một cách trải bài, chọn lời giải ghép đúng nghĩa từng lá vào đúng vị trí.',
  flash: 'Xem tên lá, lật thẻ để xem từ khóa và nghĩa, rồi tự đánh giá. Không mất tim, không mở cấp mới.',
  combo: 'Cho 2-3 lá đi cạnh nhau, chọn ý nghĩa của tổ hợp. Sách chỉ có tổ hợp ở cấp Ẩn chính. Không mở cấp mới.',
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

const oddQ = (lead, pool) => makeOddQuestion(lead, pool, state.cards);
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
    const btn = el('button', {
      class: `level ${done ? 'done' : ''} ${unlocked ? '' : 'locked'}`,
      type: 'button',
    }, [
      el('span', { class: 'level-num', text: done ? '✓' : unlocked || noCombo ? String(i + 1) : '🔒' }),
      el('span', { class: 'level-body' }, [
        el('span', { class: 'level-name', text: SUIT_LABEL[suit] }),
        el('span', { class: 'level-meta', text: meta }),
      ]),
    ]);
    if (unlocked) btn.addEventListener('click', () => startLesson(suit));
    else btn.disabled = true;
    list.append(el('li', {}, btn));
  });

  app.replaceChildren(
    el('header', { class: 'home-top' }, [
      el('h1', { class: 'title', text: 'Học Tarot' }),
      el('span', { class: 'stats' }, [
        el('span', { class: 'streak', title: 'Số ngày học liên tiếp', text: `🔥 ${currentStreak(state.progress)}` }),
        el('span', { class: 'xp', text: `${state.progress.xp} XP` }),
      ]),
    ]),
    modeSwitch(),
    el('p', { class: 'mode-hint', text: MODE_HINT[currentMode()] }),
    el('p', { class: 'prompt', text: 'Chọn cấp độ. Hoàn thành một bài của cấp này để mở cấp sau (Lật thẻ và Tổ hợp không tính).' }),
    list,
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
      text: MODE_LABEL[m],
      onclick: () => {
        state.progress.mode = m;
        saveProgress(state.progress);
        renderHome();
      },
    })));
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
      odd: (card) => oddQ(card, pool),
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
// chọn nghĩa / chọn lá, MIX_MATCH vòng nối lá, MIX_ODD câu tìm lá khác, MIX_STORY câu ghép chuyện
// và (nếu có) MIX_COMBO câu tổ hợp. Hai câu lớn (nối lá/tổ hợp/ghép chuyện) không đứng liền nhau khi xếp được.
function makeMixLesson(suit, pool) {
  const combos = COMBO_SUITS.includes(suit) ? shuffle(state.combos).slice(0, MIX_COMBO) : [];
  const nCards = QUESTIONS_PER_LESSON - combos.length;
  const cards = pickCards(pool, state.progress.srs, nCards, shuffle);
  const single = (card) => (Math.random() < 0.5 ? makeQuestion(card) : makeReverseQuestion(card, pool));
  const leads = cards.slice();
  const matches = leads.splice(0, MIX_MATCH)
    .map((lead) => ({ type: 'match', cards: [lead, ...distinctMates(lead, pool, MATCH_SIZE - 1)] }));
  const odds = leads.splice(0, MIX_ODD).map((lead) => oddQ(lead, pool));
  const stories = leads.splice(0, MIX_STORY).map((lead) => storyQ(lead, pool));
  const singles = leads.map(single);
  const first = makeQuestion(singles.shift().card);
  const rest = [...singles, ...matches, ...odds, ...stories,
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
  if (q.type === 'flash') return renderFlash(q);
  if (q.type === 'match') return renderMatch(q);
  state.answered = false;
  const total = state.lesson.length;

  const options = el('div', { class: `options ${q.type === 'story' ? 'story-options' : ''}` });
  q.options.forEach((opt) => {
    // Ghép chuyện: mỗi vị trí một dòng, nhãn vị trí tô vàng.
    const btn = opt.parts
      ? el('button', { class: 'option', type: 'button', 'aria-label': opt.text },
        opt.parts.map((m, i) => el('span', { class: 'story-line' }, [
          el('span', { class: 'story-label', text: `${q.spread.positions[i]}: ` }), m])))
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
}

// ---------- Nối lá ----------
// Chạm một ô bên trái (tên lá) và một ô bên phải (ý nghĩa), thứ tự nào cũng được.
// Nối đúng: cả hai ô khóa lại. Nối sai: mất 1 tim, cả hai lá bị ghi là chưa thuộc trong vòng này.

function renderMatch(q) {
  const total = state.lesson.length;
  const missed = new Set();
  let matched = 0;
  let picked = null; // { side, id, btn }

  const makeTile = (side, card) => {
    const btn = el('button', {
      class: `tile ${side}`,
      type: 'button',
      text: side === 'name' ? cardName(card) : card.meaning_short,
    });
    btn.addEventListener('click', () => pick(side, card.id, btn));
    return btn;
  };
  const left = el('div', { class: 'match-col' }, shuffle(q.cards).map((c) => makeTile('name', c)));
  const right = el('div', { class: 'match-col' }, shuffle(q.cards).map((c) => makeTile('meaning', c)));

  function pick(side, id, btn) {
    if (state.hearts <= 0 || btn.disabled) return;
    if (!picked || picked.side === side) {
      if (picked) picked.btn.classList.remove('picked');
      picked = { side, id, btn };
      btn.classList.add('picked');
      return;
    }
    const a = picked;
    picked = null;
    a.btn.classList.remove('picked');
    if (a.id === id) {
      for (const b of [a.btn, btn]) { b.classList.add('matched'); b.disabled = true; }
      if (++matched === q.cards.length) roundDone();
    } else {
      missed.add(a.id).add(id);
      state.hearts--;
      document.querySelector('.top .hearts').replaceWith(heartsView(state.hearts));
      for (const b of [a.btn, btn]) {
        b.classList.add('mismatch');
        setTimeout(() => b.classList.remove('mismatch'), 500);
      }
      if (state.hearts <= 0) roundDone();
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
    fb.className = `feedback show ${perfect ? 'good' : 'bad'}`;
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
    el('footer', { class: 'feedback', id: 'feedback' }),
  );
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
      el('span', { class: 'suit', text: SUIT_LABEL[card.suit] }),
      el('h1', { class: 'card-name small', text: cardName(card) }),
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
        el('div', { class: 'combo-imgs' },
          [item.card, ...item.with_cards].map((id) => cardImg(byId(id), 'small'))),
        el('span', { class: 'suit', text: 'Tổ hợp' }),
        comboPart(cardName(byId(item.card)), 'main'),
        el('span', { class: 'combo-plus', 'aria-hidden': 'true', text: '+' }),
        comboPart(withText),
        item.context ? el('p', { class: 'combo-context', text: item.context }) : '',
      ]),
    ];
  }
  if (q.type === 'odd') {
    return [
      el('p', { class: 'prompt', text: `${counter}: ba ý nghĩa cùng một bộ, ý nghĩa nào khác nhóm?` }),
    ];
  }
  if (q.type === 'story') {
    return [
      el('p', { class: 'prompt', text: `${counter}: chọn lời giải ghép đúng nghĩa từng lá (chiều xuôi).` }),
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
      el('div', { class: 'card-face' }, [
        el('span', { class: 'suit', text: SUIT_LABEL[q.card.suit] }),
        el('h1', { class: 'card-meaning', text: q.card.meaning_short }),
      ]),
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
  // Tìm lá khác hỏi về bộ chứ không về nghĩa từng lá nên không ghi lịch ôn.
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
    // Tìm lá khác: hiện tên lá dưới mỗi ý nghĩa để người chơi thấy bộ của từng cái.
    if (q.type === 'odd') b.append(el('span', { class: 'option-card', text: cardName(q.options[i].card) }));
  });
  if (!opt.correct) btn.classList.add('wrong');

  const fb = document.getElementById('feedback');
  fb.className = `feedback show ${opt.correct ? 'good' : 'bad'}`;
  fb.replaceChildren(
    el('p', { class: 'verdict', text: opt.correct ? `Chính xác! +${XP_PER_CORRECT} XP` : 'Chưa đúng' }),
    q.type === 'odd'
      ? el('p', { class: 'answer', text: `Ba ý nghĩa kia thuộc bộ ${SUIT_LABEL[q.group[0].suit]}; `
        + `ý nghĩa khác nhóm thuộc bộ ${SUIT_LABEL[q.odd.suit]}: ${cardName(q.odd)}.` })
      : opt.correct ? ''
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
