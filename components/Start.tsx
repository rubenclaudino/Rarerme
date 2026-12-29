'use client';
import { useEffect, useRef } from 'react';
import { LANGUAGES, TEXT, type Lang } from '@/lib/i18n';
import { PRIVACY } from '@/lib/privacy';
import { SESSION } from '@/lib/questions';

const ICONS = {
  go: <path d="M5 12h14M13 6l6 6-6 6" />,
  more: <path d="M9 6l6 6-6 6" />,
  close: <path d="M6 6l12 12M18 6L6 18" />,
  menu: <path d="M4 7h16M4 12h16M4 17h16" />,
  save: <path d="M7 18.5a4.5 4.5 0 0 1-.5-9 6 6 0 0 1 11.3 1.300A3.9 3.9 0 0 1 17.5 18.500M12 20v-8M9 14.500l3-3 3 3" />,
  person: <><circle cx="12" cy="8" r="4" /><path d="M4.5 20a7.5 7 0 0 1 15 0z" /></>,
  add: <><circle cx="9.5" cy="8" r="4" /><path d="M2.5 20a7 7 0 0 1 14 0zM19 5v6M16 8h6" /></>,
  leave: <path d="M13 4H5v16h8M10 12h10M16 8l4 4-4 4" />,
  globe: <><circle cx="12" cy="12" r="8.5" /><path d="M3.5 12h17M12 3.500c5 5 5 12 0 17M12 3.500c-5 5-5 12 0 17" /></>,
  lock: <path d="M6 11h12v9H6zM8.5 11V8a3.5 3.5 0 0 1 7 0v3" />,
  bin: <path d="M5 7h14M9.5 7V4h5v3M7 7l1 13h8l1-13M10.5 11v5M13.5 11v5" />,
};
export const Icon = ({ name }: { name: keyof typeof ICONS }) => (
  <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{ICONS[name]}</svg>
);

/** One person from the crowd, inside a tile's drawing. */
const Someone = ({ colour, hat, at }: { colour: string; hat?: number; at?: string }) => (
  <g fill={colour} transform={at}>
    <use href="#bod" />
    {hat && <use href={`#hat${hat}`} />}
    <g fill="#fff"><circle cx="13" cy="10" r="1.4" /><circle cx="19" cy="10" r="1.4" /></g>
  </g>
);
const Podium = () => (
  <svg viewBox="0 0 80 80" aria-hidden="true">
    <path d="M4 66h24v14H4zM52 60h24v20H52z" fill="#eda50c" />
    <path d="M28 50h24v30H28z" fill="#3b1604" />
    <Someone colour="#c81e1e" at="translate(24 10)" />
    <Someone colour="#1f43c4" hat={7} at="translate(5.5 39.2) scale(.67)" />
    <Someone colour="#e8590c" hat={2} at="translate(53.5 33.2) scale(.67)" />
  </svg>
);
const Pyramid = () => (
  <svg viewBox="0 0 160 84" aria-hidden="true">
    {[[64, 4, 3, '#1f43c4'], [0, 44, 4, '#3b1604'], [32, 44, 1, '#e8590c'], [64, 44, 0, '#c81e1e'], [96, 44, 7, '#1f43c4'], [128, 44, 5, '#e8590c']].map(([x, y, hat, colour]) => (
      <Someone key={x + '-' + y} colour={colour as string} hat={(hat as number) || undefined} at={`translate(${x} ${y})`} />
    ))}
  </svg>
);
const Pencil = () => (
  <svg viewBox="-4 -6 46 46" aria-hidden="true">
    <Someone colour="#3b1604" hat={4} />
    <g transform="translate(22 14) rotate(20)"><path d="M0 0h7v18l-3.5 6L0 18z" fill="#c81e1e" /><path d="M0 18h7l-3.5 6z" fill="#fff" /></g>
  </svg>
);

type Tiles = {
  lang: Lang; answered: number; total: number; /** What the main tile says while there are questions left. */ play: string; busy: boolean; signedIn: boolean; canSign: boolean;
  begin: () => void; result: () => void; leaderboard: () => void; change: () => void; sign: () => void; leave: () => void;
};
/** What a player can do from the start screen, the most important first and largest. */
export function StartTiles({ lang, answered, total, play, busy, signedIn, canSign, begin, result, leaderboard, change, sign, leave }: Tiles) {
  const t = TEXT[lang], left = total - answered, rounds = Math.ceil(total / SESSION);
  if (!answered) return (
    <section className="tiles">
      <button className="tile main" onClick={begin}><span className="act"><b>{t.findOut}</b><i><Icon name="go" /></i></span></button>
      <p className="note wide">{t.privacy}</p>
      {canSign && <button className="tile small wide" onClick={sign}><Icon name="person" />{t.signIn}</button>}
    </section>
  );
  return (
    <section className="tiles">
      <button className="tile main" onClick={left ? begin : result} disabled={busy}>
        <span className="act">
          <span><small>{left ? t.round(Math.floor(answered / SESSION) + 1, rounds) : t.allAnswered(total)}</small><b>{left ? play : t.seeResult}</b></span>
          <i><Icon name="go" /></i>
        </span>
        <span className="rounds" aria-hidden="true">
          {Array.from({ length: rounds }, (_, i) => {
            const size = Math.min(SESSION, total - i * SESSION), done = Math.max(0, Math.min(1, (answered - i * SESSION) / size));
            return <span key={i}><span style={{ width: `${done * 100}%` }} /></span>;
          })}
        </span>
      </button>
      {left > 0 && <button className="tile picture" onClick={result} disabled={busy}>{t.seeResult}<Podium /></button>}
      <button className={left > 0 ? 'tile picture white' : 'tile picture white wide'} onClick={change}>{t.change}<Pencil /></button>
      <button className="tile picture low wide" onClick={leaderboard} disabled={busy}>{t.leaderboard}<Pyramid /></button>
      {canSign && <button className="tile small" onClick={sign}><Icon name="save" />{t.saveLink}</button>}
      <button className={canSign ? 'tile small' : 'tile small wide'} onClick={leave} disabled={busy}>
        <Icon name={signedIn ? 'leave' : 'add'} />{signedIn ? t.signOut : t.newPlayer}
      </button>
    </section>
  );
}

/** What the sheet shows: the menu, or a question before something that cannot be undone. */
export type SheetView = 'menu' | 'delete' | 'leave';
type SheetProps = {
  view: SheetView; lang: Lang; busy: boolean; hasAnswers: boolean; canSign: boolean;
  show: (v: SheetView | null) => void; choose: (l: Lang) => void; sign: () => void; leave: (keep: boolean) => void;
};
export function Sheet({ view, lang, busy, hasAnswers, canSign, show, choose, sign, leave }: SheetProps) {
  const t = TEXT[lang];
  const box = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = box.current!;
    dialog.showModal();
    return () => dialog.close();
  }, []);
  return (
    <dialog className="sheet" ref={box} aria-labelledby="sheet-title" onCancel={(e) => { e.preventDefault(); show(null); }} onClick={(e) => e.target === e.currentTarget && show(null)}>
      <div>
        <div className="top">
          <h2 id="sheet-title">{view === 'menu' ? t.menu : view === 'delete' ? t.deleteAsk : t.leaveAsk}</h2>
          <button className="icon round-icon" onClick={() => show(null)} aria-label={t.close}><Icon name="close" /></button>
        </div>
        {view === 'menu' && (
          <>
            <div className="row">
              <i><Icon name="globe" /></i><span>{t.language}</span>
              <div className="languages" role="group" aria-label={t.language}>
                {LANGUAGES.map((l) => <button key={l.id} lang={l.tag} aria-pressed={l.id === lang} onClick={() => choose(l.id)}>{l.name}</button>)}
              </div>
            </div>
            <a className="row" href={`/privacy?lang=${lang}`}><i><Icon name="lock" /></i><span>{PRIVACY[lang].link}</span><Icon name="more" /></a>
            {hasAnswers && <button className="row danger" onClick={() => show('delete')}><i><Icon name="bin" /></i><span>{t.deleteYes}</span><Icon name="more" /></button>}
          </>
        )}
        {view === 'delete' && (
          <>
            <button className="dark final" onClick={() => leave(false)} disabled={busy}>{t.deleteYes}</button>
            <button className="light" onClick={() => show(null)}>{t.deleteNo}</button>
          </>
        )}
        {view === 'leave' && (
          <>
            <p className="lead">{canSign ? t.leaveSave : t.leaveWhy}</p>
            {canSign && <button className="dark" onClick={sign}>{t.saveLink}</button>}
            <button className={canSign ? 'light' : 'dark'} onClick={() => leave(true)} disabled={busy}>{t.leaveYes}</button>
            {!canSign && <button className="light" onClick={() => show(null)}>{t.leaveNo}</button>}
          </>
        )}
      </div>
    </dialog>
  );
}
