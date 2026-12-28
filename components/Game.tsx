'use client';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { api } from '@/lib/api';
import { MIN_ANSWERS, MIN_PLAYERS } from '@/lib/compare';
import { LANGUAGES, TEXT, type Lang } from '@/lib/i18n';
import { RED, act, askCrowd, idleCrowd, matchCrowd, rankCrowd, shareCrowd, sceneOf, answerCrowd, showCrowd, waitCrowd } from '@/lib/crowd';
import { QUESTIONS, besideNumber, firstRound, isOpen, narrow, optionIndex, translate, type Question } from '@/lib/questions';
import { toNumber } from '@/lib/numbers';
import { reveal } from '@/lib/reveal';
import { Sound } from '@/lib/sound';
import { rarest, summary, type View } from '@/lib/summary';
import type { Answers, Others, Results, Tally } from '@/lib/types';
import { BigNumber, calm } from './BigNumber';
import { CardPanel } from './Card';
import { Crowd, Hero, Sprite } from './People';
import { AnswersPanel, MatchPanel, RankPanel, WaitPanel } from './ResultPanels';

type Screen = 'start' | 'consent' | 'ask' | 'show' | 'done' | 'rank' | 'match' | 'wait' | 'answers' | 'share';
const SKIPPED = 'rarerme-skipped', MUTED = 'rarerme-muted', LANGUAGE = 'rarerme-language';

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
  const [lang, setLang] = useState<Lang>('en');
  const [ready, setReady] = useState(false);
  const [answers, setAnswers] = useState<Answers>({});
  const [personalOk, setPersonalOk] = useState<boolean | null>(null);
  const [skipped, setSkipped] = useState<string[]>([]);
  const [i, setI] = useState(0);
  /** Going through every question again, not just the open ones. */
  const [again, setAgain] = useState(false);
  /** How many other people answered each question. Null until known. */
  const [others, setOthers] = useState<Others | null>(null);
  /** Which answer you are trying on while the question waits. */
  const [turn, setTurn] = useState(0);
  const [tally, setTally] = useState<Tally | null>(null);
  const [results, setResults] = useState<Results | null>(null);
  const [step, setStep] = useState(0);
  const [view, setView] = useState<View>('players');
  const [row, setRow] = useState(0);
  const [muted, setMuted] = useState(false);
  const [pressed, setPressed] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<'' | 'unreachable' | 'failed' | 'numberWrong'>('');
  const [number, setNumber] = useState('');
  const [confirm, setConfirm] = useState(false);
  const soundRef = useRef<Sound>(null);
  const sound = () => (soundRef.current ??= new Sound());
  const heading = useRef<HTMLHeadingElement>(null);

  const list = useMemo(() => (personalOk === false ? QUESTIONS.filter((q) => !q.personal) : QUESTIONS), [personalOk]);
  const text = TEXT[lang];
  const whole = translate(list[Math.min(i, list.length - 1)], lang);
  // Once answered, an open question is your answer against all the others.
  const q = useMemo(() => (tally ? narrow(whole, answers[whole.id], lang) : whole), [whole, tally, answers, lang]);
  const answered = list.filter((x) => answers[x.id]).length;
  const first = firstRound(list);
  const open = (a: Answers, s: string[]) => list.findIndex((x) => !a[x.id] && !s.includes(x.id));

  const load = useCallback(async () => {
    setError('');
    try {
      const [me, counts] = await Promise.all([api.me(), api.others()]);
      setOthers(counts);
      setAnswers(me.answers);
      setPersonalOk(me.personalOk);
      setReady(true);
    } catch {
      setError('unreachable');
    }
  }, []);
  useEffect(() => {
    const chosen = saved.get(LANGUAGE);
    const browser = navigator.language.toLowerCase().startsWith('pt') ? 'pt' : 'en';
    setLang(chosen === 'en' || chosen === 'pt' ? chosen : browser);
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
  useEffect(() => {
    document.documentElement.lang = LANGUAGES.find((l) => l.id === lang)!.tag;
    document.title = TEXT[lang].title;
  }, [lang]);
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
      setError('failed');
    }
    setBusy(false);
    setPressed(null);
  }

  function ask(at: number, ok = personalOk) {
    setI(at);
    setTally(null);
    setTurn(0);
    const typed = toNumber(answers[list[at].id] ?? '') ?? '';
    setNumber(lang === 'pt' ? typed.replace('.', ',') : typed);
    setError('');
    if (list[at].personal && ok == null) return setScreen('consent');
    sound().ask(list[at].id);
    setScreen('ask');
  }
  function begin(everything: boolean) {
    // People may have played since this page was opened. If this fails, the earlier counts stay.
    api.others().then(setOthers, () => {});
    const at = everything ? 0 : open(answers, skipped);
    setAgain(everything);
    if (at >= 0) return ask(at);
    // Nothing open but the skipped ones: offer those again.
    saved.set(SKIPPED, '');
    setSkipped([]);
    ask(Math.max(0, open(answers, [])));
  }
  /** The question after this one, or null at the end of a round, where the results come first. */
  function following(skips = skipped) {
    let at = i + 1;
    if (!again) while (at < list.length && (answers[list[at].id] || skips.includes(list[at].id))) at++;
    return at >= list.length || (!again && i < first && at >= first) ? null : at;
  }
  function advance(skips = skipped) {
    const at = following(skips);
    if (at != null) return ask(at);
    setTally(null);
    setScreen(answered ? 'done' : 'start');
  }
  const pick = (option: string) =>
    attempt(async () => {
      const mine = narrow(q, option, lang), k = optionIndex(mine, option), like = mine.scenes?.[k] ?? k;
      setPressed(k);
      sound().tap(q.id, like);
      const t = await api.answer(q.id, option);
      setAnswers((a) => ({ ...a, [q.id]: option }));
      setTally(t);
      setOthers((o) => ({ ...o, [q.id]: t.total - 1 }));
      setScreen('show');
      sound().show(q.id, like, reveal(mine, k, t, lang).pct, optionIndex(q, option) < 0 ? option : undefined);
    });
  function pickNumber() {
    const n = toNumber(number, lang === 'pt');
    if (n == null) return setError('numberWrong');
    void pick(n);
  }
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
      const after = QUESTIONS.slice(QUESTIONS.findIndex((x) => x.id === q.id));
      const at = rest.findIndex((x) => after.includes(x) && (again || (!answers[x.id] && !skipped.includes(x.id))));
      if (at < 0) return setScreen(answered ? 'done' : 'start');
      setI(at);
      sound().ask(rest[at].id);
      setScreen('ask');
    });

  const rows = useMemo(() => (results ? summary(answers, results, lang) : []), [results, answers, lang]);
  const shown = rarest(rows, view);
  /** With few players the first result is your rarest answer. Personal ones only if there is nothing else. */
  const leading = results && results.players < MIN_PLAYERS ? (rows.find((x) => !x.q.personal) ?? rows[0]) : null;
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
  function showCard() {
    setScreen('share');
    sound().self();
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
  function choose(l: Lang) {
    setLang(l);
    saved.set(LANGUAGE, l);
  }
  function mute() {
    setMuted(!muted);
    saved.set(MUTED, muted ? '' : '1');
    sound().setMuted(!muted);
  }

  const before = others?.[q.id] ?? 0, few = before + 1 < MIN_PLAYERS;
  useEffect(() => {
    if (screen !== 'ask' || !few || calm()) return;
    const t = setInterval(() => setTurn((x) => x + 1), 1900);
    return () => clearInterval(t);
  }, [screen, i, few]);

  const k = tally ? optionIndex(q, answers[q.id]) : -1;
  const r = tally && k >= 0 ? reveal(q, k, tally, lang) : null;
  const people = useMemo(() => {
    if (screen === 'ask') return askCrowd(q, before, turn);
    if (screen === 'show' && r && tally) return showCrowd(q, k, tally);
    if (screen === 'rank' && results?.rank != null) return leading ? shareCrowd(leading) : rankCrowd(results.rank);
    if (screen === 'match' && results) return matchCrowd(results, step);
    if (screen === 'wait' && results) return waitCrowd(results.players);
    if (screen === 'answers' && shown[row]) return answerCrowd(shown[row], view);
    return idleCrowd();
  }, [screen, q, before, turn, tally, results, step, view, row, rows]);

  const typed = narrow(translate(QUESTIONS.find(isOpen)!, lang), answers[QUESTIONS.find(isOpen)!.id], lang).options[0].label;
  const left = list.length - answered;
  const last = following() == null;
  /** The first question still open, and how many there are. In the second round they are called new. */
  const at = open(answers, skipped), waiting = list.filter((x) => !answers[x.id] && !skipped.includes(x.id)).length;
  const inQuestion = screen === 'ask' || screen === 'show';

  return (
    <main className="stage" data-screen={screen}>
      <Sprite typed={typed} />
      <header>
        <div className="brand">
          <span className="logo">RarerMe</span>
          <button className="icon" onClick={mute} aria-label={muted ? text.soundOn : text.soundOff}>
            <svg width="22" height="22" viewBox="0 0 22 22" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M3 8.5v5h3.5L11 17V5L6.5 8.5z" fill="currentColor" />
              <path d={muted ? 'M15 8.5l5 5M20 8.5l-5 5' : 'M14.5 8a4.2 4.2 0 0 1 0 6M17 5.5a7.8 7.8 0 0 1 0 11'} />
            </svg>
          </button>
          {inQuestion && <span className="count">{text.place(i + 1, i < first ? first : list.length)}</span>}
        </div>
        <div className="tools">
          {screen === 'ask' && <button className="text" onClick={skip} disabled={busy}>{text.skip}</button>}
          {screen === 'share' && <button className="text" onClick={() => setScreen('start')}>{text.back}</button>}
          {screen === 'start' && (
            <div className="languages" role="group" aria-label={text.language}>
              {LANGUAGES.map((l) => <button key={l.id} lang={l.tag} aria-pressed={l.id === lang} onClick={() => choose(l.id)}>{l.name}</button>)}
            </div>
          )}
        </div>
      </header>

      {screen === 'share' ? (
        <CardPanel lang={lang} rows={rows} results={results!}>
          {left > 0 && <button className="text" onClick={() => begin(false)}>{text.more(left)}</button>}
        </CardPanel>
      ) : (
        <>
          <section className="panel">
          {screen === 'start' && (
              <>
                <h1 className="title">{text.how}</h1>
                {!ready ? (
                  error ? <button className="dark" onClick={load}>{text.tryAgain}</button> : <p className="lead">{text.moment}</p>
                ) : confirm ? (
                  <>
                    <p className="lead">{text.deleteAsk}</p>
                    <button className="dark" onClick={() => leave(false)} disabled={busy}>{text.deleteYes}</button>
                    <button className="light" onClick={() => setConfirm(false)}>{text.deleteNo}</button>
                  </>
                ) : answered ? (
                  <>
                    <p className="lead">{text.welcome(answered, at >= 0 && at < first ? first : list.length)}</p>
                    {left > 0 && <button className="dark" onClick={() => begin(false)}>{at >= first ? text.newOnes(waiting) : text.carryOn}</button>}
                    <button className={left > 0 ? 'light' : 'dark'} onClick={showResults} disabled={busy}>{text.seeResult}</button>
                    <div className="links">
                      <button className="text" onClick={() => begin(true)}>{text.change}</button>
                      <button className="text" onClick={() => leave(true)} disabled={busy}>{text.newPlayer}</button>
                      <button className="text" onClick={() => setConfirm(true)}>{text.delete}</button>
                    </div>
                  </>
                ) : (
                  <>
                    <p className="lead">{text.intro(first)}</p>
                    <button className="dark" onClick={() => begin(false)}>{text.findOut}</button>
                    <p className="note">{text.privacy}</p>
                  </>
                )}
              </>
            )}
            {screen === 'consent' && (
              <>
                <h1 ref={heading} tabIndex={-1}>{text.personal}</h1>
                <p className="note">{text.personalWhy}</p>
                <button className="dark push" onClick={() => consent(true)} disabled={busy}>{text.personalYes}</button>
                <button className="light" onClick={() => consent(false)} disabled={busy}>{text.personalNo}</button>
              </>
            )}
            {screen === 'ask' && (
              <>
                <h1 ref={heading} tabIndex={-1}>{q.text}</h1>
                <p className="note who">{before === 0 ? text.firstToAnswer : few ? text.andOthers(before) : text.haveAnswered(before)}</p>
                {isOpen(q) ? (
                  <form className="number" onSubmit={(e) => { e.preventDefault(); pickNumber(); }}>
                    <input inputMode="decimal" autoComplete="off" maxLength={14} aria-label={text.numberLabel} placeholder={text.numberHint}
                      value={number} onChange={(e) => { setNumber(e.target.value); setError(''); }} />
                    <button className="dark" disabled={busy || !number.trim()}>{text.numberGo}</button>
                    {besideNumber(q).map((o) => <button key={o.id} type="button" className="light" onClick={() => pick(o.id)} disabled={busy}>{o.label}</button>)}
                  </form>
                ) : (
                  <div className={`options ${optionLayout(q)}`} style={{ '--h': q.options.length > 6 ? '46px' : '54px' } as React.CSSProperties}>
                    {q.options.map((o, j) => (
                      <button key={`${q.id}.${o.id}`} className={pressed === j ? 'light pressed' : 'light'} onClick={() => pick(o.id)} disabled={busy}>{o.label}</button>
                    ))}
                  </div>
                )}
              </>
            )}
            {screen === 'show' && r && (
              <>
                <Hero key={q.id} figure={act(sceneOf(q).o[k], k, RED, '#ffffff', 150)} sun={!!sceneOf(q).sun} ruler={!!sceneOf(q).ruler} />
                <h1 ref={heading} tabIndex={-1} className="result">
                  <BigNumber key={q.id} lang={lang} text={r.big} />
                  <span className="say">{r.line}</span>
                </h1>
                <p className="note">{r.note}</p>
                <div className="pair push">
                  <button className="dark" onClick={() => advance()}>{last ? text.seeResult : text.next}</button>
                  {!last && answered >= MIN_ANSWERS && <button className="light" onClick={showResults} disabled={busy}>{text.myResult}</button>}
                </div>
              </>
            )}
            {screen === 'done' && (
              <>
                <h1 ref={heading} tabIndex={-1} className="title">{text.done(answered)}</h1>
                <p className="lead">{text.whereYouStand}</p>
                <button className="dark push" onClick={showResults} disabled={busy}>{text.seeRare}</button>
                {at >= first && <button className="light" onClick={() => begin(false)}>{text.newOnes(waiting)}</button>}
              </>
            )}
            {screen === 'rank' && results && <RankPanel lang={lang} results={results} rarest={leading} toCard={showCard} next={showMatches} />}
            {screen === 'wait' && results && <WaitPanel lang={lang} results={results} answered={answered} toCard={showCard} next={() => showAnswers('players')} />}
            {screen === 'match' && results && <MatchPanel lang={lang} results={results} answers={answers} step={step} toCard={showCard} next={() => showAnswers('players')} />}
            {screen === 'answers' && (
              <AnswersPanel
                lang={lang}
                rows={rows} shown={shown} view={view} selected={row}
                select={(j) => { setRow(j); sound().row(shown[j].q.id); }}
                change={(v) => { sound().turn(); showAnswers(v); }}
                next={showCard}
              />
            )}
            {error && <p className="error" role="alert">{text[error]}</p>}
          </section>
          <Crowd people={people} scene={`${screen}-${inQuestion ? q.id : ''}-${screen === 'answers' ? view + row : ''}${screen === 'ask' ? turn : ''}`} loop={screen === 'ask' && !few}
            over={screen === 'show' && k >= 0 ? sceneOf(q).o[k].over : undefined} />
        </>
      )}
    </main>
  );
}
