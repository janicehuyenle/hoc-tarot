import { loadData, localize, cardName, cardImage, SUIT_ORDER } from './data.js';
import { t, getLang, setLang, LANGS } from './i18n.js';
import {
  makeQuestion, makeReverseQuestion, makeComboQuestion, makeStoryQuestion,
  makeThemeStoryQuestion, nearTheme,
  makeDirectionQuestion, meaningOf, sameWords, fitsNarrow, shuffle,
} from './quiz.js';
import { loadProgress, saveProgress } from './storage.js';
import { review, pickCards, suitStats } from './srs.js';
import { currentStreak, recordLesson } from './streak.js';
import { dayKey, dayLabel } from './dates.js';

const app = document.getElementById('app');

const QUESTIONS_PER_LESSON = 10;
const MAX_HEARTS = 3;
const XP_PER_CORRECT = 10;
const XP_LESSON_BONUS = 20; // thưởng khi hoàn thành bài
const MATCH_ROUNDS = 5; // bài nối lá: 5 vòng, mỗi vòng 4 cặp
const MATCH_SIZE = 4;

// Ảnh minh họa trên nút chọn kiểu bài.
const MODE_ART = {
  mix: 'the-fool', meaning: 'the-star', card: 'the-magician', dir: 'the-hanged-man', match: 'the-lovers',
  story: 'the-world', flash: 'the-sun', combo: 'the-empress',
};

// Kiểu bài: 'meaning' cho lá chọn nghĩa, 'card' cho nghĩa chọn lá, 'flash' (nút "Học nghĩa") lật thẻ đọc hết các lá của bộ.
// 'match' nối 4 lá với 4 ý nghĩa. 'combo' ý nghĩa khi 2-3 lá đi cạnh nhau (chỉ có ở Ẩn chính).
// 'story' ghép nghĩa 3 lá theo một cách trải bài.
// 'dir' cho lá đứng thẳng hoặc lộn ngược, chọn nghĩa đúng chiều.
// 'mix' (nút "Tổng hợp") trộn các kiểu câu trong một bài, kiểu Duolingo (mặc định).
const MODES = ['flash', 'mix', 'meaning', 'card', 'dir', 'match', 'story', 'combo'];
const DEFAULT_MODE = 'mix';
// Lá đại diện cho mỗi cấp trên màn chính.
const LEVEL_ART = {
  major: 'the-high-priestess', cups: 'ace-of-cups', wands: 'ace-of-wands',
  swords: 'ace-of-swords', pentacles: 'ace-of-pentacles',
};
const ALL = 'all'; // "Trọn bộ": trộn lá của mọi bộ đã mở, không phải một cấp trong SUIT_ORDER
const COMBO_SUITS = ['major'];
const MIX_MATCH = 2; // số vòng nối lá trong bài trộn
const MIX_COMBO = 2; // số câu tổ hợp trong bài trộn (chỉ cấp có tổ hợp)
const MIX_DIR = 2; // số câu xuôi / ngược trong bài trộn (ít nhất một câu chiều ngược)
const REV_PER_LESSON = 3; // số câu hỏi lá ngược trong bài Chọn nghĩa, Chọn lá (10 câu)
const MIX_STORY = 1; // số câu ghép chuyện trong bài trộn
const NYX_TALK_MS = 6500; // lời nhắn của Nyx ở màn chính hiện bao lâu rồi tự đóng
const NYX_FLY_MS = 450; // Nyx bay giữa lời nhắn và mép khung Lá bài hôm nay
const LIBRARY_HINT_RATE = 0.25; // tỉ lệ Nyx nhắc chạm quạt bài để mở Thư viện
const THEME_RATE = 0.5; // tỉ lệ câu ghép chuyện hỏi theo chủ đề (tình yêu, công việc), nếu lá có nghĩa chủ đề

function currentMode() {
  return MODES.includes(state.progress.mode) ? state.progress.mode : DEFAULT_MODE;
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

// Các lá thuộc những bộ đã mở; Trọn bộ hỏi trong số này, mở đủ 5 bộ thì là 78 lá.
const unlockedCards = () => state.cards.filter((c) => isUnlocked(c.suit));

// Trọn bộ chơi được khi đã mở từ 2 bộ.
const isAllUnlocked = () => isUnlocked(SUIT_ORDER[1]);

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

// 5 lá cho màn chính, bốc ngẫu nhiên từ bộ Ẩn chính, giữ nguyên tới lần mở game sau.
let homeFan = null;
function homeCards() {
  homeFan ??= shuffle(state.cards.filter((c) => c.suit === 'major')).slice(0, 5);
  return homeFan;
}

// ---------- Mèo pháp sư Nyx ----------
// Dùng ở bảng phản hồi và màn kết quả; màn chính dùng homeCat.
// pose: chao | dung | sai | nhac | xong | het (images/meo/<pose>.svg, vẽ bằng scripts/tao_meo.py).
function catTalk(pose, lines) {
  return el('div', { class: 'cat-talk' }, [
    el('img', { class: 'cat', src: `images/meo/${pose}.svg`, alt: 'Nyx', width: 240, height: 300 }),
    el('div', { class: 'cat-say' }, lines),
  ]);
}

// Chọn ngẫu nhiên một câu, không lặp lại câu vừa nói.
let lastLine = '';
function catLine(lines) {
  const left = lines.filter((s) => s !== lastLine);
  lastLine = left[Math.floor(Math.random() * left.length)] ?? lines[0];
  return el('p', { class: 'cat-line', text: lastLine });
}

// Màn chính: Nyx bám trên mép khung Lá bài hôm nay. Lúc nói, màn chính mờ đi, Nyx hiện to giữa màn hình trên khung lời nhắn;
// chạm chỗ nào cũng đóng, không chạm thì tự đóng, rồi Nyx bay về mép khung. Chạm Nyx thì nghe câu khác.
// Nyx tự nói khi mới mở app, khi sang ngày mới và sau bài học đầu tiên trong ngày.
let greeted = false;
let lastTalk = '';
function homeCat() {
  const p = state.progress;
  const streak = currentStreak(p);
  const studied = p.lastDay === dayKey();
  const { due } = suitStats(unlockedCards(), p.srs);
  const lines = t('cat');
  const perch = el('button', { class: 'nyx', type: 'button', 'aria-label': t('nyxTalk'), onclick: () => nyxPopup(perch, '', catLine(all), true) },
    el('img', { src: 'images/meo/bam.svg', alt: '', width: 316, height: 336 }));

  const now = `${dayKey()} ${studied}`;
  if (now !== lastTalk) {
    lastTalk = now;
    // Nhắc giữ chuỗi ngày trước, rồi thỉnh thoảng nhắc có Thư viện, rồi nhắc lá cần ôn. Lời chào theo giờ chỉ nói khi mới mở app.
    const line = catLine(streak && !studied ? lines.streak(streak)
      : Math.random() < LIBRARY_HINT_RATE ? lines.library
        : due ? lines.due
          : studied ? lines.studied : lines.ready);
    const hello = greeted ? '' : shuffle(lines.hello(new Date().getHours()))[0];
    // Chờ màn chính gắn xong vào trang mới mở được bảng.
    queueMicrotask(() => { if (perch.isConnected) nyxPopup(perch, hello, line); });
  }
  const all = [...lines.library, ...(due ? lines.due : []), ...(studied ? lines.studied : lines.ready), ...(streak && !studied ? lines.streak(streak) : [])];
  return perch;
}

// perch: Nyx trên mép khung, là chỗ Nyx bay về. fly: bay lên từ đó (khi người chơi chạm Nyx).
function nyxPopup(perch, hello, line, fly = false) {
  const cat = el('img', { class: 'nyx-big', src: 'images/meo/bam-noi.svg', alt: '', width: 316, height: 336 });
  const pop = el('dialog', { class: 'nyx-pop', 'aria-label': `Nyx: ${hello} ${line.textContent}`, tabindex: '-1' }, [
    el('div', { class: 'nyx-stage' }, [
      el('div', { class: 'nyx-card' }, [
        hello ? el('p', { class: 'nyx-hello', text: hello }) : '',
        line,
        el('button', { class: 'nyx-close', type: 'button', text: t('nyxClose') }),
      ]),
      cat,
    ]),
  ]);
  // Biến đổi đưa Nyx to về đúng chỗ và cỡ của Nyx nhỏ.
  const toPerch = () => {
    const from = cat.getBoundingClientRect();
    const to = perch.getBoundingClientRect();
    return `translate(${to.left - from.left}px, ${to.top - from.top}px) scale(${to.width / from.width})`;
  };
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  let closing = false;
  const close = () => {
    if (closing) return;
    closing = true;
    clearTimeout(timer);
    pop.classList.add('closing');
    if (!still) cat.animate({ transform: ['none', toPerch()] }, { duration: NYX_FLY_MS, easing: 'cubic-bezier(.5, 0, .2, 1)', fill: 'forwards' });
    setTimeout(() => {
      perch.style.visibility = '';
      pop.close();
      pop.remove();
      // Lời nhắn đầu tiên đóng rồi thì quạt bài mới gợi ý Thư viện.
      if (!greeted) document.querySelector('.fan-btn')?.classList.add('hint');
      greeted = true;
    }, still ? 0 : NYX_FLY_MS);
  };
  const timer = setTimeout(close, NYX_TALK_MS);
  pop.addEventListener('click', close);
  pop.addEventListener('cancel', (event) => { event.preventDefault(); close(); });
  app.append(pop);
  pop.showModal();
  pop.focus(); // nút đóng không bị viền sáng khi vừa mở
  perch.style.visibility = 'hidden';
  if (still) return;
  cat.animate(fly ? { transform: [toPerch(), 'none'] }
    : { transform: ['translateY(40px) scale(.7)', 'translateY(-6px) scale(1.04)', 'none'], opacity: [0, 1, 1] },
  { duration: NYX_FLY_MS, easing: 'ease-out' });
}

// Bảng phản hồi dưới màn hình. Chừa đúng chiều cao của bảng để kéo lên vẫn thấy hết câu hỏi.
function showFeedback(good, pose, lines, extra = '') {
  const fb = document.getElementById('feedback');
  fb.className = `feedback show ${good ? 'good' : 'bad'}`;
  fb.replaceChildren(catTalk(pose, lines), extra,
    el('button', { class: 'next', type: 'button', text: t('next'), onclick: next }));
  app.style.setProperty('--feedback', `${fb.offsetHeight}px`);
}

const ICON = {
  lock: 'M6 11h12v9H6zM8.5 11V8a3.5 3.5 0 0 1 7 0v3',
  night: 'M13.5 4.5a7.5 7.5 0 1 0 6 11.5a6.3 6.3 0 0 1-6-11.5zM19 4.2l.7 2.1 2.1.7-2.1.7-.7 2.1-.7-2.1-2.1-.7 2.1-.7z',
  star: 'M12 3l2 7 7 2-7 2-2 7-2-7-7-2 7-2z',
};
function icon(name) {
  const span = el('span', { class: `icon ${name}`, 'aria-hidden': 'true' });
  span.innerHTML = `<svg viewBox="0 0 24 24"><path d="${ICON[name]}"/></svg>`;
  return span;
}

function heartsView(n) {
  const label = t('hearts', n);
  return el('span', { class: 'hearts', 'aria-label': label, title: label },
    Array.from({ length: MAX_HEARTS }, (_, i) =>
      el('span', { class: i < n ? 'heart' : 'heart lost', 'aria-hidden': 'true', text: '♥' })));
}

// Xáo các lá khác `lead`, xếp xen kẽ các bộ, bộ của lead sau cùng. Pool chỉ có một bộ thì chỉ là xáo.
function variedMates(lead, pool) {
  const seen = { [lead.suit]: 1 };
  return shuffle(pool.filter((c) => c.id !== lead.id))
    .map((card) => ({ card, turn: seen[card.suit] = (seen[card.suit] ?? 0) + 1 }))
    .sort((a, b) => a.turn - b.turn).map((x) => x.card);
}

// n lá khác `lead` trong pool, ngẫu nhiên, nghĩa xuôi không trùng từ khóa nào với nhau và với lead.
function distinctMates(lead, pool, n) {
  const group = [lead];
  for (const c of variedMates(lead, pool)) {
    if (group.length <= n && !group.some((g) => sameWords(g, false, c, false))) group.push(c);
  }
  return group.slice(1);
}

// Các lá làm đáp án sai cho `card`. Trong một bộ: cả bộ.
// Trọn bộ: lá cùng số ở bộ khác, vài lá cùng bộ và vài lá bất kỳ, để không đoán được nhờ khác bộ.
function rivals(card, pool) {
  const others = shuffle(pool.filter((c) => c !== card));
  const mates = others.filter((c) => c.suit === card.suit);
  if (mates.length === others.length) return pool;
  const twins = others.filter((c) => c.suit !== card.suit && c.number === card.number);
  const rest = others.filter((c) => c.suit !== card.suit && c.number !== card.number);
  return [card, ...twins, ...mates.slice(0, 4), ...rest.slice(0, 2)];
}

// Chọn lá cho một bài theo lịch ôn. Trọn bộ: bộ nào cũng có mặt (khi đủ chỗ), phần còn lại theo lịch ôn chung.
function pickLesson(pool, srs, count) {
  const suits = SUIT_ORDER.filter((s) => pool.some((c) => c.suit === s));
  if (suits.length < 2 || count < suits.length) return pickCards(pool, srs, count, shuffle);
  const each = Math.max(1, Math.floor(count / (2 * suits.length)));
  const sure = suits.flatMap((s) => pickCards(pool.filter((c) => c.suit === s), srs, each, shuffle));
  const rest = pickCards(pool.filter((c) => !sure.includes(c)), srs, count - sure.length, shuffle);
  return shuffle([...sure, ...rest]);
}

// Chọn `count` lá nằm ngược trong một nhóm lá, ưu tiên lá cần ôn chiều ngược.
// Bỏ qua lá mà nghĩa ngược trùng từ với nghĩa của lá khác trong nhóm. Trả mảng true/false theo thứ tự lá.
function flipSome(cards, count) {
  const flipped = new Set();
  while (flipped.size < count) {
    const can = cards.filter((c) => !flipped.has(c) && fitsNarrow(c)
      && cards.every((o) => o === c || !sameWords(c, true, o, flipped.has(o))));
    if (!can.length) break;
    flipped.add(pickCards(can, state.progress.srsRev, 1, shuffle)[0]);
  }
  return cards.map((c) => flipped.has(c));
}

// Vòng nối lá: 1 hoặc 2 trong 4 lá nằm ngược (trung bình 1/3).
const matchQ = (cards) => ({ type: 'match', cards, rev: flipSome(cards, Math.random() < 1 / 3 ? 2 : 1) });

// Ghép chuyện: 1 trong 3 lá nằm ngược; câu theo chủ đề thì cả 3 lá xuôi (sách chỉ có nghĩa xuôi).
function storyQ(lead, pool) {
  const themed = Math.random() < THEME_RATE && themeStoryQ(lead, pool);
  if (themed) return themed;
  const cards = shuffle([lead, ...distinctMates(lead, pool, 2)]);
  return makeStoryQuestion(cards, shuffle(t('spreads'))[0], flipSome(cards, 1), pool);
}

// Ghi kết quả của một lá vào lịch ôn đúng chiều (chiều ngược có lịch ôn riêng).
function recordCard(card, reversed, correct) {
  const srs = reversed ? state.progress.srsRev : state.progress.srs;
  srs[card.id] = review(srs[card.id], correct);
}

// Ghép chuyện theo chủ đề; trả null nếu sách không có nghĩa chủ đề cho lá này (Kiếm, Tiền, Cốc từ Five).
function themeStoryQ(lead, pool) {
  const theme = shuffle(Object.keys(state.themes))[0];
  const meanings = state.themes[theme];
  if (!meanings[lead.id]) return null;
  const themed = pool.filter((c) => meanings[c.id]);
  const cards = [lead];
  for (const c of variedMates(lead, themed)) {
    if (cards.length < 3 && !cards.some((x) => nearTheme(meanings[x.id], meanings[c.id]))) cards.push(c);
  }
  if (cards.length < 3) return null;
  return makeThemeStoryQuestion(shuffle(cards), shuffle(t('themeSpreads')[theme])[0], theme, meanings, themed);
}

// ---------- Màn chính: chọn cấp độ ----------

function renderHome() {
  const list = el('ol', { class: 'levels' });
  SUIT_ORDER.forEach((suit, i) => {
    const unlocked = isUnlocked(suit);
    const done = state.progress.completed.includes(suit);
    const pool = state.cards.filter((c) => c.suit === suit);
    const { learned, due } = suitStats(pool, state.progress.srs);
    let meta;
    if (!unlocked) meta = t('metaLocked', pool.length);
    else if (learned === 0) meta = t('metaNew', pool.length);
    else meta = t('metaLearned', learned, pool.length, due);
    // Cấp đã mở: lá ngửa (lá đầu của bộ). Cấp khóa: lá úp.
    const btn = el('button', {
      class: `level ${done ? 'done' : ''} ${unlocked ? '' : 'locked'}`,
      type: 'button',
      'aria-label': `${t('suit')[suit]}: ${meta}`,
      'aria-haspopup': 'dialog',
    }, [
      el('span', { class: 'level-card' }, [
        unlocked ? cardImg(pool.find((c) => c.id === LEVEL_ART[suit]), 'level-img') : icon('lock'),
        done && unlocked ? el('span', { class: 'level-done', text: '✓' }) : '',
      ]),
      el('span', { class: 'level-name', text: t('suit')[suit] }),
      el('span', { class: 'level-meta', text: !unlocked ? t('shortLocked')
        : due ? t('shortDue', due) : t('shortLearned', learned, pool.length) }),
    ]);
    if (unlocked) btn.addEventListener('click', () => openModes(suit));
    else btn.disabled = true;
    list.append(el('li', {}, btn));
  });

  app.replaceChildren(
    el('header', { class: 'home-top' }, [
      el('span', { class: 'streak', title: t('streakTitle'), text: t('streakDays', currentStreak(state.progress)) }),
      el('h1', { class: 'title', text: 'Tarocat' }),
      el('span', { class: 'xp' }, [`${shortXp(state.progress.xp)} XP`, langSwitch()]),
    ]),
    libraryFan(),
    el('div', { class: 'today-box' }, [dailyButton(), homeCat()]),
    el('section', { class: 'levels-box' }, [
      el('h2', { class: 'levels-title', text: t('chooseSuit') }),
      list,
      // Mới có một bộ: nhắc cách mở. Từ hai bộ: người chơi đã biết cách mở, nhường chỗ cho Trọn bộ.
      isAllUnlocked() ? allButton() : el('p', { class: 'home-note', text: t('unlockNote') }),
    ]),
  );
}

// Nút Trọn bộ dưới 5 bộ bài, chỉ hiện khi đã mở từ 2 bộ. Quạt nhỏ có một lá của mỗi bộ đã mở.
function allButton() {
  const pool = unlockedCards();
  const { learned, due } = suitStats(pool, state.progress.srs);
  const suits = SUIT_ORDER.filter(isUnlocked);
  return el('button', { class: 'daily-btn all-btn', type: 'button', 'aria-haspopup': 'dialog', onclick: () => openModes(ALL) }, [
    el('span', { class: 'all-fan', 'aria-hidden': 'true' }, suits.map((suit, i) => {
      const img = cardImg(state.cards.find((c) => c.id === LEVEL_ART[suit]), 'all-card');
      img.style.setProperty('--i', i - (suits.length - 1) / 2);
      return img;
    })),
    el('span', {}, [
      el('span', { class: 'daily-btn-title', text: t('allCards') }),
      el('span', { class: 'daily-btn-sub', text: t('allMeta', pool.length, state.cards.length, learned, due) }),
    ]),
  ]);
}

// Từ 1 triệu XP thì viết gọn: 1,2M (bản Anh 1.2M). Làm tròn xuống để không ghi nhiều hơn số thật có.
function shortXp(xp) {
  if (xp < 1e6) return String(xp);
  return `${(Math.floor(xp / 1e5) / 10).toLocaleString(getLang(), { useGrouping: false })}M`;
}

// Nút đổi ngôn ngữ, ghi tên ngôn ngữ sẽ chuyển sang (EN hoặc VI): chạm để đổi ngôn ngữ, lưu ở progress.lang. Tiến độ dùng chung cho cả hai.
function langSwitch() {
  const other = LANGS.find((l) => l !== getLang());
  return el('button', { class: 'lang', type: 'button', text: other.toUpperCase(), 'aria-label': t('switchLang'), onclick: () => {
    state.progress.lang = other;
    saveProgress(state.progress);
    applyLang();
    renderHome();
    app.querySelector('.lang').focus({ preventScroll: true });
  } });
}

function applyLang() {
  setLang(state.progress.lang);
  Object.assign(state, localize(rawData));
}

const modeImg = (m) => cardImg(state.cards.find((c) => c.id === MODE_ART[m]), 'mode-img');

// Chạm một bộ bài thì bảng dạng bài tập của bộ đó trượt lên; chọn dạng nào là vào bài luôn.
// Tổ hợp chỉ có ở Ẩn chính nên bộ khác không hiện dạng này. Dạng chọn lần trước được tô sáng.
function openModes(suit) {
  const modes = MODES.filter((m) => m !== 'combo' || COMBO_SUITS.includes(suit));
  const last = modes.includes(currentMode()) ? currentMode() : DEFAULT_MODE;
  const hint = (m) => (m === 'flash' && studyOf(suit).index ? t('studyResume', studyOf(suit).index + 1, lessonPool(suit).length) : t('modeHint')[m]);
  const title = `${suit === ALL ? t('allCards') : t('suit')[suit]} · ${t('modeGroup')}`;
  const sheet = el('dialog', { class: 'sheet', 'aria-label': title }, [
    el('header', { class: 'sheet-top' }, [
      el('h2', { text: title }),
      el('button', { class: 'close', type: 'button', 'aria-label': t('close'), text: '✕', onclick: () => sheet.close() }),
    ]),
    el('div', { class: 'modes' },
      modes.map((m) => el('button', {
        class: m === last ? 'mode active' : 'mode',
        type: 'button',
        onclick: () => {
          state.progress.mode = m;
          saveProgress(state.progress);
          sheet.close();
          startLesson(suit);
        },
      }, [modeImg(m), el('span', {}, [
        el('span', { class: 'mode-name', text: t('modeLabel')[m] }),
        el('span', { class: 'mode-hint', text: hint(m) }),
      ])]))),
  ]);
  // Chạm ra ngoài bảng (nền mờ) thì đóng.
  sheet.addEventListener('click', (event) => { if (event.target === sheet) sheet.close(); });
  sheet.addEventListener('close', () => sheet.remove());
  app.append(sheet);
  sheet.showModal();
  sheet.querySelector('.mode.active').focus({ preventScroll: true });
}

// ---------- Lá bài hôm nay ----------
// Bốc một lần mỗi ngày, lưu ở progress.draws[ngày] = { id, reversed }. Không tính XP, streak hay lịch ôn.

function drawOf(day) {
  const d = state.progress.draws[day];
  const card = d && state.cards.find((c) => c.id === d.id);
  return card ? { day, card, reversed: d.reversed } : null;
}

const todaysDraw = () => drawOf(dayKey());

// Các lá đã bốc trước hôm nay, mới nhất trước.
function pastDraws() {
  const today = dayKey();
  return Object.keys(state.progress.draws).filter((day) => day < today).sort().reverse().map(drawOf).filter(Boolean);
}

const dirLabel = (reversed) => t(reversed ? 'reversed' : 'upright');

const drawText = ({ card, reversed }) => `${cardName(card)} · ${dirLabel(reversed)}`;

function dailyImg({ card, reversed }, size) {
  return cardImg(card, reversed ? `${size} reversed` : size);
}

// Khung trên màn chính: lá bài cài nghiêng như trong túi vải, góc phải là trăng sao. Chưa rút thì là lá úp.
function dailyButton() {
  const draw = todaysDraw();
  return el('button', { class: 'daily-btn today', type: 'button', onclick: () => renderDaily() }, [
    draw ? dailyImg(draw, 'today-card') : el('img', { class: 'today-card today-back', src: 'images/bg/lung-bai.svg', alt: '', width: 300, height: 520 }),
    el('span', { class: 'today-text' }, [
      el('span', { class: 'daily-btn-title', text: t('daily') }),
      draw ? el('span', { class: 'today-name' }, [draw.card.name_en, el('span', { text: ` · ${dirLabel(draw.reversed)}` })])
        : el('span', { class: 'daily-btn-sub', text: t('dailySub') }),
    ]),
    icon('night'),
  ]);
}

function renderDaily() {
  const draw = todaysDraw();
  scrollTo(0, 0);
  app.replaceChildren(
    el('header', { class: 'top' }, [
      el('button', { class: 'close', type: 'button', 'aria-label': t('backHome'), text: '✕', onclick: renderHome }),
      el('h1', { class: 'daily-title', text: t('daily') }),
      el('button', { class: 'journal-btn', type: 'button', text: t('journal'), onclick: () => renderJournal() }),
    ]),
    ...(draw ? [...dailyResult(draw, t('dailyEnergy')), el('p', { class: 'home-note', text: t('dailyTomorrow') })] : dailyDeck()),
  );
}

// Nhật ký: các lá của những ngày trước; chạm một ngày để xem lại nghĩa.
function renderJournal(scroll = 0) {
  const draws = pastDraws();
  app.replaceChildren(
    el('header', { class: 'top' }, [
      el('button', { class: 'close', type: 'button', 'aria-label': t('back'), text: '✕', onclick: renderDaily }),
      el('h1', { class: 'daily-title', text: t('journalTitle') }),
    ]),
    draws.length
      ? el('ul', { class: 'journal' }, draws.map((draw) => el('li', {}, [
        el('button', { class: 'daily-btn', type: 'button', onclick: () => renderPastDay(draw) }, [
          dailyImg(draw, 'daily-thumb'),
          el('span', {}, [
            el('span', { class: 'daily-btn-title', text: dayLabel(draw.day, getLang()) }),
            el('span', { class: 'daily-btn-sub', text: drawText(draw) }),
          ]),
        ]),
      ])))
      : el('p', { class: 'prompt', text: t('journalEmpty') }),
  );
  scrollTo(0, scroll);
}

function renderPastDay(draw) {
  const scroll = scrollY; // để quay lại đúng chỗ đang xem trong nhật ký
  app.replaceChildren(
    el('header', { class: 'top' }, [
      el('button', { class: 'close', type: 'button', 'aria-label': t('back'), text: '✕', onclick: () => renderJournal(scroll) }),
      el('h1', { class: 'daily-title', text: dayLabel(draw.day, getLang()) }),
    ]),
    ...dailyResult(draw, t('journalEnergy')),
  );
  scrollTo(0, 0);
}

// Cả bộ 78 lá đã xáo, úp thành vòng tròn; chạm vào đâu thì rút lá ở đó.
// Vòng hở 24 độ ở đáy để lá cuối không che các lá đầu.
// Cả vòng là một nút: bấm bằng bàn phím (không có điểm chạm) thì rút một lá ngẫu nhiên.
function dailyDeck() {
  const cards = shuffle(state.cards);
  const backs = cards.map((_, i) => el('span', { class: 'deck-card', style: `--turn:${192 + (i / (cards.length - 1)) * 336}deg` }));
  const deck = el('button', { class: 'deck', type: 'button', 'aria-label': t('deckLabel', cards.length) }, [
    ...backs, el('span', { class: 'deck-hint', text: t('deckHint') }),
  ]);
  deck.addEventListener('click', (event) => {
    let i = backs.indexOf(event.target);
    if (i < 0) {
      if (event.detail) return; // chạm vào khoảng trống giữa vòng
      i = Math.floor(Math.random() * cards.length);
    }
    deck.disabled = true;
    backs[i].classList.add('drawn');
    state.progress.draws[dayKey()] = { id: cards[i].id, reversed: Math.random() < 0.5 };
    saveProgress(state.progress);
    // Chờ lá trượt ra khỏi bộ bài; nếu đã thoát màn này thì thôi.
    setTimeout(() => { if (deck.isConnected) renderDaily(); }, 500);
  });
  return [
    el('p', { class: 'prompt', text: t('dailyPrompt') }),
    deck,
    el('p', { class: 'home-note', text: t('dailyOnce') }),
  ];
}

function dailyResult(draw, label) {
  const { card, reversed } = draw;
  const dir = reversed ? 'reversed' : 'upright';
  return [
    el('div', { class: 'card-face daily-face' }, [
      dailyImg(draw, 'big'),
      el('span', { class: 'suit', text: `${t('suit')[card.suit]} · ${dirLabel(reversed)}` }),
      el('h2', { class: 'card-name', text: cardName(card) }),
    ]),
    dailyReading(label, state.daily[card.id], dir),
    el('div', { class: 'daily-meaning' }, flashSide(t('dailyBook'), card, dir)),
  ];
}

// Lời diễn giải soạn sẵn (data/daily.json), câu tự hỏi buổi tối và danh ngôn (data/quotes.json).
function dailyReading(label, { quote, ...sides }, dir) {
  const { text, ask } = sides[dir];
  return el('section', { class: 'daily-reading' }, [
    el('h2', { text: label }),
    el('p', { class: 'daily-text', text }),
    el('p', { class: 'daily-ask' }, [el('span', { text: t('dailyAsk') }), el('em', { text: ask })]),
    el('figure', { class: 'daily-quote' }, [
      el('blockquote', { text: quote.text }),
      el('figcaption', { text: quote.source }),
    ]),
  ]);
}

// ---------- Thư viện ----------
// Xem tự do cả 78 lá, kể cả bộ đang khóa. Không tính XP, streak hay lịch ôn.
// Phần đọc tranh ở data/pictures.json, nghĩa xuôi và ngược lấy từ cards.json.

// Quạt 5 lá ở màn chính là nút mở Thư viện. Mới mở app, sau khi lời nhắn của Nyx đóng (nyxPopup), thì quạt gợn một lượt.
// Để người chơi biết quạt bấm được: các lá đung đưa nhẹ, thỉnh thoảng một vệt sáng lướt qua (fan-shine), và nhãn "Thư viện" luôn hiện dưới quạt.
function libraryFan() {
  const fan = el('button', { class: 'fan fan-btn', type: 'button', 'aria-label': t('libraryOpen', state.cards.length), onclick: () => renderLibrary() });
  for (const img of [...fanView(homeCards()).children]) {
    fan.append(img, el('span', { class: 'fan-card fan-shine', style: img.getAttribute('style') }));
  }
  fan.append(el('span', { class: 'fan-label', text: `${t('library')} ›` }));
  return fan;
}

// from: lá vừa xem, để quay lại đúng chỗ của lá đó.
function renderLibrary(from = null) {
  const sections = SUIT_ORDER.map((suit) => el('section', { class: 'lib-suit' }, [
    el('h2', { text: t('suit')[suit] }),
    el('ul', { class: 'lib-grid' }, state.cards.filter((c) => c.suit === suit).map((card) => {
      const img = cardImg(card, 'lib-img');
      img.alt = ''; // tên lá đã có ngay bên dưới
      return el('li', {}, el('button', { class: 'lib-tile', type: 'button', 'data-id': card.id, onclick: () => renderLibraryCard(card) },
        [img, el('span', { text: card.name_en })]));
    })),
  ]));
  app.replaceChildren(
    el('header', { class: 'top' }, [
      el('button', { class: 'close', type: 'button', 'aria-label': t('backHome'), text: '✕', onclick: () => { scrollTo(0, 0); renderHome(); } }),
      el('h1', { class: 'daily-title', text: t('libraryTitle') }),
    ]),
    el('p', { class: 'prompt', text: t('libraryHint') }),
    el('nav', { class: 'lib-jump', 'aria-label': t('libraryJump') }, SUIT_ORDER.map((suit, i) =>
      el('button', { type: 'button', text: t('suit')[suit], onclick: () => sections[i].scrollIntoView() }))),
    ...sections,
  );
  scrollTo(0, 0);
  const tile = from && app.querySelector(`[data-id="${from.id}"]`);
  if (tile) {
    tile.scrollIntoView({ block: 'center' });
    tile.focus({ preventScroll: true });
  }
}

function renderLibraryCard(card) {
  const total = state.cards.length;
  const index = state.cards.indexOf(card);
  const go = (step) => renderLibraryCard(state.cards[(index + step + total) % total]);
  const page = cardPage(card);
  swipe(page, go);

  app.replaceChildren(
    el('header', { class: 'top' }, [
      el('button', { class: 'close', type: 'button', 'aria-label': t('back'), text: '✕', onclick: () => renderLibrary(card) }),
      el('span', { class: 'lib-count', text: t('libraryCount', index + 1, total) }),
    ]),
    page,
    el('nav', { class: 'lib-nav' }, [
      el('button', { class: 'secondary', type: 'button', text: `‹ ${t('prevCard')}`, onclick: () => go(-1) }),
      el('button', { class: 'secondary', type: 'button', text: `${t('nextCard')} ›`, onclick: () => go(1) }),
    ]),
  );
  scrollTo(0, 0);
}

// Trang đọc một lá, dùng chung cho Thư viện và Học nghĩa: tranh, câu chuyện trong tranh, chiều xuôi, chiều ngược.
function cardPage(card, size = 'big') {
  const pic = state.pictures[card.id];
  const img = cardImg(card, size);
  const turn = el('button', { class: 'flip-hint', type: 'button', text: t('turnCard'), onclick: () => {
    turn.textContent = t(img.classList.toggle('reversed') ? 'turnBack' : 'turnCard');
  } });
  const reversed = flashSide(t('reversed'), card, 'reversed');
  reversed.querySelector('h2').after(el('p', { class: 'lib-turned', text: pic.reversed }));

  return el('article', { class: 'lib-page' }, [
    el('div', { class: 'card-face lib-face' }, [
      img,
      el('span', { class: 'suit', text: t('suit')[card.suit] }),
      el('h1', { class: 'card-name', text: cardName(card) }),
      turn,
    ]),
    el('div', { class: 'lib-text' }, [
      el('section', { class: 'daily-reading' }, [
        el('h2', { text: t('picStory') }),
        el('p', { class: 'daily-text', text: pic.story }),
        el('h2', { class: 'lib-clues-title', text: t('picClues') }),
        el('dl', { class: 'lib-clues' }, pic.clues.map((c) => el('div', {}, [el('dt', { text: c.see }), el('dd', { text: c.mean })]))),
        el('p', { class: 'lib-hook' }, [el('span', { text: t('picHook') }), pic.hook]),
      ]),
      el('div', { class: 'daily-meaning' }, flashSide(t('upright'), card, 'upright')),
      el('div', { class: 'daily-meaning' }, reversed),
    ]),
  ]);
}

// Vuốt ngang: sang trái là lá sau (+1), sang phải là lá trước (-1).
// Bỏ qua vuốt từ mép màn hình (thao tác quay lại của iPhone), vuốt chéo và chạm nhiều ngón.
function swipe(node, go) {
  let start = null;
  node.addEventListener('touchstart', (e) => {
    const { clientX: x, clientY: y } = e.touches[0];
    start = e.touches.length === 1 && x > 24 && x < innerWidth - 24 ? { x, y } : null;
  }, { passive: true });
  node.addEventListener('touchend', (e) => {
    if (!start) return;
    const dx = e.changedTouches[0].clientX - start.x;
    const dy = e.changedTouches[0].clientY - start.y;
    start = null;
    if (Math.abs(dx) > 60 && Math.abs(dx) > 2 * Math.abs(dy)) go(dx < 0 ? 1 : -1);
  });
}

// ---------- Bài học ----------

const lessonPool = (suit) => (suit === ALL ? unlockedCards() : state.cards.filter((c) => c.suit === suit));

// Chỗ đang học dở của Học nghĩa ở mỗi bộ: { index, score }.
function studyOf(suit) {
  const saved = state.progress.study[suit];
  return saved && saved.index < lessonPool(suit).length ? saved : { index: 0, score: 0 };
}

function startLesson(suit) {
  const pool = lessonPool(suit);
  const mode = currentMode();
  let lesson;
  if (mode === 'mix') {
    lesson = makeMixLesson(suit, pool);
  } else if (mode === 'combo') {
    lesson = shuffle(state.combos).slice(0, QUESTIONS_PER_LESSON)
      .map((item) => makeComboQuestion(item, state.combos));
  } else if (mode === 'dir') {
    const reversed = reversedQs(pool, QUESTIONS_PER_LESSON / 2);
    lesson = shuffle([...reversed, ...pickLesson(without(pool, reversed), state.progress.srs,
      QUESTIONS_PER_LESSON - reversed.length).map((c) => makeDirectionQuestion(c, false, rivals(c, pool)))]);
  } else if (mode === 'match' && suit === ALL) {
    // Mỗi vòng một lá theo lịch ôn, ghép với 3 lá khác bộ (khi đủ bộ), nghĩa không trùng nhau.
    lesson = pickLesson(pool, state.progress.srs, MATCH_ROUNDS)
      .map((lead) => matchQ(shuffle([lead, ...distinctMates(lead, pool, MATCH_SIZE - 1)])));
  } else if (mode === 'match') {
    // Lấy cả bộ theo thứ tự lịch ôn rồi đi vòng; 4 lá liên tiếp luôn khác nhau.
    const order = pickCards(pool, state.progress.srs, pool.length, shuffle);
    lesson = Array.from({ length: MATCH_ROUNDS }, (_, r) => matchQ(
      Array.from({ length: MATCH_SIZE }, (_, i) => order[(r * MATCH_SIZE + i) % order.length])));
  } else if (mode === 'meaning' || mode === 'card') {
    const make = mode === 'meaning'
      ? (card, rev) => makeQuestion(card, rev, rivals(card, pool))
      : (card, rev) => makeReverseQuestion(card, rivals(card, pool), rev);
    const reversed = pickLesson(pool, state.progress.srsRev, REV_PER_LESSON).map((c) => make(c, true));
    lesson = shuffle([...reversed, ...pickLesson(without(pool, reversed), state.progress.srs,
      QUESTIONS_PER_LESSON - reversed.length).map((c) => make(c, false))]);
  } else if (mode === 'flash') {
    // Học nghĩa: đủ mọi lá của bộ, theo thứ tự trong bộ như Thư viện.
    lesson = pool.map((card) => ({ type: 'flash', card }));
  } else {
    lesson = pickLesson(pool, state.progress.srs, QUESTIONS_PER_LESSON).map((card) => storyQ(card, pool));
  }
  Object.assign(state, {
    suit,
    mode,
    lesson,
    ...(mode === 'flash' ? studyOf(suit) : { index: 0, score: 0 }),
    hearts: MAX_HEARTS,
    xpGained: 0,
  });
  renderQuestion();
}

// Câu chiều ngược, lá lấy theo lịch ôn riêng của chiều ngược.
const reversedQs = (pool, count) => pickLesson(pool, state.progress.srsRev, count)
  .map((c) => makeDirectionQuestion(c, true, rivals(c, pool)));
const without = (pool, questions) => pool.filter((c) => !questions.some((q) => q.card === c));

// Bài trộn: câu đầu luôn là "Chọn nghĩa" (dễ vào bài), sau đó xen kẽ ngẫu nhiên
// chọn nghĩa / chọn lá, MIX_DIR câu xuôi / ngược, MIX_MATCH vòng nối lá, MIX_STORY câu ghép chuyện
// và (nếu có) MIX_COMBO câu tổ hợp. Hai câu lớn (nối lá/tổ hợp/ghép chuyện) không đứng liền nhau khi xếp được.
function makeMixLesson(suit, pool) {
  const combos = COMBO_SUITS.includes(suit) ? shuffle(state.combos).slice(0, MIX_COMBO) : [];
  const reversed = reversedQs(pool, 1 + Math.floor(Math.random() * MIX_DIR));
  const nCards = QUESTIONS_PER_LESSON - combos.length - reversed.length;
  const cards = pickLesson(without(pool, reversed), state.progress.srs, nCards);
  const single = (card) => (Math.random() < 0.5 ? makeQuestion(card, false, rivals(card, pool))
    : makeReverseQuestion(card, rivals(card, pool)));
  const leads = cards.slice();
  const matches = leads.splice(0, MIX_MATCH)
    .map((lead) => matchQ([lead, ...distinctMates(lead, pool, MATCH_SIZE - 1)]));
  const stories = leads.splice(0, MIX_STORY).map((lead) => storyQ(lead, pool));
  const dirs = [...reversed, ...leads.splice(0, MIX_DIR - reversed.length)
    .map((c) => makeDirectionQuestion(c, false, rivals(c, pool)))];
  const singles = leads.map(single);
  const lead = singles.shift().card;
  const first = makeQuestion(lead, false, rivals(lead, pool));
  const rest = [...singles, ...dirs, ...matches, ...stories,
    ...combos.map((item) => makeComboQuestion(item, state.combos))];
  const big = (q) => q.type === 'match' || q.type === 'combo' || q.type === 'story';
  let order = shuffle(rest);
  for (let t = 0; t < 30 && order.some((q, i) => i && big(q) && big(order[i - 1])); t++) order = shuffle(rest);
  return [first, ...order];
}

function lessonTop(withHearts) {
  return el('header', { class: 'top' }, [
    el('button', { class: 'close', type: 'button', 'aria-label': t('quit'), text: '✕', onclick: quitLesson }),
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
          cardImg(opt.card, q.reversed ? 'pick reversed' : 'pick'), el('span', { text: opt.text })])
        : el('button', { class: 'option', type: 'button', text: opt.text });
    btn.addEventListener('click', () => answer(btn, opt, options));
    options.append(btn);
  });

  app.replaceChildren(
    lessonTop(true),
    ...questionHead(q, t('counter', state.index + 1, total)),
    options,
    el('footer', { class: 'feedback', id: 'feedback' }),
  );
  // Chọn lá: 2 hàng ảnh trên điện thoại, 1 hàng trên iPad nằm ngang.
  fitImages(new Set([...app.querySelectorAll('.pick')].map((img) => img.offsetTop)).size || 1);
}

// Câu hỏi dài hơn màn hình thì thu nhỏ ảnh lá cho vừa, khỏi phải kéo. rows: số hàng ảnh xếp chồng.
const MIN_IMG = 84;
function fitImages(rows) {
  const overflow = () => app.offsetHeight - parseFloat(getComputedStyle(app).minHeight);
  // Ảnh nhỏ lại thì tên lá có thể xuống thêm dòng, nên thu vài lần cho tới khi vừa.
  for (let i = 0; i < 4; i++) {
    const over = overflow();
    if (over <= 0) return;
    for (const img of app.querySelectorAll('.card-img')) {
      img.style.height = `${Math.max(MIN_IMG, img.offsetHeight - Math.ceil(over / rows))}px`;
    }
  }
  // Vẫn còn dài (đáp án nhiều chữ): thu cả chữ và khoảng cách.
  if (overflow() > 0) app.querySelector('.options').classList.add('tight');
}

// ---------- Nối lá ----------
// Chạm một ô bên trái (tên lá) và một ô bên phải (ý nghĩa), thứ tự nào cũng được: hai ô thành cặp,
// mang cùng số và màu. Chạm lại ô đã nối để gỡ và chọn lại. Chỉ chấm khi bấm "Kiểm tra":
// cặp đúng khóa lại, cặp sai được gỡ ra để nối lại; mỗi lần kiểm tra còn cặp sai mất 1 tim.

// Nhãn nhỏ cạnh tên lá đang nằm ngược.
const revTag = () => el('span', { class: 'rev-tag', text: t('revTag') });

function renderMatch(q) {
  const total = state.lesson.length;
  const missed = new Set();
  const tiles = [];
  const pairs = Array(q.cards.length).fill(null); // số cặp -> { name, meaning }
  let picked = null;

  const isRev = (card) => q.rev[q.cards.indexOf(card)];
  const makeTile = (side, card) => {
    const btn = el('button', {
      class: `tile ${side}`,
      type: 'button',
    }, side === 'name'
      ? [cardImg(card, isRev(card) ? 'tile-img reversed' : 'tile-img'),
        el('span', {}, [cardName(card), isRev(card) ? revTag() : ''])]
      : el('span', { text: meaningOf(card, isRev(card)) }));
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
  const checkBtn = el('button', { class: 'next', type: 'button', text: t('check'), onclick: check });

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
    checkBtn.textContent = left4 ? t('pairsLeft', left4) : t('check');
    if (!note.textContent) note.textContent = t('matchNote');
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
    note.textContent = t('matchWrong', wrong.length);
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
      recordCard(c, isRev(c), !missed.has(c.id));
    }
    saveProgress(p);
    const perfect = state.hearts > 0 && missed.size === 0;
    if (state.hearts > 0) {
      state.score++;
      state.xpGained += XP_PER_CORRECT;
    }
    const alive = state.hearts > 0;
    checkBtn.parentNode.remove();
    showFeedback(alive, alive ? 'dung' : 'sai', [
      el('p', { class: 'verdict', text: state.hearts <= 0
        ? t('noHearts')
        : perfect ? t('perfect', XP_PER_CORRECT) : t(state.mode === 'mix' ? 'questionDone' : 'roundDone', XP_PER_CORRECT) }),
      catLine(alive ? t('cat').right : t('cat').wrong),
    ]);
  }

  app.replaceChildren(
    lessonTop(true),
    el('p', { class: 'prompt', text: t('askMatch', t(state.mode === 'mix' ? 'counter' : 'round', state.index + 1, total)) }),
    el('div', { class: 'match' }, [left, right]),
    el('div', { class: 'match-check' }, [note, checkBtn]),
    el('footer', { class: 'feedback', id: 'feedback' }),
  );
  paint();
}

// ---------- Học nghĩa (flashcard) ----------
// Mặt trước là lá bài, lật ra là trang đọc như trong Thư viện. Học dở thì lần sau vào tiếp đúng lá đó.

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
  const face = el('button', { class: 'card-face flash-front', type: 'button', 'aria-label': t('flip') }, [
    cardImg(card, 'big'),
    el('span', { class: 'suit', text: t('suit')[card.suit] }),
    el('h1', { class: 'card-name', text: cardName(card) }),
    el('span', { class: 'flip-hint', text: t('flipHint') }),
  ]);
  const footer = el('footer', { class: 'feedback flash-rate', id: 'feedback' });

  const flip = () => {
    const page = cardPage(card, 'medium');
    page.classList.add('flash-back');
    face.replaceWith(page);
    scrollTo(0, 0);
    footer.className = 'feedback flash-rate show';
    footer.replaceChildren(el('div', { class: 'rate-buttons' }, [
      el('button', { class: 'secondary', type: 'button', text: t('forgot'), onclick: () => rateFlash(false) }),
      el('button', { class: 'next', type: 'button', text: t('remembered'), onclick: () => rateFlash(true) }),
    ]));
  };
  face.addEventListener('click', flip);

  app.replaceChildren(
    lessonTop(false),
    el('p', { class: 'prompt', text: t('askFlash', state.index + 1, total) }),
    face,
    footer,
  );
}

function rateFlash(remembered) {
  const q = state.lesson[state.index];
  const p = state.progress;
  p.srs[q.card.id] = review(p.srs[q.card.id], remembered);
  if (remembered) state.score++;
  p.study[state.suit] = { index: state.index + 1, score: state.score };
  saveProgress(p);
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
      : item.with_suits.map((s) => t('manyOf', s)).join(', ');
    return [
      el('p', { class: 'prompt', text: t('askCombo', counter) }),
      el('div', { class: 'card-face combo-face' }, [
        el('div', { class: 'combo-imgs' }, [
          ...[item.card, ...item.with_cards].map((id) => cardImg(byId(id), 'small')),
          // "Nhiều lá một bộ": xếp chồng ba lá đầu của bộ đó.
          ...item.with_suits.map((s) => el('div', { class: 'combo-stack' },
            state.cards.filter((c) => c.suit === s).slice(0, 3).map((c) => cardImg(c, 'small')))),
        ]),
        el('span', { class: 'suit', text: t('combo') }),
        comboPart(cardName(byId(item.card)), 'main'),
        el('span', { class: 'combo-plus', 'aria-hidden': 'true', text: '+' }),
        comboPart(withText),
        item.context ? el('p', { class: 'combo-context', text: item.context }) : '',
      ]),
    ];
  }
  if (q.type === 'story') {
    return [
      el('p', { class: 'prompt', text: q.theme ? t('askTheme', counter, q.theme) : t('askStory', counter) }),
      el('div', { class: 'card-face story-face' }, [
        el('p', { class: 'story-intro', text: q.spread.intro }),
        el('div', { class: 'story-cards' }, q.cards.map((c, i) => el('div', { class: 'story-card' }, [
          el('span', { class: 'story-pos', text: q.spread.positions[i] }),
          cardImg(c, q.rev?.[i] ? 'small reversed' : 'small'),
          el('span', { class: 'story-name' }, [cardName(c), q.rev?.[i] ? revTag() : '']),
        ]))),
      ]),
    ];
  }
  if (q.type === 'card') {
    return [
      el('p', { class: 'prompt', text: t('askCard', counter, q.reversed) }),
      el('h1', { class: 'card-meaning', text: meaningOf(q.card, q.reversed) }),
    ];
  }
  if (q.type === 'dir') {
    return [
      el('p', { class: 'prompt', text: t('askDir', counter, q.reversed) }),
      el('div', { class: 'card-face with-img' }, [
        cardImg(q.card, q.reversed ? 'medium reversed' : 'medium'),
        el('span', { class: 'suit', text: `${t('suit')[q.card.suit]} · ${dirLabel(q.reversed)}` }),
        el('h1', { class: 'card-name', text: cardName(q.card) }),
      ]),
    ];
  }
  return [
    el('p', { class: 'prompt', text: t('askMeaning', counter, q.reversed) }),
    el('div', { class: 'card-face with-img' }, [
      cardImg(q.card, q.reversed ? 'medium reversed' : 'medium'),
      el('span', { class: 'suit', text: `${t('suit')[q.card.suit]} · ${dirLabel(q.reversed)}` }),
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
    recordCard(q.card, q.reversed, opt.correct);
    saveProgress(p);
  }
  // Ghép chuyện: lá nào bị đặt sai nghĩa trong lời giải đã chọn thì ghi "sai", còn lại ghi "đúng".
  if (q.type === 'story') {
    q.cards.forEach((c, i) => recordCard(c, q.rev?.[i], opt.parts[i] === q.right[i]));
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

  showFeedback(opt.correct, opt.correct ? 'dung' : 'sai', [
    el('p', { class: 'verdict', text: opt.correct ? t('correct', XP_PER_CORRECT) : t('wrong') }),
    catLine(opt.correct ? t('cat').right : t('cat').wrong),
    opt.correct ? ''
      : q.type === 'story'
        ? el('p', { class: 'answer', text: t('storyWrong', q.spread.positions
          .filter((_, i) => opt.parts[i] !== q.right[i]).join(', ')) })
        : el('p', { class: 'answer', text: (opt.otherWay ? `${t('dirWrong', q.reversed)} ` : '') + t('answer', q.answer) }),
  ], q.type === 'combo' && q.item.source
    ? el('p', { class: 'combo-source', text: t('bySource', q.item.source) })
    : '');
}

function next() {
  if (state.hearts <= 0) return renderOutOfHearts();
  state.index++;
  if (state.index < state.lesson.length) renderQuestion();
  else finishLesson();
}

function quitLesson() {
  // Học nghĩa nhớ chỗ đang học nên thoát lúc nào cũng được.
  if (state.mode === 'flash') {
    scrollTo(0, 0);
    return renderHome();
  }
  if (confirm(t('quitConfirm'))) renderHome();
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
  if (isFlash) delete p.study[state.suit];
  // Trọn bộ không phải một cấp nên cũng không mở cấp.
  const unlocks = !isFlash && state.mode !== 'combo' && state.suit !== ALL;
  state.xpGained += XP_LESSON_BONUS;
  p.xp += state.xpGained;
  // Học nghĩa là tự đánh giá nên không mở cấp mới.
  const firstPass = unlocks && !p.completed.includes(state.suit);
  if (firstPass) p.completed.push(state.suit);
  const streakUp = recordLesson(p);
  saveProgress(p);

  const nextSuit = SUIT_ORDER[SUIT_ORDER.indexOf(state.suit) + 1];
  const total = state.lesson.length;
  app.replaceChildren(
    el('section', { class: 'result' }, [
      fanView(lessonCards()),
      el('h1', { text: t('lessonDone') }),
      el('p', { class: 'score', text: isFlash
        ? t('scoreFlash', state.score, total, state.xpGained)
        : state.mode === 'match'
          ? t('scoreMatch', total, state.xpGained)
          : t('scoreQuiz', state.score, total, state.xpGained) }),
      streakUp ? el('p', { class: 'streak-up', text: t('streakUp', p.streak) }) : '',
      firstPass && nextSuit
        ? el('p', { class: 'unlock', text: t('unlocked', nextSuit) })
        : '',
      catTalk('xong', catLine(t('cat').finish)),
      el('button', { class: 'next', type: 'button', text: t('backHome'), onclick: renderHome }),
      el('button', { class: 'secondary', type: 'button', text: t('again'), onclick: () => startLesson(state.suit) }),
    ]),
  );
}

function renderOutOfHearts() {
  app.replaceChildren(
    el('section', { class: 'result' }, [
      fanView(lessonCards()),
      el('h1', { text: t('outOfHearts') }),
      heartsView(0),
      el('p', { class: 'score', text: state.mode === 'match'
        ? t('failMatch', state.score)
        : t('failQuiz', state.score) }),
      catTalk('het', catLine(t('cat').hearts)),
      el('button', { class: 'next', type: 'button', text: t('retry'), onclick: () => startLesson(state.suit) }),
      el('button', { class: 'secondary', type: 'button', text: t('backHome'), onclick: renderHome }),
    ]),
  );
}

// Manifest cho xoay ngang để dùng trên iPad; điện thoại thì giữ màn dọc (chỉ có tác dụng ở nơi trình duyệt cho khóa).
if (Math.min(screen.width, screen.height) < 600) screen.orientation?.lock?.('portrait')?.catch(() => {});

// Lỗi của iOS khi mở từ icon ngoài màn hình chính: trang bị báo thấp hơn màn hình thật một khoảng bằng thanh trạng thái, nên đáy màn hình hụt nền.
// --gap là khoảng hụt đó (0 ở mọi nơi khác); style.css kéo nền và các bảng dưới đáy xuống cho kín.
function fitScreen() {
  const missing = navigator.standalone && innerHeight > innerWidth ? Math.max(screen.width, screen.height) - innerHeight : 0;
  document.documentElement.style.setProperty('--gap', `${missing > 0 && missing <= 80 ? missing : 0}px`);
}
fitScreen();
addEventListener('resize', fitScreen);

let rawData = null; // dữ liệu gốc cả hai ngôn ngữ, xem localize()
setLang(state.progress.lang);
loadData()
  .then((raw) => {
    rawData = raw;
    applyLang();
    renderHome();
  })
  .catch((err) => {
    app.replaceChildren(el('p', { class: 'error', text: err.message }));
  });
