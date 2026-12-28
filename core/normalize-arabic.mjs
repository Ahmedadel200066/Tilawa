// Search-only normalisation. The displayed Quran text is never touched: this runs on a
// copy stored in a separate column, because the Uthmani script is full of marks that a
// reader never types into a search box.

const MARKS = /[\u0610-\u061A\u064B-\u065F\u0670\u06D6-\u06ED\u08D3-\u08FF\uFEFF]/g;

export function normalizeArabic(input) {
  return input
    .replace(MARKS, '')                 // harakat and Quranic annotation marks
    .replace(/\u0640/g, '')             // tatweel
    .replace(/[\u0622\u0623\u0625\u0671-\u0673]/g, '\u0627') // آ أ إ ٱ → ا
    .replace(/\u0649/g, '\u064A')       // ى → ي
    .replace(/\u0629/g, '\u0647')       // ة → ه
    .replace(/\u0624/g, '\u0648')       // ؤ → و
    .replace(/\u0626/g, '\u064A')       // ئ → ي
    .replace(/[\u200C-\u200F\u202A-\u202E]/g, '') // invisible direction marks
    .replace(/\s+/g, ' ')
    .trim();
}

// Uthmani rasm writes some words differently from how people type them:
//   ٱلصَّلَوٰة (prayer) is typed الصلاة, ٱلْكِتَٰب (book) is typed الكتاب.
// The long vowels are the difference, so a second, vowel-less form is indexed and used
// as a fallback when the exact form finds nothing.
export function skeletonArabic(input) {
  return normalizeArabic(input)
    .replace(/[\u0627\u0648\u064A]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}
