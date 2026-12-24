// Tạo câu hỏi trắc nghiệm 4 đáp án.
// - Kiểu 'meaning' (xuôi): cho tên lá, chọn ý nghĩa đúng.
// - Kiểu 'card' (ngược): cho ý nghĩa, chọn lá đúng; 3 lá sai lấy cùng bộ.
// - Kiểu 'dir' (xuôi / ngược): cho lá đứng thẳng hoặc lộn ngược, chọn nghĩa đúng chiều đó.
// - Kiểu 'story' (ghép chuyện 3 lá) ở cuối file.

import { cardName } from './data.js';

export function shuffle(arr) {
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

// reversed: hỏi nghĩa chiều ngược; 3 đáp án sai cũng là nghĩa ngược, của lá khác cùng bộ.
export function makeQuestion(card, reversed = false, pool = []) {
  if (reversed) {
    const answer = meaningOf(card, true);
    const options = shuffle([
      { text: answer, correct: true },
      ...reversedMates(card, pool).slice(0, 3).map((c) => ({ text: meaningOf(c, true), correct: false })),
    ]);
    return { type: 'meaning', card, reversed, options, answer };
  }
  // Bài Trọn bộ (pool có nhiều bộ): đáp án sai lấy từ pool; bài một bộ: dùng distractors soạn sẵn.
  const wrong = pool.some((c) => c.suit !== card.suit)
    ? shuffle(pool).filter((c) => c.id !== card.id && !sameWords(c, false, card, false)).map((c) => c.meaning_short)
    : card.distractors;
  const options = shuffle([
    { text: card.meaning_short, correct: true },
    ...wrong.slice(0, 3).map((text) => ({ text, correct: false })),
  ]);
  return { type: 'meaning', card, options, answer: card.meaning_short };
}

// pool: các lá được dùng làm đáp án sai (gồm cả chính nó): cùng bộ, hoặc xem rivals() trong main.js.
// reversed: cho nghĩa chiều ngược, cả 4 lá đều hiện lộn ngược.
export function makeReverseQuestion(card, pool, reversed = false) {
  const others = reversed ? reversedMates(card, pool)
    : shuffle(pool.filter((c) => c.id !== card.id && !sameWords(c, false, card, false)));
  const options = shuffle([
    { text: cardName(card), card, correct: true },
    ...others.slice(0, 3).map((c) => ({ text: cardName(c), card: c, correct: false })),
  ]);
  return { type: 'card', card, reversed, options, answer: cardName(card) };
}

// Lá có nghĩa hai chiều quá gần nhau (theo sách): không đặt hai chiều cạnh nhau trong đáp án.
const SAME_BOTH_WAYS = ['eight-of-cups', 'nine-of-swords'];

// Từ khóa để so trùng: "Sự cô đơn" và "cô đơn" là một.
const wordKey = (w) => w.toLowerCase().replace(/^(sự|nỗi) /, '');
const shareWord = (a, b) => a.some((w) => b.some((v) => wordKey(v) === wordKey(w)));
const joinWords = (words) => words
  .map((w, i) => (i ? w[0].toLowerCase() : w[0].toUpperCase()) + w.slice(1)).join(', ');

// Từ khóa của một lá theo chiều, bỏ những từ có ở cả hai chiều (như "băn khoăn" ở Two of Swords).
function dirWords(card, reversed) {
  const up = card.meaning_short.split(', ');
  const [mine, other] = reversed ? [card.keywords_reversed, up] : [up, card.keywords_reversed];
  return mine.filter((w) => !shareWord([w], other));
}

// Nghĩa ngắn của lá theo chiều.
export function meaningOf(card, reversed) {
  return reversed ? joinWords(dirWords(card, true)) : card.meaning_short;
}

const wordsOf = (card, reversed) => (reversed ? dirWords(card, true) : card.meaning_short.split(', '));

// Hai lá (mỗi lá một chiều) có từ khóa trùng nhau: không đặt cạnh nhau trong câu nối lá, ghép chuyện.
export const sameWords = (a, aRev, b, bRev) => shareWord(wordsOf(a, aRev), wordsOf(b, bRev));

// Nghĩa ngược quá dài (như Ten of Cups) làm tràn ô hẹp của nối lá, ghép chuyện: hai kiểu này không lật các lá đó.
const MAX_NARROW = 66;
export const fitsNarrow = (card) => meaningOf(card, true).length <= MAX_NARROW;

// Các lá khác cùng bộ, nghĩa ngược không trùng từ nào với nghĩa ngược của `card`.
const reversedMates = (card, pool) => shuffle(pool)
  .filter((c) => c.id !== card.id && !sameWords(c, true, card, true));

// Câu "Xuôi / Ngược": đáp án sai gồm nghĩa chiều kia của chính lá này,
// một nghĩa xuôi và một nghĩa ngược của hai lá khác cùng bộ (không trùng từ nào với đáp án đúng).
export function makeDirectionQuestion(card, reversed, pool) {
  const right = dirWords(card, reversed);
  const wrong = [];
  const used = new Set([card.id]);
  const addOther = (rev) => {
    const c = shuffle(pool).find((x) => !used.has(x.id) && !shareWord(dirWords(x, rev), right));
    if (!c) return;
    used.add(c.id);
    wrong.push({ text: joinWords(dirWords(c, rev)), correct: false });
  };
  if (SAME_BOTH_WAYS.includes(card.id)) addOther(!reversed);
  else wrong.push({ text: joinWords(dirWords(card, !reversed)), correct: false, otherWay: true });
  addOther(true);
  addOther(false);
  const answer = joinWords(right);
  return { type: 'dir', card, reversed, options: shuffle([{ text: answer, correct: true }, ...wrong]), answer };
}

// Câu tổ hợp: cho 2-3 lá (hoặc lá + nhiều lá một bộ), chọn ý nghĩa khi đi cạnh nhau.
// Đáp án sai lấy từ các tổ hợp khác, bỏ những câu cùng bộ lá (như Fool+Magician và Magician+Fool)
// để không có hai đáp án cùng đúng.
function comboKey(q) {
  return [q.card, ...q.with_cards, ...q.with_suits].sort().join('|');
}

export function makeComboQuestion(item, all) {
  const others = shuffle(all.filter((o) => comboKey(o) !== comboKey(item) && o.answer !== item.answer));
  const options = shuffle([
    { text: item.answer, correct: true },
    ...others.slice(0, 3).map((o) => ({ text: o.answer, correct: false })),
  ]);
  return { type: 'combo', item, options, answer: item.answer };
}

// Cách trải (spread) lấy từ i18n.js: chỉ là vị trí, không thêm ý nghĩa ngoài sách.
// Câu "Ghép chuyện": 3 lá ở 3 vị trí, chọn lời giải ghép đúng nghĩa của từng lá.
// rev[i]: lá thứ i nằm ngược. Lá ngược có thêm đáp án nhiễu là nghĩa xuôi của chính nó.
// Nghĩa thay vào lấy từ lá khác trong pool (ưu tiên cùng bộ hoặc cùng số), cùng chiều, không trùng từ khóa với nghĩa đúng của lá nào trong câu.
export function makeStoryQuestion(cards, spread, rev, pool) {
  const right = cards.map((c, i) => meaningOf(c, rev[i]));
  const clear = (words) => !cards.some((c, i) => shareWord(words, wordsOf(c, rev[i])));
  const mates = pool.filter((c) => !cards.includes(c));
  const decoys = cards.map((c, i) => {
    const others = shuffle(mates.filter((x) => (!rev[i] || fitsNarrow(x)) && clear(wordsOf(x, rev[i]))))
      .sort((a, b) => akin(b, c) - akin(a, c))
      .map((x) => meaningOf(x, rev[i]));
    const own = rev[i] && !SAME_BOTH_WAYS.includes(c.id) ? dirWords(c, false) : [];
    return own.length && clear(own) ? [joinWords(own), ...others] : others;
  });
  return { ...storyFrom(cards, spread, right, decoys), rev };
}

// Lá cùng bộ hoặc cùng số: đáp án sai khó hơn lá bất kỳ.
const akin = (a, b) => Number(a.suit === b.suit || a.number === b.number);

// Hai nghĩa chủ đề chung một nhóm (groups) là na ná nhau: không cho vào cùng một câu.
export const nearTheme = (a, b) => a.groups.some((g) => b.groups.includes(g));

// Ghép chuyện theo chủ đề (tình yêu, công việc): như trên nhưng dùng nghĩa theo chủ đề.
// meanings: { <id lá>: { text, groups } }; pool: các lá cùng bộ có nghĩa theo chủ đề.
export function makeThemeStoryQuestion(cards, spread, theme, meanings, pool) {
  const mine = cards.map((c) => meanings[c.id]);
  // Nghĩa thay vào phải khác nhóm với cả 3 lá, để không có đáp án thứ hai cũng đúng.
  const far = (list) => shuffle(list.filter((m) => !mine.some((x) => nearTheme(x, m)))).map((m) => m.text);
  // Ưu tiên cùng bộ; bộ Cốc chỉ có 4 lá có nghĩa chủ đề nên phải mượn thêm của bộ khác.
  const others = [...new Set([...far(pool.map((c) => meanings[c.id])), ...far(Object.values(meanings))])];
  const q = storyFrom(cards, spread, mine.map((m) => m.text), cards.map(() => others));
  return { ...q, theme };
}

// right: nghĩa đúng của từng lá; decoys[i]: các nghĩa sai có thể thay cho lá thứ i, xếp theo thứ tự ưu tiên.
// Mỗi lá luôn có ít nhất 2 nghĩa khác nhau trong 4 đáp án, và nghĩa đúng không bao giờ xuất hiện nhiều hơn
// mọi nghĩa sai trong cột, để không đoán được bằng cách đếm hay chỉ nhớ một lá.
function storyFrom(cards, spread, right, decoys) {
  const used = new Set(right);
  const alt = []; // một nghĩa thay vào cho mỗi lá, không trùng nhau
  for (const i of shuffle([0, 1, 2])) {
    alt[i] = decoys[i].find((d) => !used.has(d));
    used.add(alt[i]);
  }
  const [i, j, k] = shuffle([0, 1, 2]);
  const make = (changes) => Object.assign(right.slice(), changes);
  const wrong = Math.random() < 0.5
    // Đổi chỗ nghĩa hai lá i, j; hai đáp án còn lại thay nghĩa lá j và k.
    ? [
      make({ [i]: right[j], [j]: right[i] }),
      make({ [i]: right[j], [j]: alt[j], [k]: alt[k] }),
      make({ [j]: alt[j], [k]: alt[k] }),
    ]
    // Mỗi đáp án sai chỉ đúng một lá.
    : [
      make({ [j]: alt[j], [k]: alt[k] }),
      make({ [i]: alt[i], [k]: alt[k] }),
      make({ [i]: alt[i], [j]: alt[j] }),
    ];
  const text = (parts) => parts.map((m, n) => `${spread.positions[n]}: ${m}`).join('\n');
  const options = shuffle([
    { text: text(right), parts: right, correct: true },
    ...wrong.map((p) => ({ text: text(p), parts: p, correct: false })),
  ]);
  return { type: 'story', cards, spread, right, options, answer: text(right) };
}
