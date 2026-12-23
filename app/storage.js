// Lưu tiến độ trên máy (localStorage): tổng XP, các cấp độ đã qua,
// streak ngày, lịch ôn của từng lá (srs), lịch ôn riêng cho chiều ngược (srsRev), kiểu bài đang chọn (mode),
// lá bài hôm nay (daily: { day, id, reversed }), ngôn ngữ (lang: 'vi' | 'en').

const KEY = 'tarot-progress-v1';

const DEFAULT = () => ({ xp: 0, completed: [], streak: 0, lastDay: null, srs: {}, srsRev: {}, mode: 'mix', daily: null, lang: 'vi' });

export function loadProgress() {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY));
    return { ...DEFAULT(), ...saved };
  } catch {
    return DEFAULT();
  }
}

export function saveProgress(progress) {
  try {
    localStorage.setItem(KEY, JSON.stringify(progress));
  } catch {
    // Trình duyệt chặn lưu (chế độ ẩn danh…): vẫn chơi được, chỉ không nhớ.
  }
}
