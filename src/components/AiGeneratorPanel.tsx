import { useState, type FormEvent } from 'react';
import { Sparkles, Save, Copy, Check, PlusCircle } from 'lucide-react';
import type { AiQuotaSummary, DevotionalTone, LanguageOption, PrayerType } from '../types';

export interface GeneratedDevotionalDraft {
  title: string;
  verseReference: string;
  verseText: string;
  message: string;
  application: string;
  reflection: string;
  prayer: string;
  language: LanguageOption;
}

interface AiGeneratorPanelProps {
  authHeaders: () => Promise<Record<string, string>>;
  quota?: AiQuotaSummary | null;
  programId?: string;
  onQuotaUpdate?: (q: AiQuotaSummary) => void;
  onSaveDraft?: (draft: GeneratedDevotionalDraft) => Promise<void>;
  onInsertIntoProgram?: (draft: GeneratedDevotionalDraft) => void;
  isAdmin?: boolean;
}

const TONES: DevotionalTone[] = ['Encouraging', 'Inspirational', 'Reflective', 'Teaching', 'Evangelistic'];
const PRAYER_TYPES: PrayerType[] = [
  'Devotional Titles',
  'Prayer Titles',
  'Opening Prayer',
  'Closing Prayer',
  'Personal Prayer',
  'Thanksgiving Prayer',
  'Guidance Prayer',
];

export function AiGeneratorPanel({
  authHeaders,
  quota,
  programId,
  onQuotaUpdate,
  onSaveDraft,
  onInsertIntoProgram,
  isAdmin = false,
}: AiGeneratorPanelProps) {
  const [mode, setMode] = useState<'devotional' | 'prayer'>('devotional');

  // Devotional form state
  const [title, setTitle] = useState('');
  const [verse, setVerse] = useState('');
  const [topic, setTopic] = useState('Walking in God’s Grace');
  const [audience, setAudience] = useState('General Congregation');
  const allowedLangs: LanguageOption[] = quota?.allowedLanguages?.length ? quota.allowedLanguages : ['English', 'Filipino', 'Bisaya'];
  const allowedParagraphs: number[] = quota?.allowedParagraphs?.length ? quota.allowedParagraphs : [1, 2, 3];
  const [language, setLanguage] = useState<LanguageOption>(allowedLangs[0]);
  const [tone, setTone] = useState<DevotionalTone>('Encouraging');
  const [paragraphs, setParagraphs] = useState<number>(allowedParagraphs.includes(2) ? 2 : allowedParagraphs[0]);
  const [prayerLength, setPrayerLength] = useState<'Short' | 'Medium' | 'Long'>('Medium');

  // Generated editable devotional draft
  const [draft, setDraft] = useState<GeneratedDevotionalDraft | null>(null);
  const [genLoading, setGenLoading] = useState(false);
  const [saveMessage, setSaveMessage] = useState('');
  const [error, setError] = useState('');

  // Prayer/Title form state
  const [prayerType, setPrayerType] = useState<PrayerType>('Personal Prayer');
  const [prayerTopic, setPrayerTopic] = useState('Strength, peace, and gratitude');
  const [prayerLang, setPrayerLang] = useState<LanguageOption>(allowedLangs[0]);
  const [prayerLen, setPrayerLen] = useState<'Short' | 'Medium' | 'Long'>('Medium');
  const [prayerResult, setPrayerResult] = useState<{ heading: string; items: string[]; content: string } | null>(null);
  const [copiedPrayer, setCopiedPrayer] = useState(false);

  const disabledForUser = !isAdmin && quota && !quota.aiEnabled;

  async function handleGenerateDevotional(e: FormEvent) {
    e.preventDefault();
    setError('');
    setSaveMessage('');
    setGenLoading(true);
    try {
      const headers = await authHeaders();
      const resp = await fetch('/api/ai/devotional', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...headers },
        body: JSON.stringify({
          title,
          verse,
          topic,
          audience,
          language,
          tone,
          paragraphs,
          prayerLength,
          programId,
        }),
      });
      const data = await resp.json();
      if (!resp.ok) {
        setError(data.error || 'Could not generate devotional.');
        return;
      }
      setDraft({ ...data.generated, language });
      if (data.aiQuota && onQuotaUpdate) onQuotaUpdate(data.aiQuota);
    } catch {
      setError('Failed to connect to Gemini AI service.');
    } finally {
      setGenLoading(false);
    }
  }

  async function handleGeneratePrayer(e: FormEvent) {
    e.preventDefault();
    setError('');
    setCopiedPrayer(false);
    setGenLoading(true);
    try {
      const headers = await authHeaders();
      const resp = await fetch('/api/ai/prayer-title', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...headers },
        body: JSON.stringify({
          prayerType,
          topic: prayerTopic,
          language: prayerLang,
          length: prayerLen,
        }),
      });
      const data = await resp.json();
      if (!resp.ok) {
        setError(data.error || 'Could not generate prayer or titles.');
        return;
      }
      setPrayerResult(data.result);
      if (data.aiQuota && onQuotaUpdate) onQuotaUpdate(data.aiQuota);
    } catch {
      setError('Failed to connect to Gemini AI service.');
    } finally {
      setGenLoading(false);
    }
  }

  async function handleSave() {
    if (!draft || !onSaveDraft) return;
    setSaveMessage('');
    await onSaveDraft(draft);
    setSaveMessage('Saved to your personal devotional notebook.');
  }

  return (
    <div className="space-y-6">
      {/* Mode Switch + Remaining Credits */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-beige-200 pb-4">
        <div className="inline-flex items-center gap-1 p-1 rounded-lg bg-beige-100 w-fit">
          <button
            type="button"
            onClick={() => setMode('devotional')}
            className={`px-4 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
              mode === 'devotional' ? 'bg-white text-navy-900 shadow-sm' : 'text-slate-600 hover:text-navy-900'
            }`}
          >
            Devotional Generator
          </button>
          <button
            type="button"
            onClick={() => setMode('prayer')}
            className={`px-4 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
              mode === 'prayer' ? 'bg-white text-navy-900 shadow-sm' : 'text-slate-600 hover:text-navy-900'
            }`}
          >
            Title &amp; Prayer Generator
          </button>
        </div>

        {!isAdmin && quota && (
          <div className="flex flex-wrap items-center gap-3 text-xs text-slate-600 tabular-nums">
            <span>
              Today: <strong className="text-navy-900">{Math.max(0, quota.maxPerDay - quota.usedToday)}</strong> / {quota.maxPerDay} left
            </span>
            <span aria-hidden="true">·</span>
            <span>
              Month: <strong className="text-navy-900">{Math.max(0, quota.maxPerMonth - quota.usedThisMonth)}</strong> / {quota.maxPerMonth} left
            </span>
          </div>
        )}
      </div>

      {disabledForUser && (
        <div className="rounded-lg border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
          The AI Devotional Generator is currently disabled by the administrator.
        </div>
      )}

      {error && (
        <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-xs text-red-800">
          {error}
        </div>
      )}

      {mode === 'devotional' ? (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
          <form onSubmit={handleGenerateDevotional} className="xl:col-span-5 bg-white border border-beige-200 rounded-xl p-5 sm:p-6 space-y-4">
            <h3 className="font-serif text-2xl font-semibold text-navy-900">Draft a Devotional</h3>
            <p className="text-xs text-slate-500">
              All Scripture references are verified strictly; review and edit every draft before saving or publishing.
            </p>

            <div className="space-y-1">
              <label className="block text-xs font-medium text-navy-900">Topic or Theme</label>
              <input
                type="text"
                required
                value={topic}
                onChange={(e) => setTopic(e.target.value)}
                className="w-full rounded-md border border-beige-200 bg-cream px-3 py-2 text-sm text-navy-900"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1">
                <label className="block text-xs font-medium text-navy-900">Title Hint <span className="text-slate-400 font-normal">(optional)</span></label>
                <input
                  type="text"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="Optional title"
                  className="w-full rounded-md border border-beige-200 bg-cream px-3 py-2 text-sm text-navy-900"
                />
              </div>
              <div className="space-y-1">
                <label className="block text-xs font-medium text-navy-900">Bible Verse <span className="text-slate-400 font-normal">(optional)</span></label>
                <input
                  type="text"
                  value={verse}
                  onChange={(e) => setVerse(e.target.value)}
                  placeholder="e.g. Psalm 23:1-3"
                  className="w-full rounded-md border border-beige-200 bg-cream px-3 py-2 text-sm text-navy-900"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1">
                <label className="block text-xs font-medium text-navy-900">Target Audience</label>
                <input
                  type="text"
                  value={audience}
                  onChange={(e) => setAudience(e.target.value)}
                  className="w-full rounded-md border border-beige-200 bg-cream px-3 py-2 text-sm text-navy-900"
                />
              </div>
              <div className="space-y-1">
                <label className="block text-xs font-medium text-navy-900">Language</label>
                <select
                  value={language}
                  onChange={(e) => setLanguage(e.target.value as LanguageOption)}
                  className="w-full rounded-md border border-beige-200 bg-cream px-3 py-2 text-sm text-navy-900"
                >
                  {allowedLangs.map((l) => (
                    <option key={l} value={l}>{l}</option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1">
                <label className="block text-xs font-medium text-navy-900">Tone</label>
                <select
                  value={tone}
                  onChange={(e) => setTone(e.target.value as DevotionalTone)}
                  className="w-full rounded-md border border-beige-200 bg-cream px-3 py-2 text-sm text-navy-900"
                >
                  {TONES.map((t) => (
                    <option key={t} value={t}>{t}</option>
                  ))}
                </select>
              </div>
              <div className="space-y-1">
                <label className="block text-xs font-medium text-navy-900">Prayer Length</label>
                <select
                  value={prayerLength}
                  onChange={(e) => setPrayerLength(e.target.value as 'Short' | 'Medium' | 'Long')}
                  className="w-full rounded-md border border-beige-200 bg-cream px-3 py-2 text-sm text-navy-900"
                >
                  <option value="Short">Short</option>
                  <option value="Medium">Medium</option>
                  <option value="Long">Long</option>
                </select>
              </div>
            </div>

            <div className="space-y-1.5">
              <label className="block text-xs font-medium text-navy-900">Devotional Length</label>
              <div className="grid grid-cols-3 gap-2">
                {allowedParagraphs.map((count) => (
                  <button
                    key={count}
                    type="button"
                    onClick={() => setParagraphs(count)}
                    className={`py-2 px-2 rounded-md border text-xs font-medium transition-colors ${
                      paragraphs === count
                        ? 'bg-navy-900 text-white border-navy-900'
                        : 'bg-cream text-navy-900 border-beige-200 hover:bg-beige-100'
                    }`}
                  >
                    {count} {count === 1 ? 'Paragraph' : 'Paragraphs'}
                  </button>
                ))}
              </div>
            </div>

            <button
              type="submit"
              disabled={genLoading || Boolean(disabledForUser)}
              className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-md bg-navy-900 text-white text-sm font-medium hover:bg-navy-800 disabled:opacity-60"
            >
              <Sparkles className="w-4 h-4 text-gold-400" />
              <span>{genLoading ? 'Generating…' : 'Generate Devotional'}</span>
            </button>
          </form>

          <div className="xl:col-span-7 bg-white border border-beige-200 rounded-xl p-5 sm:p-6 space-y-4">
            {!draft ? (
              <div className="py-16 text-center space-y-2 text-slate-500">
                <p className="font-serif text-2xl text-navy-900">Your editable draft will appear here</p>
                <p className="text-xs max-w-sm mx-auto">
                  Choose your topic, language, tone, and exact paragraph count (1, 2, or 3 paragraphs) to create a complete devotional with verse, reflection, application, and prayer.
                </p>
              </div>
            ) : (
              <div className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-beige-100 pb-3">
                  <span className="text-xs text-slate-500">Editable Draft · {draft.language}</span>
                  <div className="flex flex-wrap items-center gap-2">
                    {onSaveDraft && (
                      <button
                        type="button"
                        onClick={handleSave}
                        className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-md border border-beige-200 text-xs font-medium text-navy-900 hover:bg-beige-100"
                      >
                        <Save className="w-3.5 h-3.5" />
                        <span>Save Draft</span>
                      </button>
                    )}
                    {onInsertIntoProgram && (
                      <button
                        type="button"
                        onClick={() => onInsertIntoProgram(draft)}
                        className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-md bg-navy-900 text-white text-xs font-medium hover:bg-navy-800"
                      >
                        <PlusCircle className="w-3.5 h-3.5" />
                        <span>Load into Program Editor</span>
                      </button>
                    )}
                  </div>
                </div>
                {saveMessage && <p className="text-xs text-emerald-700">{saveMessage}</p>}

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
                      <label className="block text-[11px] uppercase tracking-wider text-slate-500 mb-1">Verse Reference</label>
                      <input
                        value={draft.verseReference}
                        onChange={(e) => setDraft({ ...draft, verseReference: e.target.value })}
                        className="w-full rounded-md border border-beige-200 bg-cream px-3 py-2 text-xs text-navy-900"
                      />
                    </div>
                    <div className="sm:col-span-2">
                      <label className="block text-[11px] uppercase tracking-wider text-slate-500 mb-1">Scripture Text</label>
                      <input
                        value={draft.verseText}
                        onChange={(e) => setDraft({ ...draft, verseText: e.target.value })}
                        className="w-full rounded-md border border-beige-200 bg-cream px-3 py-2 font-serif italic text-sm text-navy-900"
                      />
                    </div>
                  </div>
                  <div>
                    <label className="block text-[11px] uppercase tracking-wider text-slate-500 mb-1">Main Devotional Message</label>
                    <textarea
                      rows={6}
                      value={draft.message}
                      onChange={(e) => setDraft({ ...draft, message: e.target.value })}
                      className="w-full rounded-md border border-beige-200 bg-cream px-3 py-2 text-sm leading-relaxed text-navy-900"
                    />
                  </div>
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
                    <label className="block text-[11px] uppercase tracking-wider text-slate-500 mb-1">Personal Reflection Question</label>
                    <textarea
                      rows={2}
                      value={draft.reflection}
                      onChange={(e) => setDraft({ ...draft, reflection: e.target.value })}
                      className="w-full rounded-md border border-beige-200 bg-cream px-3 py-2 text-sm text-navy-900"
                    />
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
                </div>
              </div>
            )}
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
          <form onSubmit={handleGeneratePrayer} className="xl:col-span-5 bg-white border border-beige-200 rounded-xl p-5 sm:p-6 space-y-4">
            <h3 className="font-serif text-2xl font-semibold text-navy-900">Title &amp; Prayer Generator</h3>
            <div className="space-y-1">
              <label className="block text-xs font-medium text-navy-900">Generation Type</label>
              <select
                value={prayerType}
                onChange={(e) => setPrayerType(e.target.value as PrayerType)}
                className="w-full rounded-md border border-beige-200 bg-cream px-3 py-2 text-sm text-navy-900"
              >
                {PRAYER_TYPES.map((t) => (
                  <option key={t} value={t}>{t}</option>
                ))}
              </select>
            </div>
            <div className="space-y-1">
              <label className="block text-xs font-medium text-navy-900">Topic or Prayer Focus</label>
              <textarea
                rows={3}
                required
                value={prayerTopic}
                onChange={(e) => setPrayerTopic(e.target.value)}
                className="w-full rounded-md border border-beige-200 bg-cream px-3 py-2 text-sm text-navy-900"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <label className="block text-xs font-medium text-navy-900">Language</label>
                <select
                  value={prayerLang}
                  onChange={(e) => setPrayerLang(e.target.value as LanguageOption)}
                  className="w-full rounded-md border border-beige-200 bg-cream px-3 py-2 text-sm text-navy-900"
                >
                  {allowedLangs.map((l) => (
                    <option key={l} value={l}>{l}</option>
                  ))}
                </select>
              </div>
              <div className="space-y-1">
                <label className="block text-xs font-medium text-navy-900">Length</label>
                <select
                  value={prayerLen}
                  onChange={(e) => setPrayerLen(e.target.value as 'Short' | 'Medium' | 'Long')}
                  className="w-full rounded-md border border-beige-200 bg-cream px-3 py-2 text-sm text-navy-900"
                >
                  <option value="Short">Short</option>
                  <option value="Medium">Medium</option>
                  <option value="Long">Long</option>
                </select>
              </div>
            </div>
            <button
              type="submit"
              disabled={genLoading || Boolean(disabledForUser)}
              className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-md bg-navy-900 text-white text-sm font-medium hover:bg-navy-800 disabled:opacity-60"
            >
              <Sparkles className="w-4 h-4 text-gold-400" />
              <span>{genLoading ? 'Generating…' : 'Generate'}</span>
            </button>
          </form>

          <div className="xl:col-span-7 bg-white border border-beige-200 rounded-xl p-5 sm:p-6 space-y-4">
            {!prayerResult ? (
              <div className="py-16 text-center text-slate-500 space-y-2">
                <p className="font-serif text-2xl text-navy-900">Generated titles or prayers appear here</p>
                <p className="text-xs">Select a prayer or title category and click Generate.</p>
              </div>
            ) : (
              <div className="space-y-4">
                <div className="flex items-center justify-between border-b border-beige-100 pb-3">
                  <h4 className="font-serif text-2xl font-semibold text-navy-900">{prayerResult.heading}</h4>
                  <button
                    type="button"
                    onClick={async () => {
                      const text = prayerResult.items?.length
                        ? prayerResult.items.join('\n')
                        : prayerResult.content;
                      await navigator.clipboard.writeText(text);
                      setCopiedPrayer(true);
                    }}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border border-beige-200 text-xs font-medium text-navy-900 hover:bg-beige-100"
                  >
                    {copiedPrayer ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                    <span>{copiedPrayer ? 'Copied' : 'Copy'}</span>
                  </button>
                </div>
                {prayerResult.items && prayerResult.items.length > 0 && (
                  <ul className="space-y-2">
                    {prayerResult.items.map((item, idx) => (
                      <li key={idx} className="text-sm text-navy-900 py-2 border-b border-beige-100 last:border-b-0 flex gap-3">
                        <span className="font-mono text-xs text-gold-600 pt-0.5 tabular-nums">{String(idx + 1).padStart(2, '0')}</span>
                        <span className="font-serif text-lg">{item}</span>
                      </li>
                    ))}
                  </ul>
                )}
                {prayerResult.content && (
                  <p className="text-sm sm:text-base font-serif italic leading-relaxed text-navy-900 whitespace-pre-line">
                    {prayerResult.content}
                  </p>
                )}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
