'use client';
import type { ReactNode } from 'react';
import { MIN_ANSWERS, MIN_PLAYERS } from '@/lib/compare';
import type { Self } from '@/lib/crowd';
import { optionIndex, question } from '@/lib/questions';
import { commas, lower, percent } from '@/lib/reveal';
import { rarest, type Row, type View } from '@/lib/summary';
import type { Answers, Results } from '@/lib/types';
import { BigNumber } from './BigNumber';
import { RareSelf } from './People';

/* The results screens. The layout follows the prototype, which is still being reviewed. */

export function RankPanel({ results, self, next }: { results: Results; self: Self; next: () => void }) {
  const r = results.rank!, rare = r >= 50;
  return (
    <>
      <RareSelf self={self} className="corner low hero" />
      <div aria-live="polite" className="result">
        <span className="say">{rare ? 'You are rarer than' : 'You fit in better than'}</span>
        <BigNumber text={`${rare ? r : 100 - r}%`} ms={1300} />
        <span className="say">of players</span>
      </div>
      <p className="note">Out of {commas(results.players)} players so far.</p>
      <button className="dark push" onClick={next}>Who else is like you?</button>
    </>
  );
}

export function WaitPanel({ results, answered, next }: { results: Results; answered: number; next: () => void }) {
  const missing = MIN_PLAYERS - results.players, more = MIN_ANSWERS - answered;
  return (
    <>
      <div aria-live="polite" className="result">
        <span className="say">You are player</span>
        <BigNumber text={commas(results.number)} />
        <span className="say">
          {more > 0 ? `Answer ${more} more question${more === 1 ? '' : 's'} to be ranked.` : `${missing} more and we can rank you.`}
        </span>
      </div>
      <button className="dark push" onClick={next}>See your rarest answers</button>
    </>
  );
}

const others = (n: number) => `${commas(n)} other${n === 1 ? '' : 's'}`;

export function MatchPanel({ results, answers, step, next }: { results: Results; answers: Answers; step: number; next: () => void }) {
  const { steps, players } = results;
  const last = steps.length, left = step ? steps[step - 1].left : players - 1, end = step === last;
  const lines = steps.slice(0, step).map((s, j) => {
    const q = question(s.question)!, me = q.options[optionIndex(q, answers[q.id])].me;
    return { text: j ? `and ${lower(me)}` : me, n: s.left ? others(s.left) : 'just you' };
  });
  const cut = lines.length - 5;
  const shown = cut > 0 ? [{ text: `Your first ${cut + 1} answers`, n: lines[cut].n }, ...lines.slice(cut + 1)] : lines;
  const each = Math.round(players / 100);
  return (
    <>
      <div>
        <span className="match" aria-live="polite">{end && !left ? 'Only you' : others(left)}</span>
        <span className="matchsay">
          {!end ? (step ? 'gave the same answers so far.' : 'have played. Who is like you?')
            : left ? 'gave exactly the same answers as you.'
            : last === 1 ? 'Just one answer makes you unique.' : `Just ${last} answers make you unique.`}
        </span>
        {shown.map((l) => <div key={l.text} className="line rowin"><span>{l.text}</span><span>{l.n}</span></div>)}
      </div>
      <div className="foot-note push">
        {each > 1 && <p className="note">Each person below stands for {each} players.</p>}
        <button className="dark" onClick={next}>See your rarest answers</button>
      </div>
    </>
  );
}

export function AnswersPanel(p: {
  rows: Row[]; shown: Row[]; view: View; selected: number;
  select: (j: number) => void; change: (v: View) => void; next: () => void;
}) {
  const surveys = p.view === 'surveys';
  const without = p.rows.filter((r) => r.survey == null).length;
  const note = surveys
    ? !p.shown.length ? 'None of your answers has a survey yet.' : without ? `No survey yet for your other ${without} answer${without === 1 ? '' : 's'}.` : ''
    : p.rows.some((r) => r.few) ? `Percentages start at ${MIN_PLAYERS} players.` : 'Counted from every player so far.';
  return (
    <>
      <div className="tabs">
        <button aria-pressed={!surveys} onClick={() => p.change('players')}>Players</button>
        <button aria-pressed={surveys} onClick={() => p.change('surveys')}>Surveys</button>
      </div>
      <div className="rows">
        {p.shown.map((r, j) => (
          <button key={r.q.id} aria-pressed={j === p.selected} onClick={() => p.select(j)}>
            <span>
              <b>{r.me}</b>
              {surveys && <small>{r.q.survey!.place}{r.few ? '' : `. Players: ${percent(r.pct)}`}</small>}
            </span>
            <strong>{surveys ? percent(r.survey!) : r.few ? `${r.count} of ${r.total}` : percent(r.pct)}</strong>
          </button>
        ))}
      </div>
      <div className="foot-note push">
        {note && <p className="note">{note}</p>}
        <button className="dark" onClick={p.next}>Meet your rare self</button>
      </div>
    </>
  );
}

export function SharePanel({ rows, results, self, children }: { rows: Row[]; results: Results; self: Self; children: ReactNode }) {
  const top = rows[0];
  const survey = top.few ? rarest(rows, 'surveys')[0] : undefined;
  const row = survey ?? top;
  const share = survey ? survey.survey! : top.few ? null : top.pct;
  const from =
    results.rank != null && results.rank >= 50 ? `Rarer than ${results.rank}% of ${commas(results.players)} players`
    : survey ? survey.q.survey!.place
    : `Among ${commas(row.total)} player${row.total === 1 ? '' : 's'} so far`;
  return (
    <section className="share">
      <span className="say">I am</span>
      <span className="one">{share ? `1 in ${commas(Math.round(100 / share))}` : `${row.count} of ${row.total}`}</span>
      <span className="say">{row.me}</span>
      <p className="note">{from}</p>
      <RareSelf self={self} className="me hop" label="Your rare self, wearing your answers" />
      <div className="floor" />
      {children}
    </section>
  );
}
