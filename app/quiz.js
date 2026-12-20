// Tạo câu hỏi trắc nghiệm 4 đáp án.
// - Kiểu 'meaning' (xuôi): cho tên lá, chọn ý nghĩa đúng.
// - Kiểu 'card' (ngược): cho ý nghĩa, chọn lá đúng; 3 lá sai lấy cùng bộ.
// - Kiểu 'odd' (tìm lá khác) và 'story' (ghép chuyện 3 lá) ở cuối file.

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
    { text: cardName(card), correct: true },
    ...others.slice(0, 3).map((c) => ({ text: cardName(c), correct: false })),
  ]);
  return { type: 'card', card, options, answer: cardName(card) };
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

// Câu "Tìm lá khác": 3 ý nghĩa cùng bộ với `lead` + 1 ý nghĩa của lá bộ khác, chọn ý nghĩa lạc nhóm.
// Lá lạc nhóm: ở cấp Ẩn phụ lấy từ bộ Ẩn phụ khác (để so cảm xúc / hành động / lý trí / vật chất);
// ở cấp Ẩn chính lấy một lá Ẩn phụ bất kỳ.
export function makeOddQuestion(lead, pool, allCards) {
  const used = new Set([lead.meaning_short]);
  const mates = shuffle(pool.filter((c) => c.id !== lead.id)).filter((c) => {
    if (used.has(c.meaning_short)) return false;
    used.add(c.meaning_short);
    return true;
  }).slice(0, 2);
  const odd = shuffle(allCards.filter((c) => c.suit !== lead.suit && c.suit !== 'major'
    && !used.has(c.meaning_short)))[0];
  const options = shuffle([
    ...[lead, ...mates].map((c) => ({ text: c.meaning_short, card: c, correct: false })),
    { text: odd.meaning_short, card: odd, correct: true },
  ]);
  return { type: 'odd', group: [lead, ...mates], odd, options, answer: odd.meaning_short };
}

// Các cách trải 3 lá (chỉ là vị trí, không thêm ý nghĩa ngoài sách).
export const SPREADS = [
  { intro: 'Bạn rút 3 lá để nhìn lại con đường của mình.', positions: ['Quá khứ', 'Hiện tại', 'Tương lai'] },
  { intro: 'Bạn đang băn khoăn về một việc và rút 3 lá.', positions: ['Tình huống', 'Trở ngại', 'Lời khuyên'] },
  { intro: 'Bạn hỏi về một mối quan hệ và rút 3 lá.', positions: ['Bạn', 'Người kia', 'Mối quan hệ'] },
];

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
