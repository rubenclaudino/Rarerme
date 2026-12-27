'use client';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { api } from '@/lib/api';
import { MIN_ANSWERS } from '@/lib/compare';
import { RED, SCENES, act, askCrowd, idleCrowd, matchCrowd, rankCrowd, rareSelf, answerCrowd, showCrowd, waitCrowd } from '@/lib/crowd';
import { QUESTIONS, optionIndex, type Question } from '@/lib/questions';
import { reveal } from '@/lib/reveal';
import { Sound } from '@/lib/sound';
import { rarest, summary, type View } from '@/lib/summary';
import type { Answers, Results, Tally } from '@/lib/types';
import { BigNumber, calm } from './BigNumber';
import { Crowd, Hero, RareSelf, Sprite } from './People';
import { AnswersPanel, MatchPanel, RankPanel, SharePanel, WaitPanel } from './ResultPanels';

type Screen = 'start' | 'consent' | 'ask' | 'show' | 'done' | 'rank' | 'match' | 'wait' | 'answers' | 'share';
const SKIPPED = 'rarerme-skipped', MUTED = 'rarerme-muted';

/** Storage can be blocked by the browser. The game works without it. */
const saved = {
  get: (k: string) => { try { return localStorage.getItem(k); } catch { return null; } },
  set: (k: string, v: string) => { try { localStorage.setItem(k, v); } catch { /* not kept */ } },
};

/** More columns for more answers, and smaller text when the labels are long. */
function optionLayout(q: Question) {
  const cols = q.options.length > 8 ? 'three' : q.options.length > 3 ? 'two' : '';
  const longest = Math.max(...q.options.map((o) => o.label.length));
  return `${cols} ${longest > (cols ? 30 : 40) ? 'longest' : cols && longest > 13 ? 'long' : ''}`;
}

export function Game() {
  const [screen, setScreen] = useState<Screen>('start');
  const [ready, setReady] = useState(false);
  const [answers, setAnswers] = useState<Answers>({});
  const [personalOk, setPersonalOk] = useState<boolean | null>(null);
  const [skipped, setSkipped] = useState<string[]>([]);
  const [i, setI] = useState(0);
  /** Going through every question again, not just the open ones. */
  const [again, setAgain] = useState(false);
  const [tally, setTally] = useState<Tally | null>(null);
  const [results, setResults] = useState<Results | null>(null);
  const [step, setStep] = useState(0);
  const [view, setView] = useState<View>('players');
  const [row, setRow] = useState(0);
  const [muted, setMuted] = useState(false);
  const [pressed, setPressed] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [confirm, setConfirm] = useState(false);
  const soundRef = useRef<Sound>(null);
  const sound = () => (soundRef.current ??= new Sound());
  const heading = useRef<HTMLHeadingElement>(null);

  const list = useMemo(() => (personalOk === false ? QUESTIONS.filter((q) => !q.personal) : QUESTIONS), [personalOk]);
  const q = list[Math.min(i, list.length - 1)];
  const answered = list.filter((x) => answers[x.id]).length;
  const open = (a: Answers, s: string[]) => list.findIndex((x) => !a[x.id] && !s.includes(x.id));

  const load = useCallback(async () => {
    setError('');
    try {
      const me = await api.me();
      setAnswers(me.answers);
      setPersonalOk(me.personalOk);
      setReady(true);
    } catch {
      setError('Could not reach RarerMe.');
    }
  }, []);
  useEffect(() => {
    const m = saved.get(MUTED) === '1';
    setMuted(m);
    sound().setMuted(m);
    sound().prepareInterface();
    setSkipped((saved.get(SKIPPED) ?? '').split(',').filter(Boolean));
    void load();
    return () => {
      soundRef.current?.close();
      soundRef.current = null;
    };
  }, [load]);
  // Load the sounds for this question and the next one.
  useEffect(() => {
    const from = screen === 'start' ? Math.max(0, open(answers, skipped)) : i;
    list.slice(from, from + 2).forEach((x) => sound().prepare(x.id));
  }, [i, screen === 'start', list, ready]);
  // Keyboard and screen reader users land on each new question.
  useEffect(() => {
    if (screen !== 'start') heading.current?.focus({ preventScroll: true });
  }, [screen, i]);

  /** Runs a request, and says so on screen if it fails. */
  async function attempt(work: () => Promise<void>) {
    if (busy) return;
    setBusy(true);
    setError('');
    try {
      await work();
    } catch (e) {
      console.error(e);
      setError('That did not go through. Please try again.');
    }
    setBusy(false);
    setPressed(null);
  }

  function ask(at: number, ok = personalOk) {
    setI(at);
    setTally(null);
    if (list[at].personal && ok == null) return setScreen('consent');
    sound().ask(list[at].id);
    setScreen('ask');
  }
  function begin(everything: boolean) {
    const at = everything ? 0 : open(answers, skipped);
    setAgain(everything);
    if (at >= 0) return ask(at);
    // Nothing open but the skipped ones: offer those again.
    saved.set(SKIPPED, '');
    setSkipped([]);
    ask(Math.max(0, open(answers, [])));
  }
  function advance(skips = skipped) {
    let at = i + 1;
    if (!again) while (at < list.length && (answers[list[at].id] || skips.includes(list[at].id))) at++;
    if (at < list.length) return ask(at);
    setTally(null);
    setScreen(answered ? 'done' : 'start');
  }
  const pick = (k: number) =>
    attempt(async () => {
      setPressed(k);
      sound().tap(q.id, k);
      const t = await api.answer(q.id, q.options[k].id);
      setAnswers((a) => ({ ...a, [q.id]: q.options[k].id }));
      setTally(t);
      setScreen('show');
      sound().show(q.id, k, reveal(q, k, t).pct);
    });
  function skip() {
    const next = answers[q.id] ? skipped : [...new Set([...skipped, q.id])];
    saved.set(SKIPPED, next.join(','));
    setSkipped(next);
    advance(next);
  }
  const consent = (ok: boolean) =>
    attempt(async () => {
      await api.consent(ok);
      setPersonalOk(ok);
      if (ok) return ask(i, true);
      // The list is about to lose its personal questions, so find the same place in the shorter one.
      const rest = QUESTIONS.filter((x) => !x.personal);
      const after = QUESTIONS.slice(QUESTIONS.indexOf(q));
      const at = rest.findIndex((x) => after.includes(x) && (again || (!answers[x.id] && !skipped.includes(x.id))));
      if (at < 0) return setScreen(answered ? 'done' : 'start');
      setI(at);
      sound().ask(rest[at].id);
      setScreen('ask');
    });

  const rows = useMemo(() => (results ? summary(answers, results) : []), [results, answers]);
  const shown = rarest(rows, view);
  const showResults = () =>
    attempt(async () => {
      const r = await api.results();
      if (!r) throw new Error('No answers stored for this player');
      const all = summary(answers, r);
      sound().prepareResults([...all.slice(0, 5), ...rarest(all, 'surveys')].map((x) => x.q.id));
      setResults(r);
      if (r.rank != null) {
        setScreen('rank');
        sound().rank(all.map((x) => x.q.id), 100 - r.rank);
      } else {
        setScreen('wait');
        sound().wait(r.players);
      }
    });
  function showMatches() {
    setStep(calm() ? results!.steps.length : 0);
    setScreen('match');
    sound().step(0, results!.steps.length);
  }
  useEffect(() => {
    if (screen !== 'match' || !results || step >= results.steps.length) return;
    const t = setTimeout(() => {
      setStep(step + 1);
      sound().step(step + 1, results.steps.length);
    }, results.steps.length > 5 ? 750 : 1050);
    return () => clearTimeout(t);
  }, [screen, step, results]);
  function showAnswers(v: View) {
    setView(v);
    setRow(0);
    setScreen('answers');
    const first = rarest(rows, v)[0];
    if (first) sound().row(first.q.id);
  }
  const leave = (keep: boolean) =>
    attempt(async () => {
      await api.leave(keep);
      saved.set(SKIPPED, '');
      setSkipped([]);
      setAnswers({});
      setPersonalOk(null);
      setResults(null);
      setConfirm(false);
      setI(0);
      setScreen('start');
    });
  function mute() {
    setMuted(!muted);
    saved.set(MUTED, muted ? '' : '1');
    sound().setMuted(!muted);
  }

  const k = tally ? optionIndex(q, answers[q.id]) : -1;
  const r = tally && k >= 0 ? reveal(q, k, tally) : null;
  const people = useMemo(() => {
    if (screen === 'ask') return askCrowd(q);
    if (screen === 'show' && r && tally) return showCrowd(q, k, r, tally);
    if (screen === 'rank' && results?.rank != null) return rankCrowd(results.rank);
    if (screen === 'match' && results) return matchCrowd(results, step);
    if (screen === 'wait' && results) return waitCrowd(results.players);
    if (screen === 'answers' && shown[row]) return answerCrowd(shown[row], view);
    return idleCrowd();
  }, [screen, q, tally, results, step, view, row]);
  const self = useMemo(() => rareSelf(rows, answers, screen === 'share'), [rows, answers, screen]);

  const left = list.length - answered;
  const last = again ? i === list.length - 1 : !list.slice(i + 1).some((x) => !answers[x.id] && !skipped.includes(x.id));
  const inQuestion = screen === 'ask' || screen === 'show';

  return (
    <main className="stage" data-screen={screen}>
      <Sprite />
      <header>
        <div className="brand">
          <span className="logo">RarerMe</span>
          <button className="icon" onClick={mute} aria-label={muted ? 'Turn sound on' : 'Turn sound off'}>
            <svg width="22" height="22" viewBox="0 0 22 22" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M3 8.5v5h3.5L11 17V5L6.5 8.5z" fill="currentColor" />
              <path d={muted ? 'M15 8.5l5 5M20 8.5l-5 5' : 'M14.5 8a4.2 4.2 0 0 1 0 6M17 5.5a7.8 7.8 0 0 1 0 11'} />
            </svg>
          </button>
          {inQuestion && <span className="count">{i + 1} of {list.length}</span>}
        </div>
        <div className="tools">
          {screen === 'ask' && <button className="text" onClick={skip} disabled={busy}>Skip</button>}
        </div>
      </header>

      {screen === 'share' ? (
        <SharePanel rows={rows} results={results!} self={self}>
          {left > 0 && <button className="dark" onClick={() => begin(false)}>Answer {left} more</button>}
          <button className={left > 0 ? 'text' : 'dark'} onClick={() => setScreen('start')}>Back to the start</button>
        </SharePanel>
      ) : (
        <>
          <section className="panel">
            {screen === 'start' && (
              <>
                <h1 className="title">How rare are you?</h1>
                {!ready ? (
                  error ? <button className="dark" onClick={load}>Try again</button> : <p className="lead">One moment...</p>
                ) : confirm ? (
                  <>
                    <p className="lead">Delete all your answers? This cannot be undone.</p>
                    <button className="dark" onClick={() => leave(false)} disabled={busy}>Delete my answers</button>
                    <button className="light" onClick={() => setConfirm(false)}>Keep them</button>
                  </>
                ) : answered ? (
                  <>
                    <p className="lead">Welcome back. You have answered {answered} of {list.length}.</p>
                    {left > 0 && <button className="dark" onClick={() => begin(false)}>Carry on</button>}
                    <button className={left > 0 ? 'light' : 'dark'} onClick={showResults} disabled={busy}>See my result</button>
                    <div className="links">
                      <button className="text" onClick={() => begin(true)}>Change answers</button>
                      <button className="text" onClick={() => leave(true)} disabled={busy}>New player</button>
                      <button className="text" onClick={() => setConfirm(true)}>Delete</button>
                    </div>
                  </>
                ) : (
                  <>
                    <p className="lead">Answer {list.length} quick questions and see how many people stand with you.</p>
                    <button className="dark" onClick={() => begin(false)}>Find out</button>
                    <p className="note">No account and no name. We store your answers to count them, with a cookie so you can come back or delete them.</p>
                  </>
                )}
              </>
            )}
            {screen === 'consent' && (
              <>
                <h1 ref={heading} tabIndex={-1}>Some questions are personal</h1>
                <p className="note">Things like your hair, injuries or diet can hint at your ethnicity, health or religion. May we store those answers too? They are only used to count how rare you are, never shown with your name, and you can delete them at any time.</p>
                <button className="dark push" onClick={() => consent(true)} disabled={busy}>Yes, include them</button>
                <button className="light" onClick={() => consent(false)} disabled={busy}>No, leave those out</button>
              </>
            )}
            {screen === 'ask' && (
              <>
                <h1 ref={heading} tabIndex={-1}>{q.text}</h1>
                <div className={`options ${optionLayout(q)}`} style={{ '--h': q.options.length > 6 ? '46px' : '54px' } as React.CSSProperties}>
                  {q.options.map((o, j) => (
                    <button key={`${q.id}.${o.id}`} className={pressed === j ? 'light pressed' : 'light'} onClick={() => pick(j)} disabled={busy}>{o.label}</button>
                  ))}
                </div>
              </>
            )}
            {screen === 'show' && r && (
              <>
                <Hero key={q.id} figure={act(SCENES[q.id].o[k], k, RED, '#ffffff', 150)} sun={!!SCENES[q.id].sun} ruler={!!SCENES[q.id].ruler} />
                <h1 ref={heading} tabIndex={-1} className="result">
                  <BigNumber key={q.id} text={r.big} />
                  <span className="say">{r.line}</span>
                </h1>
                <p className="note">{r.note}</p>
                <div className="pair push">
                  <button className="dark" onClick={() => advance()}>{last ? 'See my result' : 'Next question'}</button>
                  {!last && answered >= MIN_ANSWERS && <button className="light" onClick={showResults} disabled={busy}>My result</button>}
                </div>
              </>
            )}
            {screen === 'done' && (
              <>
                <h1 ref={heading} tabIndex={-1} className="title">{answered} answer{answered === 1 ? '' : 's'} done</h1>
                <p className="lead">Now see where you stand.</p>
                <button className="dark push" onClick={showResults} disabled={busy}>See how rare you are</button>
              </>
            )}
            {screen === 'rank' && results && <RankPanel results={results} self={self} next={showMatches} />}
            {screen === 'wait' && results && <WaitPanel results={results} answered={answered} next={() => showAnswers(rows.some((x) => x.survey != null) ? 'surveys' : 'players')} />}
            {screen === 'match' && results && <MatchPanel results={results} answers={answers} step={step} next={() => showAnswers('players')} />}
            {screen === 'answers' && (
              <AnswersPanel
                rows={rows} shown={shown} view={view} selected={row}
                select={(j) => { setRow(j); sound().row(shown[j].q.id); }}
                change={(v) => { sound().turn(); showAnswers(v); }}
                next={() => { setScreen('share'); sound().self(); }}
              />
            )}
            {error && <p className="error" role="alert">{error}</p>}
          </section>
          <Crowd people={people} scene={`${screen}-${inQuestion ? q.id : ''}-${screen === 'answers' ? view + row : ''}`} loop={screen === 'ask'}
            over={screen === 'show' && k >= 0 ? SCENES[q.id].o[k].over : undefined} />
        </>
      )}
    </main>
  );
}
