'use client';

import { useEffect, useRef, useState, type CSSProperties, type FormEvent } from 'react';
import { useTranslations } from 'next-intl';
import { Check, Copy, MessageCircleQuestion, ThumbsUp } from 'lucide-react';

import { cn } from '@/lib/cn';
import { isChoiceQuestion, type Brief, type BriefQuestion } from '@/lib/brief-types';
import { WEB3FORMS_ACCESS_KEY, submitToWeb3Forms } from '@/lib/web3forms';

/** help: the client asked to discuss this question instead of (or besides) answering it. */
type Answer = { selected: string[]; text: string; help?: boolean };
type Answers = Record<string, Answer>;
type Saved = { answers: Answers; page: number; sentAt?: string };
type Status = 'idle' | 'sending' | 'sent' | 'error';

const EMPTY: Answer = { selected: [], text: '' };

// Fixed light palette (--brief-* in globals.css): the brief page ignores the site's dark theme on purpose.
const card = 'rounded-xl border border-[color:var(--brief-line)] bg-white p-6 text-[color:var(--brief-ink)] sm:p-7';
const field =
  'w-full border-0 border-b border-[color:var(--brief-line)] bg-transparent px-0 py-2 text-base text-[color:var(--brief-ink)] placeholder:text-[color:var(--brief-faint)] transition focus:border-b-2 focus:border-[color:var(--brief-accent)] focus:outline-none';

function isVisible(q: BriefQuestion, answers: Answers): boolean {
  if (!q.showIf) return true;
  const picked = answers[q.showIf.id]?.selected ?? [];
  if (q.showIf.includes && !q.showIf.includes.some((o) => picked.includes(o))) return false;
  if (q.showIf.excludes && q.showIf.excludes.some((o) => picked.includes(o))) return false;
  return true;
}

function isEmpty(a: Answer | undefined) {
  return !a || (a.selected.length === 0 && !a.text.trim());
}

export function BriefForm({ brief, contactEmail }: { brief: Brief; contactEmail: string }) {
  const t = useTranslations('brief');
  const storageKey = `brief:${brief.slug}`;
  const total = brief.pages.length;

  const [answers, setAnswers] = useState<Answers>({});
  const [page, setPage] = useState(0);
  const [sentAt, setSentAt] = useState<string | undefined>();
  const [showSent, setShowSent] = useState(false);
  const [errors, setErrors] = useState<Record<string, 'required' | 'invalid'>>({});
  const [status, setStatus] = useState<Status>('idle');
  const [copied, setCopied] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const topRef = useRef<HTMLDivElement>(null);

  // Restore after mount so the server and the first client render match.
  useEffect(() => {
    try {
      const raw = localStorage.getItem(storageKey);
      if (raw) {
        const saved = JSON.parse(raw) as Saved;
        setAnswers(saved.answers ?? {});
        setPage(Math.min(Math.max(saved.page ?? 0, 0), total - 1));
        setSentAt(saved.sentAt);
        setShowSent(!!saved.sentAt);
      }
    } catch {
      // Private mode or a corrupted entry: start fresh.
    }
    setLoaded(true);
  }, [storageKey, total]);

  useEffect(() => {
    if (!loaded) return;
    try {
      localStorage.setItem(storageKey, JSON.stringify({ answers, page, sentAt } satisfies Saved));
    } catch {
      // Storage blocked: the form still works for this visit.
    }
  }, [answers, page, sentAt, loaded, storageKey]);

  function goTo(next: number) {
    setPage(next);
    setErrors({});
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    topRef.current?.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'start' });
  }

  function setAnswer(id: string, answer: Answer) {
    setAnswers((prev) => ({ ...prev, [id]: answer }));
    setErrors((prev) => {
      if (!prev[id]) return prev;
      const rest = { ...prev };
      delete rest[id];
      return rest;
    });
  }

  const current = brief.pages[page];
  const visible = current.questions.filter((q) => isVisible(q, answers));
  const isLast = page === total - 1;
  const hasRequired = brief.pages.some((p) => p.questions.some((q) => q.required));

  function onNext(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const found: Record<string, 'required' | 'invalid'> = {};
    for (const q of visible) {
      if (q.required && isEmpty(answers[q.id]) && !answers[q.id]?.help) found[q.id] = 'required';
      const input = e.currentTarget.querySelector<HTMLInputElement>(`[data-q="${q.id}"]`);
      if (input && !input.checkValidity()) found[q.id] = 'invalid';
    }
    setErrors(found);
    const first = Object.keys(found)[0];
    if (first) {
      document.getElementById(`q-${first}`)?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      return;
    }
    if (isLast) void send();
    else goTo(page + 1);
  }

  function buildMessage() {
    const parts: string[] = [];
    const toDiscuss: string[] = [];
    for (const p of brief.pages) {
      parts.push(`=== ${p.title} ===`);
      for (const q of p.questions) {
        if (!isVisible(q, answers)) continue;
        const a = answers[q.id] ?? EMPTY;
        const value = [...a.selected, a.text.trim()].filter(Boolean).join(', ') || t('empty');
        if (a.help) toDiscuss.push(`- ${q.text}`);
        parts.push(`${q.text}\n${value}${a.help ? `\n[${t('helpMarker')}]` : ''}`);
      }
    }
    if (toDiscuss.length) parts.unshift(`${t('helpSummary')}:\n${toDiscuss.join('\n')}`);
    return parts.join('\n\n');
  }

  async function send() {
    setStatus('sending');
    const data = new FormData();
    data.append('access_key', WEB3FORMS_ACCESS_KEY);
    data.append('subject', `Brief: ${brief.client}`);
    data.append('from_name', 'jakub-kurdziel.pl / brief');
    data.append('brief', brief.slug);
    data.append('message', buildMessage());
    try {
      if (!(await submitToWeb3Forms(data))) throw new Error('web3forms');
      setStatus('sent');
      setSentAt(new Date().toISOString());
      setShowSent(true);
      topRef.current?.scrollIntoView({ block: 'start' });
    } catch {
      setStatus('error');
    }
  }

  async function copy() {
    try {
      await navigator.clipboard.writeText(buildMessage());
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  }

  const accentStyle = { '--brief-accent': brief.accent ?? '#0a84ff' } as CSSProperties;

  const header = (
    <div className={cn(card, 'relative overflow-hidden pt-8')}>
      <div className="absolute inset-x-0 top-0 h-2.5 bg-[color:var(--brief-accent)]" aria-hidden="true" />
      <h1 className="text-balance text-2xl font-medium tracking-tight sm:text-3xl">{brief.title}</h1>
      {(page === 0 || showSent) && (
        <p className="mt-4 whitespace-pre-line text-pretty text-[15px] leading-relaxed text-[color:var(--brief-text)]">
          {showSent ? brief.outro : brief.intro}
        </p>
      )}
      <p className="mt-4 border-t border-[color:var(--brief-line)] pt-3 text-sm text-[color:var(--brief-muted)]">
        {t('autosave')}
        {hasRequired && !showSent && <span className="ml-2 text-[color:var(--brief-error)]">{t('requiredNote')}</span>}
      </p>
    </div>
  );

  if (showSent) {
    return (
      <div ref={topRef} style={accentStyle} className="flex scroll-mt-6 flex-col gap-3">
        {header}
        <div className={card}>
          <p className="flex items-center gap-2 text-lg font-medium">
            <Check className="h-5 w-5 text-[color:var(--brief-accent)]" aria-hidden="true" />
            {t('sentTitle')}
          </p>
          {status !== 'sent' && <p className="mt-2 text-sm text-[color:var(--brief-muted)]">{t('sentBefore')}</p>}
          <button
            type="button"
            onClick={() => {
              setShowSent(false);
              setStatus('idle');
              goTo(0);
            }}
            className="mt-4 text-sm font-medium text-[color:var(--brief-accent)] underline-offset-4 hover:underline"
          >
            {t('editAnswers')}
          </button>
        </div>
      </div>
    );
  }

  return (
    <div ref={topRef} style={accentStyle} className="flex scroll-mt-6 flex-col gap-3">
      {header}

      <form onSubmit={onNext} noValidate className="flex flex-col gap-3">
        <div className={cn(card, 'border-l-[6px] border-l-[color:var(--brief-accent)]')}>
          <h2 className="text-xl font-medium">{current.title}</h2>
          {current.description && (
            <p className="mt-2 whitespace-pre-line text-pretty text-[15px] text-[color:var(--brief-text)]">{current.description}</p>
          )}
        </div>

        {visible.map((q) => (
          <QuestionCard
            key={q.id}
            question={q}
            answer={answers[q.id] ?? EMPTY}
            error={errors[q.id]}
            onChange={(a) => setAnswer(q.id, a)}
          />
        ))}

        {isLast && brief.outro && status !== 'error' && (
          <p className="px-1 text-pretty text-sm text-[color:var(--brief-muted)]">{brief.outro}</p>
        )}

        {status === 'error' && (
          <div className={cn(card, 'border-[color:var(--brief-error)]')} role="alert">
            <p className="text-sm text-[color:var(--brief-error)]">{t('error', { email: contactEmail })}</p>
            <button
              type="button"
              onClick={copy}
              className="mt-3 inline-flex items-center gap-2 rounded-md border border-[color:var(--brief-line)] px-3 py-2 text-sm font-medium text-[color:var(--brief-ink)] hover:bg-[color:var(--brief-hover)]"
            >
              {copied ? <Check className="h-4 w-4" aria-hidden="true" /> : <Copy className="h-4 w-4" aria-hidden="true" />}
              {copied ? t('copied') : t('copy')}
            </button>
          </div>
        )}

        <div className="mt-2 flex flex-wrap items-center gap-3 px-1">
          {page > 0 && (
            <button
              type="button"
              onClick={() => goTo(page - 1)}
              className="h-10 rounded-md bg-white px-5 text-sm font-medium text-[color:var(--brief-accent)] shadow-[0_1px_2px_rgb(0_0_0/0.15)] hover:bg-[color:var(--brief-hover-soft)]"
            >
              {t('back')}
            </button>
          )}
          <button
            type="submit"
            disabled={status === 'sending'}
            className="h-10 rounded-md bg-[color:var(--brief-accent)] px-6 text-sm font-medium text-white shadow-[0_1px_2px_rgb(0_0_0/0.2)] hover:brightness-110 disabled:opacity-60"
          >
            {isLast ? (status === 'sending' ? t('sending') : t('send')) : t('next')}
          </button>
          <div className="ml-auto flex items-center gap-3 text-sm text-[color:var(--brief-muted)]">
            <div className="h-2 w-28 overflow-hidden rounded-full bg-[color:var(--brief-line)]" aria-hidden="true">
              <div
                className="h-full rounded-full bg-[color:var(--brief-accent)] transition-[width] duration-300"
                style={{ width: `${((page + 1) / total) * 100}%` }}
              />
            </div>
            <span>{t('pageOf', { current: page + 1, total })}</span>
          </div>
        </div>
      </form>
    </div>
  );
}

function QuestionCard({
  question: q,
  answer,
  error,
  onChange,
}: {
  question: BriefQuestion;
  answer: Answer;
  error?: 'required' | 'invalid';
  onChange: (a: Answer) => void;
}) {
  const t = useTranslations('brief');
  const update = (next: Answer) => onChange({ ...next, help: answer.help });
  const choice = isChoiceQuestion(q);
  const allowOther = choice && q.allowOther !== false;
  const images = choice ? q.images : undefined;
  const recommended = choice ? q.recommended : undefined;
  const note = (choice && q.recommendedNote) || t('recommendedNote');
  const hintId = q.hint ? `hint-${q.id}` : undefined;
  const inputType = (['email', 'tel', 'url', 'number', 'date'] as const).find((type) => type === q.type) ?? 'text';

  function pick(option: string) {
    if (q.type === 'single') {
      update({ selected: [option], text: '' });
    } else {
      const selected = answer.selected.includes(option)
        ? answer.selected.filter((o) => o !== option)
        : [...answer.selected, option];
      update({ ...answer, selected });
    }
  }

  function setOther(text: string) {
    update(q.type === 'single' ? { selected: [], text } : { ...answer, text });
  }

  return (
    <div
      id={`q-${q.id}`}
      className={cn(card, 'scroll-mt-6', error && 'border-[color:var(--brief-error)]')}
      role={choice ? (q.type === 'single' ? 'radiogroup' : 'group') : undefined}
      aria-labelledby={`label-${q.id}`}
      aria-describedby={hintId}
    >
      <label id={`label-${q.id}`} htmlFor={choice ? undefined : `in-${q.id}`} className="block text-base font-medium">
        {q.text}
        {q.required && <span className="ml-1 text-[color:var(--brief-error)]">*</span>}
      </label>
      {q.hint && (
        <p id={hintId} className="mt-2 whitespace-pre-line text-pretty text-sm leading-relaxed text-[color:var(--brief-muted)]">
          {q.hint}
        </p>
      )}

      <div className="mt-4">
        {choice && images && (
          <div className="mb-2 grid gap-4 sm:grid-cols-2">
            {q.options.map((option, i) => {
              const on = answer.selected.includes(option);
              return (
                <div
                  key={option}
                  className={cn(
                    'overflow-hidden rounded-lg border-2 transition',
                    on ? 'border-[color:var(--brief-accent)]' : 'border-[color:var(--brief-line)]',
                  )}
                >
                  <a href={images[i]} target="_blank" rel="noopener noreferrer" className="block bg-[color:var(--brief-hover)]">
                    {/* eslint-disable-next-line @next/next/no-img-element -- static screenshots, no optimisation needed */}
                    <img
                      src={images[i]}
                      alt={option}
                      loading="lazy"
                      width={1440}
                      height={900}
                      className="aspect-[16/10] h-auto w-full object-cover object-top"
                    />
                  </a>
                  <label className="flex min-h-11 cursor-pointer items-center gap-3 px-3 py-2 text-[15px]">
                    <input
                      type={q.type === 'single' ? 'radio' : 'checkbox'}
                      name={q.id}
                      checked={on}
                      onChange={() => pick(option)}
                      className="h-5 w-5 shrink-0 cursor-pointer accent-[color:var(--brief-accent)]"
                    />
                    {option}
                    {recommended?.includes(option) && <RecommendedMark id={`${q.id}-${option}`} note={note} />}
                  </label>
                </div>
              );
            })}
          </div>
        )}

        {choice && (
          <div className="flex flex-col">
            {!images && q.options.map((option) => (
              <label key={option} className="flex min-h-11 cursor-pointer items-center gap-3 py-1.5 text-[15px]">
                <input
                  type={q.type === 'single' ? 'radio' : 'checkbox'}
                  name={q.id}
                  checked={answer.selected.includes(option)}
                  onChange={() => pick(option)}
                  className="h-5 w-5 shrink-0 cursor-pointer accent-[color:var(--brief-accent)]"
                />
                {option}
                {recommended?.includes(option) && <RecommendedMark id={`${q.id}-${option}`} note={note} />}
              </label>
            ))}
            {allowOther && (
              <label className="flex min-h-11 items-center gap-3 py-1.5 text-[15px]">
                <input
                  type={q.type === 'single' ? 'radio' : 'checkbox'}
                  name={q.id}
                  checked={!!answer.text.trim()}
                  readOnly
                  tabIndex={-1}
                  aria-hidden="true"
                  className="h-5 w-5 shrink-0 accent-[color:var(--brief-accent)]"
                />
                <span className="shrink-0">{t('other')}</span>
                <input
                  type="text"
                  value={answer.text}
                  onChange={(e) => setOther(e.target.value)}
                  placeholder={q.placeholder}
                  aria-label={`${q.text}: ${t('other')}`}
                  className={cn(field, 'py-1')}
                />
              </label>
            )}
          </div>
        )}

        {q.type === 'textarea' && (
          <textarea
            id={`in-${q.id}`}
            value={answer.text}
            onChange={(e) => update({ selected: [], text: e.target.value })}
            placeholder={q.placeholder ?? t('textPlaceholder')}
            rows={3}
            className={cn(field, 'min-h-24 resize-y [field-sizing:content]')}
          />
        )}

        {!choice && q.type !== 'textarea' && (
          <input
            id={`in-${q.id}`}
            data-q={q.id}
            type={inputType}
            value={answer.text}
            onChange={(e) => update({ selected: [], text: e.target.value })}
            placeholder={q.placeholder ?? t('textPlaceholder')}
            autoComplete={q.type === 'email' ? 'email' : q.type === 'tel' ? 'tel' : 'off'}
            aria-invalid={!!error}
            className={cn(field, 'sm:max-w-md')}
          />
        )}
      </div>

      <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
        {error ? (
          <p className="text-sm text-[color:var(--brief-error)]" role="alert">
            {error === 'required' ? t('required') : t('invalid')}
          </p>
        ) : q.type === 'single' && !q.required && !isEmpty(answer) ? (
          <button
            type="button"
            onClick={() => update(EMPTY)}
            className="text-sm font-medium text-[color:var(--brief-muted)] hover:text-[color:var(--brief-ink)]"
          >
            {t('clear')}
          </button>
        ) : (
          <span />
        )}
        <button
          type="button"
          aria-pressed={!!answer.help}
          onClick={() => onChange({ ...answer, help: !answer.help })}
          className={cn(
            'inline-flex min-h-9 items-center gap-1.5 rounded-full border px-3 text-sm transition',
            answer.help
              ? 'border-[color:var(--brief-accent)] bg-[color:var(--brief-accent)] text-white'
              : 'border-[color:var(--brief-line)] text-[color:var(--brief-muted)] hover:border-[color:var(--brief-accent)] hover:text-[color:var(--brief-ink)]',
          )}
        >
          <MessageCircleQuestion className="h-4 w-4" aria-hidden="true" />
          {answer.help ? t('helpOn') : t('helpOff')}
        </button>
      </div>
    </div>
  );
}

// A button inside a <label> does not toggle the label's input, so the tooltip can be opened by tap
// without picking the option. Hover alone would never reach touch screens.
function RecommendedMark({ id, note }: { id: string; note: string }) {
  const t = useTranslations('brief');
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLSpanElement>(null);
  const tipId = `tip-${id.replace(/\W+/g, '-')}`;

  // iOS Safari does not focus buttons on tap, so blur never closes it there: close on any outside tap.
  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => {
      if (!rootRef.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('pointerdown', onDown);
    return () => document.removeEventListener('pointerdown', onDown);
  }, [open]);

  return (
    <span
      ref={rootRef}
      className="relative inline-flex"
      onMouseEnter={() => setOpen(true)}
      onMouseLeave={() => setOpen(false)}
    >
      <button
        type="button"
        aria-label={t('recommended')}
        aria-describedby={open ? tipId : undefined}
        aria-expanded={open}
        onClick={() => setOpen(true)}
        onFocus={() => setOpen(true)}
        onBlur={() => setOpen(false)}
        onKeyDown={(e) => e.key === 'Escape' && setOpen(false)}
        className="inline-flex h-7 items-center gap-1 rounded-full bg-[color:var(--brief-hover)] px-2 text-xs font-medium text-[color:var(--brief-accent)]"
      >
        <ThumbsUp className="h-3.5 w-3.5" aria-hidden="true" />
        {t('recommended')}
      </button>
      {open && (
        <span
          id={tipId}
          role="tooltip"
          className="absolute bottom-full left-0 z-20 mb-2 w-64 rounded-lg bg-[color:var(--brief-ink)] px-3 py-2 text-sm font-normal leading-snug text-white shadow-lg sm:w-72"
        >
          {note}
        </span>
      )}
    </span>
  );
}
