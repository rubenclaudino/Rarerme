'use client';
import type { ReactNode } from 'react';
import { MIN_ANSWERS, MIN_PLAYERS } from '@/lib/compare';
import type { Self } from '@/lib/crowd';
import { TEXT, percent, thousands, type Lang } from '@/lib/i18n';
import { optionIndex, question, translate } from '@/lib/questions';
import type { Row, View } from '@/lib/summary';
import type { Answers, Results } from '@/lib/types';
import { BigNumber } from './BigNumber';
import { RareSelf } from './People';

/* The results screens. The layout follows the prototype, which is still being reviewed. */

export function RankPanel({ lang, results, self, next }: { lang: Lang; results: Results; self: Self; next: () => void }) {
  const t = TEXT[lang], r = results.rank!, rare = r >= 50, others = results.players - 1;
  const many = results.players >= MIN_PLAYERS;
  return (
    <>
      <RareSelf self={self} className="corner low hero" />
      <div aria-live="polite" className="result">
        <span className="say">{rare ? t.rarerThan : t.fitBetter}</span>
        <BigNumber lang={lang} text={many ? `${rare ? r : 100 - r}%` : t.of(rare ? results.below : results.above, others)} ms={1300} />
        <span className="say">{many ? t.ofPlayers : t.ofOthers(others)}</span>
      </div>
      <p className="note">{t.outOf(results.players)}</p>
      <button className="dark push" onClick={next}>{t.whoElse}</button>
    </>
  );
}

/** Before a rank is possible: too few answers, or nobody to compare with. */
export function WaitPanel({ lang, results, answered, next }: { lang: Lang; results: Results; answered: number; next: () => void }) {
  const t = TEXT[lang], more = MIN_ANSWERS - answered;
  return (
    <>
      <div aria-live="polite" className="result">
        <span className="say">{t.youArePlayer}</span>
        <BigNumber lang={lang} text={thousands(results.number, lang)} />
        <span className="say">{more > 0 ? t.answerMore(more) : results.players === 1 ? t.needOther : t.allEqual}</span>
      </div>
      <button className="dark push" onClick={next}>{t.seeRarest}</button>
    </>
  );
}

export function MatchPanel({ lang, results, answers, step, next }: { lang: Lang; results: Results; answers: Answers; step: number; next: () => void }) {
  const t = TEXT[lang];
  const { steps, players } = results;
  const last = steps.length, left = step ? steps[step - 1].left : players - 1, end = step === last;
  const lines = steps.slice(0, step).map((s, j) => {
    const q = translate(question(s.question)!, lang), me = q.options[optionIndex(q, answers[q.id])].me;
    return { text: j ? t.and(me) : me, n: s.left ? t.others(s.left) : t.justYou };
  });
  const cut = lines.length - 5;
  const shown = cut > 0 ? [{ text: t.firstAnswers(cut + 1), n: lines[cut].n }, ...lines.slice(cut + 1)] : lines;
  const each = Math.round(players / 100);
  return (
    <>
      <div>
        <span className="match" aria-live="polite">{end && !left ? t.onlyYouTitle : t.others(left)}</span>
        <span className="matchsay">
          {!end ? (step ? t.sameSoFar : t.havePlayed) : left ? t.sameAsYou : last === 1 ? t.oneAnswer : t.fewAnswers(last)}
        </span>
        {shown.map((l) => <div key={l.text} className="line rowin"><span>{l.text}</span><span>{l.n}</span></div>)}
      </div>
      <div className="foot-note push">
        {each > 1 && <p className="note">{t.standsFor(each)}</p>}
        <button className="dark" onClick={next}>{t.seeRarest}</button>
      </div>
    </>
  );
}

export function AnswersPanel(p: {
  lang: Lang; rows: Row[]; shown: Row[]; view: View; selected: number;
  select: (j: number) => void; change: (v: View) => void; next: () => void;
}) {
  const t = TEXT[p.lang], surveys = p.view === 'surveys';
  const without = p.rows.filter((r) => r.survey == null).length;
  const note = surveys
    ? !p.shown.length ? t.noSurveys : without ? t.withoutSurvey(without) : ''
    : t.countedAll(Math.max(...p.rows.map((r) => r.total)));
  return (
    <>
      <div className="tabs">
        <button aria-pressed={!surveys} onClick={() => p.change('players')}>{t.players}</button>
        <button aria-pressed={surveys} onClick={() => p.change('surveys')}>{t.surveys}</button>
      </div>
      <div className="rows">
        {p.shown.map((r, j) => (
          <button key={r.q.id} aria-pressed={j === p.selected} onClick={() => p.select(j)}>
            <span>
              <b>{r.me}</b>
              {surveys && <small>{r.q.survey!.place}. {t.playersToo(percent(r.pct, p.lang))}</small>}
            </span>
            <strong>{percent(surveys ? r.survey! : r.pct, p.lang)}</strong>
          </button>
        ))}
      </div>
      <div className="foot-note push">
        {note && <p className="note">{note}</p>}
        <button className="dark" onClick={p.next}>{t.meetSelf}</button>
      </div>
    </>
  );
}

export function SharePanel({ lang, rows, results, self, children }: { lang: Lang; rows: Row[]; results: Results; self: Self; children: ReactNode }) {
  const t = TEXT[lang], top = rows[0];
  const many = top.total >= MIN_PLAYERS;
  const from =
    results.rank != null && results.rank >= 50 && results.players >= MIN_PLAYERS ? t.rarerShare(results.rank, results.players) : t.among(top.total);
  return (
    <section className="share">
      <span className="say">{t.iAm}</span>
      <span className="one">{many ? t.oneIn(Math.round(100 / top.pct)) : t.of(top.count, top.total)}</span>
      <span className="say">{top.me}</span>
      <p className="note">{from}</p>
      <RareSelf self={self} className="me hop" label={t.selfLabel} />
      <div className="floor" />
      {children}
    </section>
  );
}
