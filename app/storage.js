// Lưu tiến độ trên máy (localStorage): tổng XP, các cấp độ đã qua,
// streak ngày, lịch ôn của từng lá (srs), lịch ôn riêng cho chiều ngược (srsRev), kiểu bài đang chọn (mode),
// các lá đã bốc theo ngày (draws: { 'YYYY-MM-DD': { id, reversed } }), ngôn ngữ (lang: 'vi' | 'en'),
// chỗ đang học dở của Học nghĩa theo bộ (study: { major: { index, score } }).

const KEY = 'tarot-progress-v1';

const DEFAULT = () => ({ xp: 0, completed: [], streak: 0, lastDay: null, srs: {}, srsRev: {}, mode: 'mix', draws: {}, study: {}, lang: 'vi' });

export function loadProgress() {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY));
    return moveOldDaily({ ...DEFAULT(), ...saved });
  } catch {
    return DEFAULT();
  }
}

// Bản v16 trở về trước chỉ nhớ một lá gần nhất ở daily: { day, id, reversed }; chuyển lá đó vào draws.
function moveOldDaily({ daily, ...progress }) {
  if (!daily) return progress;
  const { day, id, reversed } = daily;
  return { ...progress, draws: { [day]: { id, reversed }, ...progress.draws } };
}

export function saveProgress(progress) {
  try {
    localStorage.setItem(KEY, JSON.stringify(progress));
  } catch {
    // Trình duyệt chặn lưu (chế độ ẩn danh…): vẫn chơi được, chỉ không nhớ.
  }
}
