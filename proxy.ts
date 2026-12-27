import { NextResponse, type NextRequest } from 'next/server';
import { GATE_COOKIE, matches, token } from '@/lib/gate';

const page = (wrong: boolean) => `<!doctype html><html lang="en"><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1"><title>RarerMe</title>
<style>body{margin:0;min-height:100vh;display:grid;place-items:center;background:#ffc42e;color:#3b1604;font:700 19px 'Trebuchet MS',sans-serif}
form{display:grid;gap:14px;width:min(320px,84vw)}h1{margin:0;font-size:44px}p{margin:0}
input,button{font:inherit;box-sizing:border-box;width:100%;height:54px;border:0;border-radius:27px;padding:0 20px;color:#3b1604;background:#fff6dc}
button{background:#3b1604;color:#fff6dc}</style>
<form method="post" action="/enter"><h1>RarerMe</h1><p>${wrong ? 'That passcode is not right. Try again.' : 'This is a private test version.'}</p>
<input name="key" type="password" aria-label="Passcode" placeholder="Passcode" required autofocus><button>Play</button></form></html>`;

export function proxy(req: NextRequest) {
  const passcode = process.env.PLAY_PASSCODE;
  if (!passcode || matches(req.cookies.get(GATE_COOKIE)?.value ?? '', token(passcode))) return NextResponse.next();
  return new NextResponse(page(req.nextUrl.searchParams.has('wrong')), {
    status: 401,
    headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex' },
  });
}

// Drawings, sounds and scripts are public in the repository. Pages and answers are what the gate protects.
export const config = { matcher: ['/((?!enter$|_next/static/|sounds/|icon.svg).*)'] };
