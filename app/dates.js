// Ngày theo giờ địa phương, dạng "YYYY-MM-DD" (so sánh chuỗi được).

export function dayKey(date = new Date()) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

// Ngày viết cho người đọc, ví dụ "Thứ Ba, 22 tháng 12"; khác năm nay thì ghi thêm năm.
export function dayLabel(key, lang) {
  const [y, m, d] = key.split('-').map(Number);
  const text = new Date(y, m - 1, d).toLocaleDateString(lang === 'vi' ? 'vi-VN' : 'en-GB', {
    weekday: 'long', day: 'numeric', month: 'long', ...(y !== new Date().getFullYear() && { year: 'numeric' }),
  });
  return text[0].toUpperCase() + text.slice(1);
}

export function addDays(key, n) {
  const [y, m, d] = key.split('-').map(Number);
  return dayKey(new Date(y, m - 1, d + n));
}
