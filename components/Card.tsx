'use client';
import { useEffect, useState, type ReactNode } from 'react';
import { CARD, cardSvg, headline, type Box, type Measure } from '@/lib/card';
import { TEXT, type Lang } from '@/lib/i18n';
import type { Row } from '@/lib/summary';
import type { Answers, Results } from '@/lib/types';

const FONT = "'Baloo 2', 'Trebuchet MS', sans-serif";
const boxes = new Map<string, Box>();

function measure(): Measure {
  const pen = document.createElement('canvas').getContext('2d')!;
  return {
    text: (t, size, weight) => {
      pen.font = `${weight} 100px ${FONT}`;
      return (pen.measureText(t).width * size) / 100;
    },
    box: (svg) => {
      const known = boxes.get(svg);
      if (known) return known;
      const el = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
      el.style.cssText = `position:absolute;visibility:hidden;font-family:${FONT}`;
      el.innerHTML = `<g>${svg}</g>`;
      document.body.append(el);
      const { x, y, width, height } = (el.firstChild as SVGGElement).getBBox();
      el.remove();
      const box = { x, y, width, height };
      boxes.set(svg, box);
      return box;
    },
  };
}

const dataUrl = (b: Blob) =>
  new Promise<string>((done, fail) => {
    const r = new FileReader();
    r.onload = () => done(r.result as string);
    r.onerror = () => fail(r.error);
    r.readAsDataURL(b);
  });

/** A picture made from an SVG cannot use the page's fonts, so they travel inside it. */
async function fontRules(): Promise<string> {
  const rules = [...document.styleSheets].flatMap((sheet) => {
    try {
      return [...sheet.cssRules].filter((r): r is CSSFontFaceRule => r instanceof CSSFontFaceRule).map((r) => ({ r, base: sheet.href ?? location.href }));
    } catch {
      return []; // a style sheet from elsewhere, such as a browser extension's
    }
  });
  const out = await Promise.all(
    rules.map(async ({ r, base }) => {
      const url = /url\("?([^")]+\.woff2)"?\)/.exec(r.style.getPropertyValue('src'))?.[1];
      if (!url || !r.style.getPropertyValue('font-family').includes('Baloo')) return '';
      const file = await dataUrl(await (await fetch(new URL(url, base))).blob());
      return `@font-face{font-family:'Baloo 2';font-weight:${r.style.getPropertyValue('font-weight')};src:url(${file}) format('woff2')}`;
    }),
  );
  return out.join('');
}

/** The card on a dark ground, in the 4:5 shape that chats and feeds show whole. */
async function picture(svg: string): Promise<File> {
  const withFonts = svg.replace('<defs>', `<defs><style>${await fontRules()}</style>`).replace('<svg ', `<svg width="${CARD.width * 3}" height="${CARD.height * 3}" `);
  const url = URL.createObjectURL(new Blob([withFonts], { type: 'image/svg+xml' }));
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    const canvas = Object.assign(document.createElement('canvas'), { width: 1080, height: 1350 });
    const pen = canvas.getContext('2d')!;
    const light = pen.createRadialGradient(540, 500, 100, 540, 675, 950);
    light.addColorStop(0, '#6a2110');
    light.addColorStop(1, '#1e0703');
    pen.fillStyle = light;
    pen.fillRect(0, 0, 1080, 1350);
    const h = 1230, w = (h * CARD.width) / CARD.height;
    pen.shadowColor = 'rgba(0,0,0,.45)';
    pen.shadowBlur = 50;
    pen.shadowOffsetY = 18;
    pen.drawImage(img, (1080 - w) / 2, 60, w, h);
    const blob = await new Promise<Blob | null>((done) => canvas.toBlob(done, 'image/png'));
    if (!blob) throw new Error('The browser could not make the picture');
    return new File([blob], 'rarerme.png', { type: 'image/png' });
  } finally {
    URL.revokeObjectURL(url);
  }
}

export function CardPanel({ lang, rows, results, answers, children }: { lang: Lang; rows: Row[]; results: Results; answers: Answers; children: ReactNode }) {
  const t = TEXT[lang];
  const [svg, setSvg] = useState('');
  const [file, setFile] = useState<File | null>(null);
  const [failed, setFailed] = useState(false);
  // The picture is made ahead, because a phone only opens its share sheet straight after a tap.
  useEffect(() => {
    let left = false;
    setFile(null);
    setFailed(false);
    (async () => {
      await Promise.allSettled([600, 700, 800].map((w) => document.fonts.load(`${w} 20px 'Baloo 2'`)));
      if (left) return;
      const drawn = cardSvg({ lang, answers, rows, results }, measure());
      setSvg(drawn);
      const made = await picture(drawn);
      if (!left) setFile(made);
    })().catch((e) => {
      console.error(e);
      if (!left) setFailed(true);
    });
    return () => {
      left = true;
    };
  }, [lang, answers, rows, results]);

  const canShare = !!file && !!navigator.canShare?.({ files: [file] });
  function save() {
    const url = URL.createObjectURL(file!);
    Object.assign(document.createElement('a'), { href: url, download: file!.name }).click();
    setTimeout(() => URL.revokeObjectURL(url), 10_000);
  }
  async function share() {
    try {
      await navigator.share({ files: [file!], text: t.shareText, url: location.origin });
    } catch (e) {
      // Closing the share sheet is not a failure.
      if ((e as Error).name !== 'AbortError') save();
    }
  }
  const { title, line } = headline(results, lang);
  return (
    <section className="finale">
      <div className="card" role="img" aria-label={`${title}. ${line}`}>
        <div className="face" dangerouslySetInnerHTML={{ __html: svg }} />
        {svg && <span className="glint" aria-hidden="true" />}
      </div>
      {failed ? (
        <p className="note">{t.noPicture}</p>
      ) : (
        <div className="actions">
          <button className="gold" onClick={canShare ? share : save} disabled={!file}>{!file ? t.moment : canShare ? t.shareCard : t.saveCard}</button>
          {canShare && (
            <button className="round" onClick={save} aria-label={t.saveCard}>
              <svg width="22" height="22" viewBox="0 0 22 22" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M11 3v11M6.5 9.500L11 14l4.5 -4.500M4 18.500h14" />
              </svg>
            </button>
          )}
        </div>
      )}
      {children && <div className="links">{children}</div>}
    </section>
  );
}
