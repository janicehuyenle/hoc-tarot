// Đọc dữ liệu lá bài từ data/cards.json (nguồn duy nhất) và bản dịch tiếng Anh data/*_en.json.

import { getLang, t } from './i18n.js';

async function loadJson(url) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(t('loadError', url, res.status));
  return res.json();
}

// Đọc cả hai ngôn ngữ một lần; đổi ngôn ngữ thì gọi localize() lại, không tải thêm.
export async function loadData() {
  const [cards, cardsEn, questions, combos, combosEn, themes, daily, quotes, pictures] = await Promise.all([
    'data/cards.json', 'data/cards_en.json',
    'data/combo_questions.json', 'data/combos.json', 'data/combos_en.json',
    'data/themes.json', 'data/daily.json', 'data/quotes.json', 'data/pictures.json',
  ].map(loadJson));
  return { cards, cardsEn, questions, combos, combosEn, themes, daily, quotes, pictures };
}

// Trả { cards, combos, themes, daily, pictures } theo ngôn ngữ đang chọn.
// themes: { love | work: { <id lá>: { text, groups } } }, nghĩa xuôi theo chủ đề (40 lá, soạn tay từ data/theme_texts.json).
// daily: { <id lá>: { upright | reversed: { text, ask }, quote: { text, source } } }, lời diễn giải và danh ngôn của Lá bài hôm nay.
// pictures: { <id lá>: { story, clues: [{ see, mean }], reversed, hook } }, phần đọc tranh của Thư viện.
// combos: câu hỏi tổ hợp (soạn tay, rút gọn từ data/combos.json) kèm đoạn gốc để giải thích.
export function localize(raw) {
  const en = getLang() === 'en';
  return {
    cards: en ? raw.cards.map((c) => cardEn(c, raw)) : raw.cards,
    combos: raw.questions.map((q, i) => {
      const matches = raw.combos[q.combo]?.card === q.card;
      const texts = en ? raw.combosEn.combos : raw.combos.map((c) => c.text);
      return { ...q, ...(en ? raw.combosEn.questions[i] : {}), source: matches ? texts[q.combo] : '' };
    }),
    themes: Object.fromEntries(Object.entries(raw.themes).map(([theme, byCard]) => [theme,
      Object.fromEntries(Object.entries(byCard).map(([id, m]) => [id, { text: en ? m.en : m.vi, groups: m.groups }]))])),
    daily: Object.fromEntries(Object.entries(raw.daily).map(([id, d]) => {
      const lang = getLang();
      const q = raw.quotes[id];
      return [id, { upright: d.upright[lang], reversed: d.reversed[lang], quote: { text: q[lang], source: q[`source_${lang}`] } }];
    })),
    pictures: Object.fromEntries(Object.entries(raw.pictures).map(([id, p]) => [id, p[getLang()]])),
  };
}

// Lá chưa dịch thì giữ tiếng Việt. Đáp án sai là meaning_short của lá khác cùng bộ, nên lấy bản dịch của lá đó.
function cardEn(card, raw) {
  const tr = raw.cardsEn[card.id];
  if (!tr) return card;
  const distractors = card.distractors.map((text) => {
    const from = raw.cards.find((c) => c.suit === card.suit && c.meaning_short === text);
    return raw.cardsEn[from?.id]?.meaning_short ?? text;
  });
  return { ...card, ...tr, distractors };
}

// Bản Việt: "Tên tiếng Anh (Tên tiếng Việt)". Bản Anh: chỉ tên tiếng Anh.
export function cardName(card) {
  return card.name_vi && getLang() === 'vi' ? `${card.name_en} (${card.name_vi})` : card.name_en;
}

export const SUIT_ORDER = ['major', 'cups', 'wands', 'swords', 'pentacles'];

// Ảnh lá bài: images/cards/<id>.jpg (tải bằng scripts/tai_anh.py).
export function cardImage(card) {
  return `images/cards/${card.id}.jpg`;
}
