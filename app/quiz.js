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

export function makeQuestion(card) {
  const options = shuffle([
    { text: card.meaning_short, correct: true },
    ...card.distractors.slice(0, 3).map((text) => ({ text, correct: false })),
  ]);
  return { type: 'meaning', card, options, answer: card.meaning_short };
}

// pool: các lá cùng bộ với `card` (gồm cả chính nó).
export function makeReverseQuestion(card, pool) {
  const others = shuffle(pool.filter((c) => c.id !== card.id && c.meaning_short !== card.meaning_short));
  const options = shuffle([
    { text: cardName(card), card, correct: true },
    ...others.slice(0, 3).map((c) => ({ text: cardName(c), card: c, correct: false })),
  ]);
  return { type: 'card', card, options, answer: cardName(card) };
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
// Câu "Ghép chuyện": 3 lá ở 3 vị trí, chọn lời giải ghép đúng nghĩa (xuôi) của từng lá.
// Đáp án sai: đổi chỗ nghĩa của hai lá, hoặc thay nghĩa một lá bằng một đáp án nhiễu của nó.
export function makeStoryQuestion(cards, spread) {
  const right = cards.map((c) => c.meaning_short);
  const key = (parts) => parts.join('|');
  const swaps = [[0, 1], [0, 2], [1, 2]].map(([i, j]) => {
    const p = right.slice();
    [p[i], p[j]] = [p[j], p[i]];
    return p;
  });
  const replaces = cards.flatMap((c, i) => c.distractors.slice(0, 3).map((d) => {
    const p = right.slice();
    p[i] = d;
    return p;
  }));
  // Ít nhất một đáp án đổi chỗ (học cách đặt lá đúng vị trí), còn lại ngẫu nhiên.
  const seen = new Set([key(right)]);
  const wrong = [];
  for (const p of [...shuffle(swaps).slice(0, 1), ...shuffle([...swaps, ...replaces])]) {
    if (wrong.length === 3) break;
    if (seen.has(key(p))) continue;
    seen.add(key(p));
    wrong.push(p);
  }
  const text = (parts) => parts.map((m, i) => `${spread.positions[i]}: ${m}`).join('\n');
  const options = shuffle([
    { text: text(right), parts: right, correct: true },
    ...wrong.map((p) => ({ text: text(p), parts: p, correct: false })),
  ]);
  return { type: 'story', cards, spread, options, answer: text(right) };
}
