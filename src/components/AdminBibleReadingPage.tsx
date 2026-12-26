import { useEffect, useState, useMemo } from 'react';
import { BookOpen, Sparkles, RefreshCw, Save, ChevronRight, Check, Lock, Unlock } from 'lucide-react';
import { BIBLE_BOOKS, OLD_TESTAMENT_BOOKS, NEW_TESTAMENT_BOOKS, MONTH_NAMES, type BibleBook, type Testament } from '../lib/bibleBooks';
import { syncProgramToFirestore, syncDevotionalToFirestore } from '../lib/firestoreSync';
import type { DevotionalAccessStatus, DevotionalTone, LanguageOption, MonthlyProgram } from '../types';

interface ChapterTitleItem {
  chapter: number;
  title: string;
  keyVerse: string;
}

interface GeneratedDevotional {
  title: string;
  verseReference: string;
  verseText: string;
  message: string;
  application: string;
  reflection: string;
  prayer: string;
}

interface AdminBibleReadingPageProps {
  authHeaders: () => Promise<Record<string, string>>;
  programs: MonthlyProgram[];
  onRefresh: () => Promise<void>;
  onToast: (msg: string) => void;
}

const TONES: DevotionalTone[] = ['Encouraging', 'Inspirational', 'Reflective', 'Teaching', 'Evangelistic'];

export function AdminBibleReadingPage({
  authHeaders,
  programs,
  onRefresh,
  onToast,
}: AdminBibleReadingPageProps) {
  // Required Month & Year + generation options BEFORE generating
  const [selectedMonth, setSelectedMonth] = useState<number>(1);
  const [selectedYear, setSelectedYear] = useState<number>(2027);
  const [targetDay, setTargetDay] = useState<number>(1);
  const [paragraphs, setParagraphs] = useState<1 | 2 | 3>(2);
  const [language, setLanguage] = useState<LanguageOption>('English');
  const [tone, setTone] = useState<DevotionalTone>('Encouraging');
  const [prayerLength, setPrayerLength] = useState<'Short' | 'Medium' | 'Long'>('Medium');
  const [publishStatus, setPublishStatus] = useState<DevotionalAccessStatus>('open');

  // Bible browser state
  const [testament, setTestament] = useState<Testament>('Old Testament');
  const [bookSearch, setBookSearch] = useState('');
  const [selectedBook, setSelectedBook] = useState<BibleBook | null>(null);
  const [selectedChapter, setSelectedChapter] = useState<number | null>(null);

  // Cached chapter titles per `${book}__${language}`
  const [titleCache, setTitleCache] = useState<Record<string, ChapterTitleItem[]>>({});
  const [titlesLoading, setTitlesLoading] = useState(false);
  const [titlesProgress, setTitlesProgress] = useState('');
  const [error, setError] = useState('');

  // Devotional generator state
  const [generatingDevotional, setGeneratingDevotional] = useState(false);
  const [saving, setSaving] = useState(false);
  const [draft, setDraft] = useState<GeneratedDevotional | null>(null);
  const [savedNotice, setSavedNotice] = useState('');

  const matchingProgram = useMemo(
    () => programs.find((p) => p.month === selectedMonth && p.year === selectedYear) || null,
    [programs, selectedMonth, selectedYear],
  );

  // Load cached chapter titles from server on mount
  useEffect(() => {
    (async () => {
      try {
        const headers = await authHeaders();
        const resp = await fetch('/api/admin/bible-chapter-titles', { headers });
        if (resp.ok) {
          const data = await resp.json();
          if (data?.cache && typeof data.cache === 'object') {
            setTitleCache(data.cache);
          }
        }
      } catch {
        // Non-blocking
      }
    })();
  }, []);

  const visibleBooks = useMemo(() => {
    const base = testament === 'Old Testament' ? OLD_TESTAMENT_BOOKS : NEW_TESTAMENT_BOOKS;
    const q = bookSearch.trim().toLowerCase();
    if (!q) return base;
    return BIBLE_BOOKS.filter((b) => b.name.toLowerCase().includes(q));
  }, [testament, bookSearch]);

  const currentCacheKey = selectedBook ? `${selectedBook.name}__${language}` : '';
  const currentChapters: ChapterTitleItem[] = currentCacheKey ? titleCache[currentCacheKey] || [] : [];

  async function generateWholeBookTitles(book: BibleBook, lang: LanguageOption, force = false) {
    const cacheKey = `${book.name}__${lang}`;
    if (!force && titleCache[cacheKey] && titleCache[cacheKey].length >= book.chapters) {
      return;
    }

    setError('');
    setTitlesLoading(true);
    setTitlesProgress('');

    const chunkSize = 40;
    let collected: ChapterTitleItem[] = force ? [] : [...(titleCache[cacheKey] || [])];
    const existingSet = new Set(collected.map((c) => c.chapter));

    try {
      const headers = await authHeaders();
      for (let start = 1; start <= book.chapters; start += chunkSize) {
        const end = Math.min(book.chapters, start + chunkSize - 1);
        // Skip chunk if already complete when not forcing
        if (!force) {
          let allPresent = true;
          for (let ch = start; ch <= end; ch++) {
            if (!existingSet.has(ch)) {
              allPresent = false;
              break;
            }
          }
          if (allPresent) continue;
        }

        setTitlesProgress(`Generating ${book.name} chapters ${start}–${end} of ${book.chapters}…`);
        const resp = await fetch('/api/ai/bible-chapter-titles', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', ...headers },
          body: JSON.stringify({
            book: book.name,
            startChapter: start,
            endChapter: end,
            language: lang,
          }),
        });
        const json = await resp.json();
        if (!resp.ok) {
          setError(json.error || `Failed generating titles for ${book.name}.`);
          break;
        }
        const batch: ChapterTitleItem[] = Array.isArray(json.chapters) ? json.chapters : [];
        const map = new Map<number, ChapterTitleItem>();
        for (const item of collected) map.set(item.chapter, item);
        for (const item of batch) map.set(Number(item.chapter), item);
        collected = Array.from(map.values()).sort((a, b) => a.chapter - b.chapter);
        setTitleCache((prev) => ({ ...prev, [cacheKey]: collected }));
      }
      onToast(`Chapter titles ready for ${book.name}.`);
    } catch {
      setError('Unable to reach the AI chapter title service.');
    } finally {
      setTitlesLoading(false);
      setTitlesProgress('');
    }
  }

  async function handleSelectBook(book: BibleBook) {
    setSelectedBook(book);
    setSelectedChapter(1);
    setDraft(null);
    setSavedNotice('');
    await generateWholeBookTitles(book, language, false);
  }

  async function handleGenerateDevotional(chapterOverride?: number) {
    const ch = chapterOverride ?? selectedChapter;
    if (!selectedBook || !ch) {
      setError('Please select a Bible book and chapter first.');
      return;
    }
    if (!selectedMonth || !selectedYear) {
      setError('Please choose a Month and Year before generating the daily devotional.');
      return;
    }

    setError('');
    setSavedNotice('');
    setGeneratingDevotional(true);
    setSelectedChapter(ch);

    const chMeta = currentChapters.find((c) => c.chapter === ch);
    const reference = `${selectedBook.name} ${ch}`;
    const suggestedVerse = chMeta?.keyVerse || reference;
    const suggestedTitle = chMeta?.title || `${selectedBook.name} Chapter ${ch}`;

    try {
      const headers = await authHeaders();
      const resp = await fetch('/api/ai/devotional', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...headers },
        body: JSON.stringify({
          title: suggestedTitle,
          verse: suggestedVerse,
          topic: `${reference}: ${suggestedTitle} (for ${MONTH_NAMES[selectedMonth - 1]} ${selectedYear}, Day ${targetDay})`,
          audience: 'General Congregation',
          language,
          tone,
          paragraphs,
          prayerLength,
        }),
      });
      const json = await resp.json();
      if (!resp.ok) {
        setError(json.error || 'Could not generate daily devotional.');
        return;
      }
      setDraft(json.generated as GeneratedDevotional);
      onToast(`Generated ${paragraphs}-paragraph devotional for ${reference}.`);
    } catch {
      setError('Failed to connect to Gemini AI devotional generator.');
    } finally {
      setGeneratingDevotional(false);
    }
  }

  async function handleSaveToProgram() {
    if (!draft) return;
    setSaving(true);
    setError('');
    setSavedNotice('');
    try {
      const headers = await authHeaders();
      const resp = await fetch('/api/admin/bible-devotional/save', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...headers },
        body: JSON.stringify({
          month: selectedMonth,
          year: selectedYear,
          dayNumber: targetDay,
          language,
          publishStatus,
          ...draft,
        }),
      });
      const json = await resp.json();
      if (!resp.ok) {
        setError(json.error || 'Could not save devotional.');
        return;
      }
      await syncProgramToFirestore(json.program).catch(() => {});
      await syncDevotionalToFirestore(json.devotional).catch(() => {});
      await onRefresh();
      const modeText = publishStatus === 'locked' ? 'Closed (Future Lock)' : 'Open (Live)';
      const label = `${MONTH_NAMES[selectedMonth - 1]} ${selectedYear} · Day ${targetDay} · ${modeText}`;
      setSavedNotice(
        json.createdProgram
          ? `Created program "${json.program.title}" and saved to ${label}.`
          : `Saved to ${json.program.title} (${label}).`,
      );
      onToast(`Saved devotional to ${label}.`);
      setTargetDay((d) => (d < 31 ? d + 1 : 31));
    } catch {
      setError('Network error while saving devotional.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-6">
      {/* Step 1: Month, Year & Generation Controls */}
      <div className="bg-white border border-beige-200 rounded-xl p-5 sm:p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 border-b border-beige-100 pb-3">
          <div>
            <h2 className="font-serif text-2xl sm:text-3xl font-semibold text-navy-900">
              Bible Reading · Old to New Testament
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Select the Month &amp; Year and paragraph length first, click any Bible book to generate all chapter titles, then generate the full devotional from title to closing prayer.
            </p>
          </div>
          <div className="text-xs text-slate-600">
            Target Program:{' '}
            <strong className="text-navy-900">
              {matchingProgram ? matchingProgram.title : `${MONTH_NAMES[selectedMonth - 1]} ${selectedYear} (will auto-create)`}
            </strong>
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3 text-xs">
          <label className="space-y-1">
            <span className="font-medium text-navy-900">Month</span>
            <select
              value={selectedMonth}
              onChange={(e) => setSelectedMonth(Number(e.target.value))}
              className="w-full rounded-md border border-beige-200 bg-cream px-2.5 py-2 text-sm text-navy-900"
            >
              {MONTH_NAMES.map((m, idx) => (
                <option key={m} value={idx + 1}>{m}</option>
              ))}
            </select>
          </label>

          <label className="space-y-1">
            <span className="font-medium text-navy-900">Year</span>
            <input
              type="number"
              min={2024}
              max={2050}
              value={selectedYear}
              onChange={(e) => setSelectedYear(Number(e.target.value))}
              className="w-full rounded-md border border-beige-200 bg-cream px-2.5 py-2 text-sm text-navy-900 tabular-nums"
            />
          </label>

          <label className="space-y-1">
            <span className="font-medium text-navy-900">Day Slot (1–31)</span>
            <input
              type="number"
              min={1}
              max={31}
              value={targetDay}
              onChange={(e) => setTargetDay(Math.min(31, Math.max(1, Number(e.target.value))))}
              className="w-full rounded-md border border-beige-200 bg-cream px-2.5 py-2 text-sm text-navy-900 tabular-nums"
            />
          </label>

          <label className="space-y-1">
            <span className="font-medium text-navy-900">Language</span>
            <select
              value={language}
              onChange={(e) => setLanguage(e.target.value as LanguageOption)}
              className="w-full rounded-md border border-beige-200 bg-cream px-2.5 py-2 text-sm text-navy-900"
            >
              <option value="English">English</option>
              <option value="Filipino">Filipino</option>
              <option value="Bisaya">Bisaya</option>
            </select>
          </label>

          <label className="space-y-1">
            <span className="font-medium text-navy-900">Tone</span>
            <select
              value={tone}
              onChange={(e) => setTone(e.target.value as DevotionalTone)}
              className="w-full rounded-md border border-beige-200 bg-cream px-2.5 py-2 text-sm text-navy-900"
            >
              {TONES.map((t) => (
                <option key={t} value={t}>{t}</option>
              ))}
            </select>
          </label>

          <label className="space-y-1">
            <span className="font-medium text-navy-900">Prayer Length</span>
            <select
              value={prayerLength}
              onChange={(e) => setPrayerLength(e.target.value as 'Short' | 'Medium' | 'Long')}
              className="w-full rounded-md border border-beige-200 bg-cream px-2.5 py-2 text-sm text-navy-900"
            >
              <option value="Short">Short</option>
              <option value="Medium">Medium</option>
              <option value="Long">Long</option>
            </select>
          </label>
        </div>

        {/* Paragraph Count (1 / 2 / 3) & Publish Access (Open / Future Lock) */}
        <div className="flex flex-wrap items-center justify-between gap-4 pt-1">
          <div className="flex flex-wrap items-center gap-3">
            <span className="text-xs font-medium text-navy-900">Devotional Length:</span>
            <div className="inline-flex items-center gap-1 p-1 rounded-md bg-beige-100">
              {([1, 2, 3] as const).map((count) => (
                <button
                  key={count}
                  type="button"
                  onClick={() => setParagraphs(count)}
                  className={`px-3.5 py-1.5 rounded text-xs font-medium transition-colors whitespace-nowrap ${
                    paragraphs === count
                      ? 'bg-navy-900 text-white'
                      : 'text-navy-900 hover:bg-white'
                  }`}
                >
                  {count} {count === 1 ? 'Paragraph' : 'Paragraphs'}
                </button>
              ))}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <span className="text-xs font-medium text-navy-900">Publish Access:</span>
            <div className="inline-flex items-center gap-1 p-1 rounded-md bg-beige-100">
              <button
                type="button"
                onClick={() => setPublishStatus('open')}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded text-xs font-medium transition-colors whitespace-nowrap ${
                  publishStatus === 'open'
                    ? 'bg-emerald-700 text-white'
                    : 'text-navy-900 hover:bg-white'
                }`}
              >
                <Unlock className="w-3.5 h-3.5" />
                <span>Open (Live)</span>
              </button>
              <button
                type="button"
                onClick={() => setPublishStatus('locked')}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded text-xs font-medium transition-colors whitespace-nowrap ${
                  publishStatus === 'locked'
                    ? 'bg-amber-700 text-white'
                    : 'text-navy-900 hover:bg-white'
                }`}
              >
                <Lock className="w-3.5 h-3.5" />
                <span>Close (Future Lock)</span>
              </button>
            </div>
          </div>
        </div>
      </div>

      {error && (
        <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-xs text-red-800">
          {error}
        </div>
      )}

      {/* Main 2-column Workspace: Books | Chapters & Generated Devotional */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* Column 1: Old & New Testament 66 Books */}
        <div className="xl:col-span-4 bg-white border border-beige-200 rounded-xl p-4 sm:p-5 space-y-4">
          <div className="flex items-center gap-1 p-1 rounded-md bg-beige-100">
            {(['Old Testament', 'New Testament'] as Testament[]).map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => setTestament(t)}
                className={`flex-1 py-1.5 text-xs font-medium rounded transition-colors whitespace-nowrap ${
                  testament === t ? 'bg-white text-navy-900 shadow-sm' : 'text-slate-600 hover:text-navy-900'
                }`}
              >
                {t === 'Old Testament' ? 'Old Testament (39)' : 'New Testament (27)'}
              </button>
            ))}
          </div>

          <input
            type="text"
            value={bookSearch}
            onChange={(e) => setBookSearch(e.target.value)}
            placeholder="Search Bible book…"
            className="w-full rounded-md border border-beige-200 bg-cream px-3 py-2 text-xs text-navy-900"
          />

          <div className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-2 gap-1.5 max-h-[540px] overflow-y-auto pr-1">
            {visibleBooks.map((book) => {
              const active = selectedBook?.name === book.name;
              const cachedCount = (titleCache[`${book.name}__${language}`] || []).length;
              return (
                <button
                  key={book.name}
                  type="button"
                  onClick={() => handleSelectBook(book)}
                  className={`text-left px-3 py-2 rounded-md border text-xs transition-colors ${
                    active
                      ? 'bg-navy-900 text-white border-navy-900'
                      : 'bg-cream text-navy-900 border-beige-200 hover:border-gold-500'
                  }`}
                >
                  <div className="font-medium truncate">{book.name}</div>
                  <div className={`text-[10px] font-mono tabular-nums mt-0.5 ${active ? 'text-gold-200' : 'text-slate-500'}`}>
                    {book.chapters} ch{cachedCount > 0 ? ` · ${cachedCount} titled` : ''}
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Column 2: Chapter Titles + Full Devotional Generator */}
        <div className="xl:col-span-8 space-y-6">
          {!selectedBook ? (
            <div className="bg-white border border-beige-200 rounded-xl p-12 text-center space-y-3">
              <BookOpen className="w-8 h-8 text-gold-600 mx-auto" />
              <h3 className="font-serif text-2xl font-semibold text-navy-900">Select a Bible Book</h3>
              <p className="text-sm text-slate-600 max-w-md mx-auto">
                Click any book from Genesis to Revelation to automatically generate devotional titles for all of its chapters.
              </p>
            </div>
          ) : (
            <>
              {/* Whole-Book Chapter Title List */}
              <div className="bg-white border border-beige-200 rounded-xl p-5 sm:p-6 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-beige-100 pb-3">
                  <div>
                    <p className="text-[11px] uppercase tracking-[0.16em] text-gold-600 font-medium">
                      {selectedBook.testament} · {selectedBook.category}
                    </p>
                    <h3 className="font-serif text-3xl font-semibold text-navy-900">
                      {selectedBook.name} ({selectedBook.chapters} Chapters)
                    </h3>
                  </div>
                  <button
                    type="button"
                    disabled={titlesLoading}
                    onClick={() => generateWholeBookTitles(selectedBook, language, true)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-md border border-beige-200 text-xs font-medium text-navy-900 hover:bg-beige-100 disabled:opacity-50"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${titlesLoading ? 'animate-spin' : ''}`} />
                    <span>{titlesLoading ? 'Generating…' : 'Regenerate All Titles'}</span>
                  </button>
                </div>

                {titlesLoading && (
                  <p className="text-xs text-gold-600 font-medium">{titlesProgress || 'Generating chapter titles…'}</p>
                )}

                <div className="max-h-72 overflow-y-auto divide-y divide-beige-100 pr-1">
                  {Array.from({ length: selectedBook.chapters }, (_, i) => i + 1).map((chNum) => {
                    const meta = currentChapters.find((c) => c.chapter === chNum);
                    const isSelected = selectedChapter === chNum;
                    return (
                      <div
                        key={chNum}
                        className={`flex flex-col sm:flex-row sm:items-center justify-between gap-2 py-2.5 px-2 rounded transition-colors ${
                          isSelected ? 'bg-gold-100/70' : 'hover:bg-cream'
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() => setSelectedChapter(chNum)}
                          className="text-left flex-1 min-w-0 flex items-baseline gap-3"
                        >
                          <span className="font-mono text-xs text-gold-600 shrink-0 tabular-nums w-10">
                            Ch. {chNum}
                          </span>
                          <span className="min-w-0">
                            <span className="block font-serif text-lg font-medium text-navy-900 truncate">
                              {meta ? meta.title : titlesLoading ? 'Generating title…' : `${selectedBook.name} ${chNum}`}
                            </span>
                            {meta?.keyVerse && (
                              <span className="block text-[11px] text-slate-500 font-mono truncate">
                                {meta.keyVerse}
                              </span>
                            )}
                          </span>
                        </button>
                        <button
                          type="button"
                          disabled={generatingDevotional}
                          onClick={() => handleGenerateDevotional(chNum)}
                          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-md bg-navy-900 text-white text-[11px] font-medium hover:bg-navy-800 whitespace-nowrap shrink-0 self-end sm:self-center disabled:opacity-50"
                        >
                          <Sparkles className="w-3 h-3 text-gold-400" />
                          <span>Generate</span>
                          <ChevronRight className="w-3 h-3" />
                        </button>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Generated Full Devotional (Title to Prayer) */}
              <div className="bg-white border border-beige-200 rounded-xl p-5 sm:p-6 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-beige-100 pb-3">
                  <div>
                    <h3 className="font-serif text-2xl font-semibold text-navy-900">
                      {selectedBook.name} {selectedChapter || 1} — Full Devotional
                    </h3>
                    <p className="text-xs text-slate-500">
                      {MONTH_NAMES[selectedMonth - 1]} {selectedYear} · Day {targetDay} · {paragraphs} {paragraphs === 1 ? 'Paragraph' : 'Paragraphs'} · {language}
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={generatingDevotional || !selectedChapter}
                    onClick={() => handleGenerateDevotional()}
                    className="inline-flex items-center gap-2 px-4 py-2 rounded-md bg-navy-900 text-white text-xs font-medium hover:bg-navy-800 disabled:opacity-50"
                  >
                    <Sparkles className="w-3.5 h-3.5 text-gold-400" />
                    <span>{generatingDevotional ? 'Generating…' : 'Generate Daily Devotional'}</span>
                  </button>
                </div>

                {savedNotice && (
                  <div className="rounded-md bg-emerald-50 border border-emerald-200 px-3.5 py-2.5 text-xs text-emerald-800 flex items-center gap-2">
                    <Check className="w-4 h-4 shrink-0" />
                    <span>{savedNotice}</span>
                  </div>
                )}

                {!draft ? (
                  <div className="py-10 text-center text-xs text-slate-500">
                    Click <strong>Generate Daily Devotional</strong> on any chapter above to automatically generate the title, accurate Bible verse, {paragraphs}-paragraph message, practical application, reflection question, and closing prayer.
                  </div>
                ) : (
                  <div className="space-y-3 text-sm">
                    <div>
                      <label className="block text-[11px] uppercase tracking-wider text-slate-500 mb-1">Devotional Title</label>
                      <input
                        value={draft.title}
                        onChange={(e) => setDraft({ ...draft, title: e.target.value })}
                        className="w-full rounded-md border border-beige-200 bg-cream px-3 py-2 font-serif text-xl font-semibold text-navy-900"
                      />
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      <div>
                        <label className="block text-[11px] uppercase tracking-wider text-slate-500 mb-1">Scripture Reference</label>
                        <input
                          value={draft.verseReference}
                          onChange={(e) => setDraft({ ...draft, verseReference: e.target.value })}
                          className="w-full rounded-md border border-beige-200 bg-cream px-3 py-2 text-xs text-navy-900"
                        />
                      </div>
                      <div className="sm:col-span-2">
                        <label className="block text-[11px] uppercase tracking-wider text-slate-500 mb-1">Bible Verse</label>
                        <input
                          value={draft.verseText}
                          onChange={(e) => setDraft({ ...draft, verseText: e.target.value })}
                          className="w-full rounded-md border border-beige-200 bg-cream px-3 py-2 font-serif italic text-sm text-navy-900"
                        />
                      </div>
                    </div>
                    <div>
                      <label className="block text-[11px] uppercase tracking-wider text-slate-500 mb-1">
                        Devotional Message ({paragraphs} {paragraphs === 1 ? 'Paragraph' : 'Paragraphs'})
                      </label>
                      <textarea
                        rows={7}
                        value={draft.message}
                        onChange={(e) => setDraft({ ...draft, message: e.target.value })}
                        className="w-full rounded-md border border-beige-200 bg-cream px-3 py-2 text-sm leading-relaxed text-navy-900"
                      />
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="block text-[11px] uppercase tracking-wider text-slate-500 mb-1">Practical Application</label>
                        <textarea
                          rows={2}
                          value={draft.application}
                          onChange={(e) => setDraft({ ...draft, application: e.target.value })}
                          className="w-full rounded-md border border-beige-200 bg-cream px-3 py-2 text-sm text-navy-900"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] uppercase tracking-wider text-slate-500 mb-1">Personal Reflection</label>
                        <textarea
                          rows={2}
                          value={draft.reflection}
                          onChange={(e) => setDraft({ ...draft, reflection: e.target.value })}
                          className="w-full rounded-md border border-beige-200 bg-cream px-3 py-2 text-sm text-navy-900"
                        />
                      </div>
                    </div>
                    <div>
                      <label className="block text-[11px] uppercase tracking-wider text-slate-500 mb-1">Closing Prayer</label>
                      <textarea
                        rows={3}
                        value={draft.prayer}
                        onChange={(e) => setDraft({ ...draft, prayer: e.target.value })}
                        className="w-full rounded-md border border-beige-200 bg-cream px-3 py-2 font-serif italic text-sm text-navy-900"
                      />
                    </div>

                    <div className="pt-2 flex flex-wrap items-center justify-between gap-3">
                      <p className="text-xs text-slate-500">
                        Will save to <strong>{MONTH_NAMES[selectedMonth - 1]} {selectedYear}</strong> · Day <strong>{targetDay}</strong> as{' '}
                        <strong className={publishStatus === 'locked' ? 'text-amber-700' : 'text-emerald-700'}>
                          {publishStatus === 'locked' ? 'Closed (Future Lock)' : 'Open (Live)'}
                        </strong>
                      </p>
                      <button
                        type="button"
                        disabled={saving}
                        onClick={handleSaveToProgram}
                        className="inline-flex items-center gap-2 px-5 py-2.5 rounded-md bg-navy-900 text-white text-sm font-medium hover:bg-navy-800 disabled:opacity-50"
                      >
                        <Save className="w-4 h-4 text-gold-400" />
                        <span>{saving ? 'Saving…' : `Save to ${MONTH_NAMES[selectedMonth - 1]} ${selectedYear} · Day ${targetDay}`}</span>
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
