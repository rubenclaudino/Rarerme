'use client';
import { useState, type RefObject } from 'react';
import { bandsOf, linesOf, type Band } from '@/lib/bands';
import { MIN_BOARD, MIN_PERSONAL } from '@/lib/compare';
import { TEXT, rareness, type Lang } from '@/lib/i18n';
import type { Board } from '@/lib/types';
import { Icon } from './Start';

const RED = '#c81e1e', BLUE = '#1f43c4', ORANGE = '#e8590c', INK = '#3b1604', WHITE = '#ffffff', GOLD = '#eda50c';
/** The ground of each band, from the top. The last band of a longer board always lies on the page's own yellow. */
const GROUNDS = [{ name: 'cream', colour: '' }, { name: 'orange', colour: ORANGE }, { name: 'blue', colour: BLUE }, { name: 'yellow', colour: '' }];
/** The widest lines of the top 10, the top 100 and everyone. */
const LINES = { small: [9], middle: [11, 13, 15], all: [17, 19, 21] };

function Someone({ colour, hat, you = false }: { colour: string; hat: number; you?: boolean }) {
  return (
    <svg className={you ? 'someone you' : 'someone'} viewBox="0 0 32 40" fill={colour}>
      {you && <use href="#bod" className="edge" />}
      <use href="#bod" />
      {hat > 0 && <use href={`#hat${hat}`} />}
      <g fill={colour === WHITE ? INK : WHITE}><circle cx="13" cy="10" r="1.4" /><circle cx="19" cy="10" r="1.4" /></g>
    </svg>
  );
}

/** Nobody here is a real likeness: colours and hats only follow the place in the line. You are the red one. */
function People({ band, ground, first }: { band: Band; ground: string; first: boolean }) {
  if (band.kind === 'single') return <div className={first ? 'people one' : 'people'}><Someone colour={band.you ? RED : ground === BLUE ? WHITE : BLUE} hat={first ? 3 : band.you ? 0 : (band.to * 5 + 2) % 8} you={band.you} /></div>;
  const size = band.kind === 'all' ? 'all' : band.to === 10 ? 'small' : 'middle';
  const lines = linesOf(band.people, LINES[size]), colours = [WHITE, BLUE, ORANGE, INK].filter((c) => c !== ground);
  return (
    <div className={`people ${size}`}>
      {lines.map((n, line) => (
        <div key={line} className="line-up">
          {Array.from({ length: n }, (_, i) => {
            const at = line * 31 + i, you = band.you && line === lines.length - 1 && i === Math.floor(n / 2);
            return <Someone key={i} you={you} colour={you ? RED : colours[(at * 7 + Math.floor(at / 10)) % colours.length]} hat={you ? 0 : (at * 5 + Math.floor(at / 10) * 3) % 8} />;
          })}
        </div>
      ))}
    </div>
  );
}

type Props = { lang: Lang; board: Board; heading: RefObject<(HTMLHeadingElement & HTMLDivElement) | null>; busy: boolean; play: { label: string; go: () => void } | null; result: () => void };
export function BoardPanel({ lang, board, heading, busy, play, result }: Props) {
  const t = TEXT[lang], { players, marks, you, need } = board, bands = bandsOf(board), few = players < MIN_PERSONAL;
  const [copied, setCopied] = useState(false);
  const show = (x: number) => rareness(x, few, lang);
  async function invite() {
    const link = { text: t.shareText, url: location.origin };
    try {
      if (navigator.share) return await navigator.share(link);
      await navigator.clipboard.writeText(link.url);
      setCopied(true);
    } catch (e) {
      // Closing the share sheet is not a failure.
      if ((e as Error).name !== 'AbortError') console.error(e);
    }
  }
  return (
    <>
      <h1 ref={heading} tabIndex={-1}>{t.topTitle}</h1>
      <ol className="bands">
        {!players && (
          <li className="step cream">
            <p><b>{t.nth(1)}</b><span>{t.nobodyYet}</span></p>
            <div className="people one" aria-hidden="true"><Someone colour={GOLD} hat={3} /></div>
          </li>
        )}
        {bands.map((band, i) => {
          const ground = GROUNDS[band.kind === 'all' ? 3 : i], mark = marks[band.to];
          const name = band.kind === 'single' ? t.nth(band.to) : band.kind === 'top' ? t.topPlaces(band.to) : t.allPlayers(players);
          return (
            <li key={band.to} className={`step ${ground.name} ${band.kind}`} style={{ '--n': i } as React.CSSProperties}>
              <p>
                <b>{band.you && band.kind === 'single' ? t.andYou(name) : name}</b>
                <span>
                  {players > 1 && band.kind === 'single' ? t.isRare(show(band.you ? you!.rare : mark)) : band.kind === 'top' && t.orMore(show(mark))}
                  {band.you && band.kind !== 'single' && <em>{t.youRare(show(you!.rare))}</em>}
                </span>
              </p>
              <div aria-hidden="true"><People band={band} ground={ground.colour} first={i === 0} /></div>
            </li>
          );
        })}
      </ol>
      <div className="below">
        <button className="tile main" onClick={play ? play.go : result} disabled={busy}>
          <span className="act">
            <span><small>{you ? t.yourPlace(you.place, players) : t.placeAfter(need)}</small><b>{play ? play.label : t.seeResult}</b></span>
            <i><Icon name="go" /></i>
          </span>
        </button>
        {few && <button className="light" onClick={invite}><span aria-live="polite">{copied ? t.linkCopied : t.invite}</span></button>}
        <p className="note">{t.howRare(MIN_BOARD)}{few && ` ${t.personalLater(MIN_PERSONAL)}`}</p>
      </div>
    </>
  );
}
