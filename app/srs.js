// Lặp lại ngắt quãng kiểu hộp Leitner.
// Mỗi lá đã gặp có { box, due }: trả lời đúng thì lên hộp và giãn lịch ôn,
// trả lời sai thì về hộp 0 và ôn lại ngay trong ngày.

import { dayKey, addDays } from './dates.js';

// Số ngày chờ tới lần ôn sau, theo hộp sau khi trả lời đúng.
const INTERVALS = [0, 1, 3, 7, 14, 30];
export const MAX_BOX = INTERVALS.length - 1;

export function review(entry, correct, today = dayKey()) {
  const box = correct ? Math.min((entry?.box ?? 0) + 1, MAX_BOX) : 0;
  return { box, due: addDays(today, INTERVALS[box]) };
}

export function isDue(entry, today = dayKey()) {
  return !!entry && entry.due <= today;
}

// Chọn lá cho một bài: lá đến hạn ôn (quá hạn lâu, hộp thấp trước),
// rồi lá chưa học, rồi lá sắp đến hạn. Thứ tự trong cùng nhóm được xáo.
export function pickCards(pool, srs, count, shuffle, today = dayKey()) {
  const due = [], fresh = [], later = [];
  for (const c of shuffle(pool)) {
    const e = srs[c.id];
    if (!e) fresh.push(c);
    else if (isDue(e, today)) due.push(c);
    else later.push(c);
  }
  const byUrgency = (a, b) =>
    srs[a.id].due.localeCompare(srs[b.id].due) || srs[a.id].box - srs[b.id].box;
  due.sort(byUrgency);
  later.sort(byUrgency);
  return shuffle([...due, ...fresh, ...later].slice(0, count));
}

export function suitStats(pool, srs, today = dayKey()) {
  let learned = 0, due = 0;
  for (const c of pool) {
    const e = srs[c.id];
    if (!e) continue;
    learned++;
    if (isDue(e, today)) due++;
  }
  return { learned, due };
}
