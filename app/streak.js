// Streak ngày: số ngày liên tiếp có hoàn thành ít nhất một bài.

import { dayKey, addDays } from './dates.js';

// Streak đang hiển thị: mất nếu bỏ qua trọn một ngày.
export function currentStreak(p, today = dayKey()) {
  if (!p.lastDay) return 0;
  return p.lastDay === today || p.lastDay === addDays(today, -1) ? p.streak : 0;
}

// Ghi nhận hoàn thành bài hôm nay. Trả về true nếu streak vừa tăng.
export function recordLesson(p, today = dayKey()) {
  if (p.lastDay === today) return false;
  p.streak = p.lastDay === addDays(today, -1) ? p.streak + 1 : 1;
  p.lastDay = today;
  return true;
}
