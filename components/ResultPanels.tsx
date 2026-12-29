'use client';
import { MIN_ANSWERS, MIN_BOARD, MIN_SHARED } from '@/lib/compare';
import { TEXT, percent, thousands, type Lang } from '@/lib/i18n';
import { narrow, optionIndex, question, translate } from '@/lib/questions';
import type { Row, View } from '@/lib/summary';
import type { Answers, Results } from '@/lib/types';
import { BigNumber } from './BigNumber';

/* The results screens. The layout follows the prototype, which is still being reviewed. */

/** What the player can do next, until every question is answered. */
type Play = { label: string; go: () => void } | null;

/** Another session first, then the card and the next result. The card is one tap away from every result. */
function Onward({ lang, play, toCard, more, next }: { lang: Lang; play: Play; toCard: () => void; more: string; next: () => void }) {
  if (!play)
    return (
      <>
        <button className="dark" onClick={toCard}>{TEXT[lang].meetSelf}</button>
        <button className="light" onClick={next}>{more}</button>
      </>
    );
  return (
    <>
      <button className="dark" onClick={play.go}>{play.label}</button>
      <div className="half">
        <button className="light" onClick={toCard}>{TEXT[lang].meetSelf}</button>
        <button className="light" onClick={next}>{more}</button>
      </div>
    </>
  );
}

/** `rarest`: with few players a rank says little, so your rarest answer leads instead. */
export function RankPanel({ lang, results, rarest, play, toCard, next }: { lang: Lang; results: Results; rarest: Row | null; play: Play; toCard: () => void; next: () => void }) {
  const t = TEXT[lang], r = results.rank!, rare = r >= 50;
  return (
    <>
      {rarest ? (
        <div aria-live="polite" className="result">
          <span className="say">{t.rarestAnswer}</span>
          <BigNumber lang={lang} text={t.of(rarest.count, rarest.total)} ms={1300} />
          <span className="say">{rarest.me}</span>
        </div>
      ) : (
        <div aria-live="polite" className="result">
          <span className="say">{rare ? t.rarerThan : t.fitBetter}</span>
          <BigNumber lang={lang} text={`${rare ? r : 100 - r}%`} ms={1300} />
          <span className="say">{t.ofPlayers}</span>
        </div>
      )}
      <p className="note">{rarest ? t.gaveIt(rarest.count, rarest.total) : results.board ? t.outOfBoard(results.board, MIN_BOARD) : t.outOf(results.compared - 1, MIN_SHARED)}</p>
      <div className="foot-note push"><Onward lang={lang} play={play} toCard={toCard} more={t.whoElse} next={next} /></div>
    </>
  );
}

/** Before a rank is possible: too few answers, or nobody to compare with. */
export function WaitPanel({ lang, results, answered, play, toCard, next }: { lang: Lang; results: Results; answered: number; play: Play; toCard: () => void; next: () => void }) {
  const t = TEXT[lang], more = MIN_ANSWERS - answered;
  return (
    <>
      <div aria-live="polite" className="result">
        <span className="say">{t.youArePlayer}</span>
        <BigNumber lang={lang} text={thousands(results.number, lang)} />
        <span className="say">{more > 0 ? t.answerMore(more) : results.compared === 1 ? t.needOther : t.allEqual}</span>
      </div>
      <div className="foot-note push"><Onward lang={lang} play={play} toCard={toCard} more={t.seeRarest} next={next} /></div>
    </>
  );
}

export function MatchPanel({ lang, results, answers, step, play, toCard, next }: { lang: Lang; results: Results; answers: Answers; step: number; play: Play; toCard: () => void; next: () => void }) {
  const t = TEXT[lang];
  const { steps, players, compared } = results;
  const last = steps.length, left = step ? steps[step - 1].left : last ? players - 1 : compared - 1, end = step === last;
  const lines = steps.slice(0, step).map((s, j) => {
    const q = narrow(translate(question(s.question)!, lang), answers[s.question], lang), me = q.options[optionIndex(q, answers[q.id])].me;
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
        <Onward lang={lang} play={play} toCard={toCard} more={t.seeRarest} next={next} />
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
    : !p.rows.length ? t.whyHidden : t.countedAll(Math.max(...p.rows.map((r) => r.total)));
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
            <strong>{!surveys && r.total === 1 ? t.firstShort : percent(surveys ? r.survey! : r.pct, p.lang)}</strong>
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
