// Đọc dữ liệu lá bài từ data/cards.json (nguồn duy nhất).

export async function loadCards() {
  const res = await fetch('data/cards.json');
  if (!res.ok) throw new Error(`Không tải được cards.json (${res.status})`);
  return res.json();
}

// Tên lá luôn hiển thị "Tên tiếng Anh (Tên tiếng Việt)".
export function cardName(card) {
  return card.name_vi ? `${card.name_en} (${card.name_vi})` : card.name_en;
}

export const SUIT_ORDER = ['major', 'cups', 'wands', 'swords', 'pentacles'];

export const SUIT_LABEL = {
  major: 'Ẩn chính',
  cups: 'Cốc',
  wands: 'Gậy',
  swords: 'Kiếm',
  pentacles: 'Tiền',
};

// Câu hỏi tổ hợp (soạn tay, rút gọn từ data/combos.json) kèm đoạn gốc để giải thích.
export async function loadCombos() {
  const [qs, combos] = await Promise.all(
    ['data/combo_questions.json', 'data/combos.json'].map(async (url) => {
      const res = await fetch(url);
      if (!res.ok) throw new Error(`Không tải được ${url} (${res.status})`);
      return res.json();
    }));
  return qs.map((q) => ({ ...q, source: combos[q.combo]?.card === q.card ? combos[q.combo].text : '' }));
}

// Ảnh lá bài: images/cards/<id>.jpg (tải bằng scripts/tai_anh.py).
export function cardImage(card) {
  return `images/cards/${card.id}.jpg`;
}
