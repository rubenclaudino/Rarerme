import { NextResponse, type NextRequest } from 'next/server';
import { GATE_COOKIE, gateCookie, matches, token } from '@/lib/gate';

const html = (status: number, body: string) =>
  new NextResponse(
    `<!doctype html><html lang="en"><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1"><title>RarerMe</title>
<style>body{margin:0;min-height:100vh;display:grid;place-items:center;background:#ffc42e;color:#3b1604;font:700 19px 'Trebuchet MS',sans-serif}
main,form{display:grid;gap:14px;width:min(320px,84vw)}h1{margin:0;font-size:44px}p{margin:0}
input,button{font:inherit;box-sizing:border-box;width:100%;height:54px;border:0;border-radius:27px;padding:0 20px;color:#3b1604;background:#fff6dc}
button{background:#3b1604;color:#fff6dc}</style>${body}</html>`,
    {
      status,
      headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex' },
    },
  );

// The key may also come after a #, which survives redirects that drop the rest of the address.
const ask = (wrong: boolean) => `
<form method="post" action="/enter"><h1>RarerMe</h1><p>${wrong ? 'That passcode is not right. Try again.' : 'This is a private test version.'}</p>
<input name="key" aria-label="Passcode" placeholder="Passcode" autocapitalize="off" autocomplete="off" autocorrect="off" spellcheck="false" required><button>Play</button></form>
<script>const k=new URLSearchParams(location.hash.slice(1)).get('key');if(k)location.replace('/?key='+encodeURIComponent(k))</script>`;

// Moves on from inside the site, and only once the browser has shown that it kept the cookie.
const opening = `
<main><h1>RarerMe</h1><p id="t">Opening…</p></main>
<script>fetch('/api/me').then(r=>{if(r.status===401)t.textContent='This browser is not keeping cookies, which the game needs to save your answers. Open the link in Chrome or Safari.';else location.replace('/')}).catch(()=>{t.textContent='The game did not answer. Reload the page to try again.'})</script>`;

export function proxy(req: NextRequest) {
  const passcode = process.env.PLAY_PASSCODE;
  if (!passcode) return NextResponse.next();
  const { pathname, searchParams } = req.nextUrl;
  const key = req.method === 'GET' ? searchParams.get('key') : null;
  if (key !== null && matches(key, passcode)) {
    const res = html(200, opening);
    res.cookies.set(gateCookie(passcode));
    return res;
  }
  const known = matches(req.cookies.get(GATE_COOKIE)?.value ?? '', token(passcode));
  if (known || pathname === '/enter') return NextResponse.next();
  // Says why someone was stopped, without the key itself.
  console.log('Gate closed', pathname, key === null ? 'no key' : 'wrong key', req.cookies.has(GATE_COOKIE) ? 'old cookie' : 'no cookie');
  return html(401, ask(key !== null || searchParams.has('wrong')));
}

// Drawings, sounds and scripts are public in the repository. Pages and answers are what the gate protects.
export const config = { matcher: ['/((?!_next/static/|sounds/|icon.svg).*)'] };
