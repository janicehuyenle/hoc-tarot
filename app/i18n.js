// Ngôn ngữ giao diện: 'vi' (mặc định) hoặc 'en'. Mọi chữ hiện trên màn hình nằm ở đây.
// t('khóa', ...tham số): giá trị là chuỗi, đối tượng hoặc hàm nhận tham số.
// Thêm khóa mới thì phải thêm ở cả hai ngôn ngữ.

export const LANGS = ['vi', 'en'];

const n = (count, one, many = `${one}s`) => `${count} ${count === 1 ? one : many}`;
const cap = (s) => s[0].toUpperCase() + s.slice(1);

const SUIT_VI = { major: 'Ẩn chính', cups: 'Cốc', wands: 'Gậy', swords: 'Kiếm', pentacles: 'Tiền' };
const SUIT_EN = { major: 'Major', cups: 'Cups', wands: 'Wands', swords: 'Swords', pentacles: 'Pentacles' };

const STR = {
  vi: {
    loadError: (url, status) => `Không tải được ${url} (${status})`,
    switchLang: 'Ngôn ngữ: Tiếng Việt. Chạm để đổi sang tiếng Anh',
    suit: SUIT_VI,
    modeLabel: {
      mix: 'Tổng hợp', meaning: 'Chọn nghĩa', card: 'Chọn lá', dir: 'Xuôi / Ngược', match: 'Nối lá',
      story: 'Ghép chuyện', flash: 'Lật thẻ', combo: 'Tổ hợp',
    },
    modeHint: {
      mix: 'Mỗi bài gồm nhiều kiểu: chọn nghĩa, chọn lá, xuôi / ngược, nối lá, ghép chuyện (và tổ hợp ở Ẩn chính).',
      meaning: 'Cho lá xuôi hoặc ngược, chọn ý nghĩa đúng.',
      card: 'Cho ý nghĩa chiều xuôi hoặc ngược, chọn lá đúng.',
      dir: 'Lá đứng thẳng hay lộn ngược? Chọn nghĩa đúng với chiều của lá.',
      match: 'Nối 4 lá (có lá ngược) với 4 ý nghĩa rồi bấm Kiểm tra. Còn cặp sai thì mất 1 tim.',
      story: 'Rút 3 lá, có thể có lá ngược, rồi chọn lời giải ghép đúng nghĩa từng lá.',
      flash: 'Lật thẻ xem từ khóa và nghĩa, rồi tự đánh giá. Không mất tim, không mở bộ mới.',
      combo: 'Chọn ý nghĩa khi 2-3 lá đi cạnh nhau. Chỉ có ở Ẩn chính, không mở bộ mới.',
    },
    hearts: (k) => `${k} tim`,
    // Màn chính
    noCombo: 'Sách chưa có tổ hợp cho cấp này',
    metaLocked: (k) => `${k} lá · Đang khóa`,
    metaCombo: (k) => `${k} câu tổ hợp`,
    metaNew: (k) => `${k} lá · Bắt đầu`,
    metaLearned: (a, b, due) => `Đã học ${a}/${b} lá` + (due ? ` · ${due} lá cần ôn` : ''),
    shortNone: 'Chưa có',
    shortLocked: 'Khóa',
    shortCombo: (k) => `${k} câu`,
    shortDue: (k) => `Ôn ${k} lá`,
    shortLearned: (a, b) => `${a}/${b} lá`,
    streakTitle: 'Số ngày học liên tiếp',
    streakDays: (k) => `🔥 ${k} ngày`,
    chooseSuit: 'Chọn bộ bài để bắt đầu',
    unlockNote: 'Xong một bài của bộ này để mở bộ tiếp theo.',
    modeGroup: 'Kiểu bài',
    close: 'Đóng',
    // Lời của mèo Nyx (nữ thần Đêm): chỉ chào, khen, động viên, nhắc học; không nói thêm nghĩa lá bài.
    cat: {
      // Mỗi lần mở app chọn một câu chào, nối với một câu ở ready, due, streak hoặc studied.
      hello: (h) => h < 11 ? ['Meo! Chào buổi sáng!', 'Dậy rồi à? Nyx mừng quá!', 'Sáng rồi, Nyx vươn vai cái nào!']
        : h < 13 ? ['Meo! Chào buổi trưa!', 'Trưa rồi, Nyx chờ bạn mãi!']
          : h < 18 ? ['Meo! Chào buổi chiều!', 'A, bạn đây rồi! Nyx nhớ bạn ghê!']
            : ['Meo! Chào buổi tối!', 'Trăng lên rồi, Nyx tỉnh như sáo!', 'A, bạn đây rồi! Nyx nhớ bạn ghê!'],
      ready: ['Bộ bài xáo xong rồi, chơi thôi!', 'Hôm nay mình làm phép gì nào?', 'Đoán xem lá nào sẽ ra đầu tiên?'],
      due: ['Mấy lá bài cũ nhớ bạn lắm đấy!', 'Có lá bài đang vẫy tay gọi bạn kìa!', 'Mình ôn bài cũ cho phép thêm mạnh nhé!'],
      streak: (k) => [`Chuỗi ${k} ngày đang cháy rực, giữ lửa nhé!`, `Thêm một bài để chuỗi ${k} ngày dài thêm nào!`],
      studied: ['Hôm nay bạn học rồi, đập tay cái nào!', 'Học xong rồi mà vẫn ghé, Nyx thích lắm!'],
      right: ['Cây gậy vừa nảy thêm một chồi.', 'Nyx biết là bạn nhớ mà.', 'Các vì sao gật đầu với bạn.', 'Meo! Chuẩn rồi.', 'Bạn đọc bài mát tay đấy.'],
      wrong: ['Không sao, lần sau bạn sẽ nhận ra ngay.', 'Nyx cũng từng nhầm chỗ này.', 'Hít một hơi, mình đi tiếp nhé.', 'Nhầm một lần, nhớ lâu hơn.'],
      finish: ['Nữ hoàng cho mình mượn vương miện để mừng bạn đấy.', 'Thêm một trang sách phép đã xong.', 'Hôm nay phép của bạn mạnh lên rồi.'],
      hearts: ['Nghỉ một chút rồi mình thử lại nhé.', 'Nyx chợp mắt một lát, bạn sẵn sàng thì gọi nhé.'],
    },
    // Lá bài hôm nay
    upright: 'Chiều xuôi',
    reversed: 'Chiều ngược',
    revTag: 'Ngược',
    daily: 'Lá bài hôm nay',
    dailySub: 'Bốc một lá, xem năng lượng của ngày',
    backHome: 'Về màn chính',
    deckLabel: (k) => `Bộ bài ${k} lá úp, chạm để rút một lá`,
    deckHint: 'Chạm vào một lá bất kỳ',
    dailyPrompt: 'Hít một hơi, nghĩ về ngày hôm nay rồi rút một lá.',
    dailyOnce: 'Mỗi ngày rút một lá.',
    dailyEnergy: 'Năng lượng của ngày hôm nay',
    dailyTomorrow: 'Ngày mai quay lại để rút lá mới nhé.',
    journal: 'Nhật ký',
    journalTitle: 'Nhật ký lá bài',
    journalEmpty: 'Chưa có lá nào từ những ngày trước. Lá bạn rút hôm nay sẽ nằm ở đây từ ngày mai.',
    journalEnergy: 'Năng lượng của ngày',
    back: 'Quay lại',
    // Bài học
    quit: 'Thoát bài học',
    quitConfirm: 'Thoát bài học? Bài này sẽ không được tính XP.',
    counter: (i, total) => `Câu ${i}/${total}`,
    round: (i, total) => `Vòng ${i}/${total}`,
    check: 'Kiểm tra',
    pairsLeft: (k) => `Còn ${k} cặp chưa nối`,
    matchNote: 'Muốn đổi? Chạm lại ô đã nối để chọn lại.',
    matchWrong: (k) => `${k} cặp chưa đúng, mất 1 tim. Nối lại các ô chưa có dấu ✓ nhé.`,
    noHearts: 'Hết tim',
    perfect: (xp) => `Hoàn hảo! +${xp} XP`,
    questionDone: (xp) => `Xong câu này · +${xp} XP`,
    roundDone: (xp) => `Xong vòng này · +${xp} XP`,
    next: 'Tiếp tục',
    askMatch: (c) => `${c}: nối mỗi lá với ý nghĩa đúng chiều của nó.`,
    askCombo: (c) => `${c}: các lá này đi cạnh nhau nói lên điều gì?`,
    askStory: (c) => `${c}: ghép đúng nghĩa từng lá, để ý chiều của lá`,
    askTheme: (c, theme) => `${c}: ghép nghĩa về ${theme === 'love' ? 'tình yêu' : 'công việc'} (chiều xuôi)`,
    askCard: (c, reversed) => `${c}: lá nào mang ý nghĩa này (chiều ${reversed ? 'ngược' : 'xuôi'})?`,
    askMeaning: (c, reversed) => `${c}: lá bài này mang ý nghĩa gì (chiều ${reversed ? 'ngược' : 'xuôi'})?`,
    askDir: (c, reversed) => `${c}: lá bài này mang ý nghĩa gì ở chiều ${reversed ? 'ngược' : 'xuôi'}?`,
    askFlash: (i, total) => `Thẻ ${i}/${total}: nhớ lại từ khóa và ý nghĩa của lá này.`,
    flip: 'Lật thẻ',
    flipHint: 'Chạm để lật thẻ',
    forgot: 'Chưa nhớ',
    remembered: 'Đã nhớ',
    manyOf: (s) => `nhiều lá ${SUIT_VI[s]} (${cap(s)})`,
    combo: 'Tổ hợp',
    correct: (xp) => `Chính xác! +${xp} XP`,
    wrong: 'Chưa đúng',
    storyWrong: (where) => `Ghép sai ở: ${where}. Đáp án đúng tô xanh ở trên.`,
    dirWrong: (reversed) => `Bạn chọn nghĩa chiều ${reversed ? 'xuôi' : 'ngược'} của lá này.`,
    answer: (a) => `Đáp án: ${a}`,
    bySource: (s) => `Theo sách: ${s}`,
    spreads: [
      { intro: 'Bạn rút 3 lá để nhìn lại con đường của mình.', positions: ['Quá khứ', 'Hiện tại', 'Tương lai'] },
      { intro: 'Bạn đang băn khoăn về một việc và rút 3 lá.', positions: ['Tình huống', 'Trở ngại', 'Lời khuyên'] },
      { intro: 'Bạn hỏi về một mối quan hệ và rút 3 lá.', positions: ['Bạn', 'Người kia', 'Mối quan hệ'] },
    ],
    // Tình huống cho Ghép chuyện theo chủ đề: chỉ là câu hỏi và vị trí, nghĩa lấy từ data/themes.json.
    themeSpreads: {
      love: [
        { intro: 'Chuyện tình cảm này rồi sẽ đi về đâu?', positions: ['Quá khứ', 'Hiện tại', 'Tương lai'] },
        { intro: 'Hai người vừa giận nhau, bạn rút 3 lá.', positions: ['Trước đây', 'Lúc này', 'Sắp tới'] },
      ],
      work: [
        { intro: 'Công việc của bạn đang đi về đâu?', positions: ['Quá khứ', 'Hiện tại', 'Tương lai'] },
        { intro: 'Bạn đang tính đổi việc và rút 3 lá.', positions: ['Trước đây', 'Lúc này', 'Sắp tới'] },
      ],
    },
    // Kết quả
    lessonDone: 'Hoàn thành bài học!',
    scoreFlash: (a, b, xp) => `Đã nhớ ${a}/${b} lá · +${xp} XP`,
    scoreMatch: (k, xp) => `Xong ${k} vòng nối lá · +${xp} XP`,
    scoreQuiz: (a, b, xp) => `Đúng ${a}/${b} câu · +${xp} XP`,
    streakUp: (k) => `🔥 Chuỗi ${k} ngày học liên tiếp`,
    unlocked: (s) => `Đã mở cấp mới: ${SUIT_VI[s]}`,
    again: 'Học lại',
    outOfHearts: 'Hết tim rồi',
    failMatch: (k) => `Xong ${k} vòng. Bài này chưa được tính, hãy thử lại nhé.`,
    failQuiz: (k) => `Đúng ${k} câu. Bài này chưa được tính, hãy thử lại nhé.`,
    retry: 'Thử lại',
  },

  en: {
    loadError: (url, status) => `Could not load ${url} (${status})`,
    switchLang: 'Language: English. Tap to switch to Vietnamese',
    suit: SUIT_EN,
    modeLabel: {
      mix: 'Mix', meaning: 'Meanings', card: 'Cards', dir: 'Up / Reversed', match: 'Match',
      story: 'Story', flash: 'Flashcards', combo: 'Combos',
    },
    modeHint: {
      mix: 'A bit of everything: meanings, cards, reversals, matching, story (plus combos in the Major Arcana).',
      meaning: 'See a card, upright or reversed, and pick its meaning.',
      card: 'See an upright or reversed meaning, pick the card.',
      dir: 'Is the card upright or reversed? Pick the meaning that fits.',
      match: 'Match 4 cards (some reversed) to 4 meanings, then tap Check. Any wrong pair costs 1 heart.',
      story: 'Draw 3 cards, some may be reversed, then pick the reading that fits them all.',
      flash: 'Flip a card, then rate yourself. No hearts lost, no new suit unlocked.',
      combo: 'What do 2-3 cards mean side by side? Major Arcana only, no new suit unlocked.',
    },
    hearts: (k) => n(k, 'heart'),
    noCombo: 'The book has no combinations for this suit',
    metaLocked: (k) => `${n(k, 'card')} · Locked`,
    metaCombo: (k) => n(k, 'combo question'),
    metaNew: (k) => `${n(k, 'card')} · Start`,
    metaLearned: (a, b, due) => `Learned ${a}/${b} cards` + (due ? ` · ${due} to review` : ''),
    shortNone: 'None yet',
    shortLocked: 'Locked',
    shortCombo: (k) => `${k} Qs`,
    shortDue: (k) => `${k} due`,
    shortLearned: (a, b) => `${a}/${b}`,
    streakTitle: 'Days in a row',
    streakDays: (k) => `🔥 ${n(k, 'day')}`,
    chooseSuit: 'Choose a suit to begin',
    unlockNote: 'Finish one lesson in a suit to unlock the next.',
    modeGroup: 'Lesson type',
    close: 'Close',
    cat: {
      hello: (h) => h < 12 ? ['Meow! Good morning!', 'You’re up! Nyx is so happy!', 'Morning! Time for a big stretch!']
        : h < 18 ? ['Meow! Good afternoon!', 'There you are! Nyx missed you!']
          : ['Meow! Good evening!', 'The moon is up and so is Nyx!', 'There you are! Nyx missed you!'],
      ready: ['The deck is shuffled. Let’s play!', 'What magic shall we make today?', 'Guess which card comes first?'],
      due: ['Some old friends in the deck miss you!', 'A card is waving at you!', 'Let’s review and power up your magic!'],
      streak: (k) => [`Your ${k}-day streak is blazing. Keep it lit!`, `One more lesson for your ${k}-day streak!`],
      studied: ['You’ve studied today. High paw!', 'Done for today and still here? Nyx loves it!'],
      right: ['My staff just grew a new leaf.', 'Nyx knew you’d remember.', 'The stars nod at you.', 'Meow! Spot on.', 'You have a gift for this.'],
      wrong: ['No harm done. You’ll know it next time.', 'I’ve mixed that up before too.', 'Take a breath, and on we go.', 'Miss it once, remember it longer.'],
      finish: ['The Queen lent me her crown to celebrate you.', 'Another page of the spellbook is done.', 'Your magic grew stronger today.'],
      hearts: ['Rest a little, then we’ll try again.', 'I’ll take a nap. Call me when you’re ready.'],
    },
    upright: 'Upright',
    reversed: 'Reversed',
    revTag: 'Reversed',
    daily: 'Card of the day',
    dailySub: 'Draw a card for today’s energy',
    backHome: 'Back to home',
    deckLabel: (k) => `Deck of ${k} face-down cards, tap to draw one`,
    deckHint: 'Tap any card',
    dailyPrompt: 'Take a breath, think about today, then draw a card.',
    dailyOnce: 'One card a day.',
    dailyEnergy: 'Today’s energy',
    dailyTomorrow: 'Come back tomorrow for a new card.',
    journal: 'Journal',
    journalTitle: 'Card journal',
    journalEmpty: 'No cards from earlier days yet. The card you draw today will appear here from tomorrow.',
    journalEnergy: 'The day’s energy',
    back: 'Back',
    quit: 'Leave lesson',
    quitConfirm: 'Leave this lesson? You won’t earn any XP for it.',
    counter: (i, total) => `Question ${i}/${total}`,
    round: (i, total) => `Round ${i}/${total}`,
    check: 'Check',
    pairsLeft: (k) => `${n(k, 'pair')} left to match`,
    matchNote: 'Changed your mind? Tap a matched tile to redo it.',
    matchWrong: (k) => `${n(k, 'wrong pair')}, 1 heart lost. Match the tiles without a ✓ again.`,
    noHearts: 'Out of hearts',
    perfect: (xp) => `Perfect! +${xp} XP`,
    questionDone: (xp) => `Question done · +${xp} XP`,
    roundDone: (xp) => `Round done · +${xp} XP`,
    next: 'Continue',
    askMatch: (c) => `${c}: match each card to its meaning, upright or reversed.`,
    askCombo: (c) => `${c}: what do these cards say side by side?`,
    askStory: (c) => `${c}: match every card, upright or reversed`,
    askTheme: (c, theme) => `${c}: match the upright meanings in ${theme === 'love' ? 'love' : 'work'}`,
    askCard: (c, reversed) => `${c}: which card has this ${reversed ? 'reversed' : 'upright'} meaning?`,
    askMeaning: (c, reversed) => `${c}: what does this card mean ${reversed ? 'reversed' : 'upright'}?`,
    askDir: (c, reversed) => `${c}: what does this card mean ${reversed ? 'reversed' : 'upright'}?`,
    askFlash: (i, total) => `Card ${i}/${total}: recall its keywords and meaning.`,
    flip: 'Flip card',
    flipHint: 'Tap to flip',
    forgot: 'Not yet',
    remembered: 'Got it',
    manyOf: (s) => `many ${SUIT_EN[s]}`,
    combo: 'Combination',
    correct: (xp) => `Correct! +${xp} XP`,
    wrong: 'Not quite',
    storyWrong: (where) => `Wrong at: ${where}. The right answer is in green above.`,
    dirWrong: (reversed) => `That is this card’s ${reversed ? 'upright' : 'reversed'} meaning.`,
    answer: (a) => `Answer: ${a}`,
    bySource: (s) => `From the book: ${s}`,
    spreads: [
      { intro: 'You draw 3 cards to look back on your path.', positions: ['Past', 'Present', 'Future'] },
      { intro: 'Something is on your mind, so you draw 3 cards.', positions: ['Situation', 'Obstacle', 'Advice'] },
      { intro: 'You ask about a relationship and draw 3 cards.', positions: ['You', 'Other person', 'Relationship'] },
    ],
    themeSpreads: {
      love: [
        { intro: 'Where is this love story heading?', positions: ['Past', 'Present', 'Future'] },
        { intro: 'You two have just argued, so you draw 3 cards.', positions: ['Past', 'Present', 'Future'] },
      ],
      work: [
        { intro: 'Where is your work heading?', positions: ['Past', 'Present', 'Future'] },
        { intro: 'You are thinking of changing jobs and draw 3 cards.', positions: ['Past', 'Present', 'Future'] },
      ],
    },
    lessonDone: 'Lesson complete!',
    scoreFlash: (a, b, xp) => `Remembered ${a}/${b} cards · +${xp} XP`,
    scoreMatch: (k, xp) => `${n(k, 'round')} matched · +${xp} XP`,
    scoreQuiz: (a, b, xp) => `${a}/${b} correct · +${xp} XP`,
    streakUp: (k) => `🔥 ${k}-day streak`,
    unlocked: (s) => `New suit unlocked: ${SUIT_EN[s]}`,
    again: 'Play again',
    outOfHearts: 'Out of hearts',
    failMatch: (k) => `${n(k, 'round')} done. This lesson doesn’t count yet, so give it another go.`,
    failQuiz: (k) => `${k} correct. This lesson doesn’t count yet, so give it another go.`,
    retry: 'Try again',
  },
};

let lang = 'vi';

export const getLang = () => lang;

export function setLang(code) {
  lang = LANGS.includes(code) ? code : 'vi';
  document.documentElement.lang = lang;
}

export function t(key, ...args) {
  const value = STR[lang][key];
  return typeof value === 'function' ? value(...args) : value;
}
