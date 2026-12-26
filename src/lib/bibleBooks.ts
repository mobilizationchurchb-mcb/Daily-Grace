export type Testament = 'Old Testament' | 'New Testament';

export interface BibleBook {
  name: string;
  testament: Testament;
  chapters: number;
  category: string;
}

export const BIBLE_BOOKS: BibleBook[] = [
  // Old Testament (39 books)
  { name: 'Genesis', testament: 'Old Testament', chapters: 50, category: 'Pentateuch' },
  { name: 'Exodus', testament: 'Old Testament', chapters: 40, category: 'Pentateuch' },
  { name: 'Leviticus', testament: 'Old Testament', chapters: 27, category: 'Pentateuch' },
  { name: 'Numbers', testament: 'Old Testament', chapters: 36, category: 'Pentateuch' },
  { name: 'Deuteronomy', testament: 'Old Testament', chapters: 34, category: 'Pentateuch' },
  { name: 'Joshua', testament: 'Old Testament', chapters: 24, category: 'History' },
  { name: 'Judges', testament: 'Old Testament', chapters: 21, category: 'History' },
  { name: 'Ruth', testament: 'Old Testament', chapters: 4, category: 'History' },
  { name: '1 Samuel', testament: 'Old Testament', chapters: 31, category: 'History' },
  { name: '2 Samuel', testament: 'Old Testament', chapters: 24, category: 'History' },
  { name: '1 Kings', testament: 'Old Testament', chapters: 22, category: 'History' },
  { name: '2 Kings', testament: 'Old Testament', chapters: 25, category: 'History' },
  { name: '1 Chronicles', testament: 'Old Testament', chapters: 29, category: 'History' },
  { name: '2 Chronicles', testament: 'Old Testament', chapters: 36, category: 'History' },
  { name: 'Ezra', testament: 'Old Testament', chapters: 10, category: 'History' },
  { name: 'Nehemiah', testament: 'Old Testament', chapters: 13, category: 'History' },
  { name: 'Esther', testament: 'Old Testament', chapters: 10, category: 'History' },
  { name: 'Job', testament: 'Old Testament', chapters: 42, category: 'Poetry & Wisdom' },
  { name: 'Psalms', testament: 'Old Testament', chapters: 150, category: 'Poetry & Wisdom' },
  { name: 'Proverbs', testament: 'Old Testament', chapters: 31, category: 'Poetry & Wisdom' },
  { name: 'Ecclesiastes', testament: 'Old Testament', chapters: 12, category: 'Poetry & Wisdom' },
  { name: 'Song of Solomon', testament: 'Old Testament', chapters: 8, category: 'Poetry & Wisdom' },
  { name: 'Isaiah', testament: 'Old Testament', chapters: 66, category: 'Major Prophets' },
  { name: 'Jeremiah', testament: 'Old Testament', chapters: 52, category: 'Major Prophets' },
  { name: 'Lamentations', testament: 'Old Testament', chapters: 5, category: 'Major Prophets' },
  { name: 'Ezekiel', testament: 'Old Testament', chapters: 48, category: 'Major Prophets' },
  { name: 'Daniel', testament: 'Old Testament', chapters: 12, category: 'Major Prophets' },
  { name: 'Hosea', testament: 'Old Testament', chapters: 14, category: 'Minor Prophets' },
  { name: 'Joel', testament: 'Old Testament', chapters: 3, category: 'Minor Prophets' },
  { name: 'Amos', testament: 'Old Testament', chapters: 9, category: 'Minor Prophets' },
  { name: 'Obadiah', testament: 'Old Testament', chapters: 1, category: 'Minor Prophets' },
  { name: 'Jonah', testament: 'Old Testament', chapters: 4, category: 'Minor Prophets' },
  { name: 'Micah', testament: 'Old Testament', chapters: 7, category: 'Minor Prophets' },
  { name: 'Nahum', testament: 'Old Testament', chapters: 3, category: 'Minor Prophets' },
  { name: 'Habakkuk', testament: 'Old Testament', chapters: 3, category: 'Minor Prophets' },
  { name: 'Zephaniah', testament: 'Old Testament', chapters: 3, category: 'Minor Prophets' },
  { name: 'Haggai', testament: 'Old Testament', chapters: 2, category: 'Minor Prophets' },
  { name: 'Zechariah', testament: 'Old Testament', chapters: 14, category: 'Minor Prophets' },
  { name: 'Malachi', testament: 'Old Testament', chapters: 4, category: 'Minor Prophets' },

  // New Testament (27 books)
  { name: 'Matthew', testament: 'New Testament', chapters: 28, category: 'Gospels' },
  { name: 'Mark', testament: 'New Testament', chapters: 16, category: 'Gospels' },
  { name: 'Luke', testament: 'New Testament', chapters: 24, category: 'Gospels' },
  { name: 'John', testament: 'New Testament', chapters: 21, category: 'Gospels' },
  { name: 'Acts', testament: 'New Testament', chapters: 28, category: 'History' },
  { name: 'Romans', testament: 'New Testament', chapters: 16, category: 'Pauline Epistles' },
  { name: '1 Corinthians', testament: 'New Testament', chapters: 16, category: 'Pauline Epistles' },
  { name: '2 Corinthians', testament: 'New Testament', chapters: 13, category: 'Pauline Epistles' },
  { name: 'Galatians', testament: 'New Testament', chapters: 6, category: 'Pauline Epistles' },
  { name: 'Ephesians', testament: 'New Testament', chapters: 6, category: 'Pauline Epistles' },
  { name: 'Philippians', testament: 'New Testament', chapters: 4, category: 'Pauline Epistles' },
  { name: 'Colossians', testament: 'New Testament', chapters: 4, category: 'Pauline Epistles' },
  { name: '1 Thessalonians', testament: 'New Testament', chapters: 5, category: 'Pauline Epistles' },
  { name: '2 Thessalonians', testament: 'New Testament', chapters: 3, category: 'Pauline Epistles' },
  { name: '1 Timothy', testament: 'New Testament', chapters: 6, category: 'Pauline Epistles' },
  { name: '2 Timothy', testament: 'New Testament', chapters: 4, category: 'Pauline Epistles' },
  { name: 'Titus', testament: 'New Testament', chapters: 3, category: 'Pauline Epistles' },
  { name: 'Philemon', testament: 'New Testament', chapters: 1, category: 'Pauline Epistles' },
  { name: 'Hebrews', testament: 'New Testament', chapters: 13, category: 'General Epistles' },
  { name: 'James', testament: 'New Testament', chapters: 5, category: 'General Epistles' },
  { name: '1 Peter', testament: 'New Testament', chapters: 5, category: 'General Epistles' },
  { name: '2 Peter', testament: 'New Testament', chapters: 3, category: 'General Epistles' },
  { name: '1 John', testament: 'New Testament', chapters: 5, category: 'General Epistles' },
  { name: '2 John', testament: 'New Testament', chapters: 1, category: 'General Epistles' },
  { name: '3 John', testament: 'New Testament', chapters: 1, category: 'General Epistles' },
  { name: 'Jude', testament: 'New Testament', chapters: 1, category: 'General Epistles' },
  { name: 'Revelation', testament: 'New Testament', chapters: 22, category: 'Prophecy' },
];

export const OLD_TESTAMENT_BOOKS = BIBLE_BOOKS.filter((b) => b.testament === 'Old Testament');
export const NEW_TESTAMENT_BOOKS = BIBLE_BOOKS.filter((b) => b.testament === 'New Testament');

export const MONTH_NAMES = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];
