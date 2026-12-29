'use client';
import { useEffect, useRef, useState } from 'react';
import { api } from '@/lib/api';
import { TEXT, type Lang } from '@/lib/i18n';
import type { Way } from '@/lib/types';

const Google = () => (
  <svg width="22" height="22" viewBox="0 0 48 48" aria-hidden="true">
    <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z" />
    <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z" />
    <path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z" />
    <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z" />
  </svg>
);

/** Google, or a code by email. There is no password. `guest` goes on without either. */
export function SignIn({ lang, ways, saving, guest, done }: { lang: Lang; ways: Way[]; /** There are answers to save. */ saving: boolean; guest: () => void; done: () => void }) {
  const t = TEXT[lang];
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<'' | 'failed' | 'codeWrong' | 'codeMany'>('');
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => heading.current?.focus({ preventScroll: true }), [sent]);

  async function run(work: () => Promise<void>) {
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
  }
  const send = () =>
    run(async () => {
      if (!(await api.sendCode(email, lang))) return setError('codeMany');
      setCode('');
      setSent(true);
    });
  const enter = () =>
    run(async () => {
      if (!(await api.useCode(email, code.replace(/\D/g, '')))) return setError('codeWrong');
      done();
    });

  return (
    <>
      <h1 ref={heading} tabIndex={-1}>{sent ? t.codeTitle : saving ? t.saveTitle : t.signIn}</h1>
      {sent ? (
        <form className="sign" onSubmit={(e) => { e.preventDefault(); void enter(); }}>
          <p className="note">{t.codeSent(email.trim())}</p>
          <input key="code" inputMode="numeric" autoComplete="one-time-code" maxLength={7} aria-label={t.codeTitle} placeholder="000000" className="code"
            value={code} onChange={(e) => { setCode(e.target.value); setError(''); }} />
          <button className="dark" disabled={busy || code.replace(/\D/g, '').length !== 6}>{t.signIn}</button>
          <button type="button" className="text" onClick={() => { setSent(false); setError(''); }}>{t.otherEmail}</button>
        </form>
      ) : (
        <>
          <p className="note">{saving ? t.saveWhy : t.signInWhy}</p>
          {ways.includes('google') && <a className="light google" href={`/api/sign-in/google?lang=${lang}`}><Google />{t.withGoogle}</a>}
          {ways.includes('email') && (
            <form className="sign" onSubmit={(e) => { e.preventDefault(); void send(); }}>
              <input key="email" type="email" required autoComplete="email" aria-label={t.emailLabel} placeholder={t.emailLabel} value={email}
                onChange={(e) => { setEmail(e.target.value); setError(''); }} />
              <button className="dark" disabled={busy || !email.trim()}>{busy ? t.moment : t.sendCode}</button>
            </form>
          )}
          <button className="text" onClick={guest}>{t.asGuest}</button>
          <p className="note">{t.signPrivacy}</p>
        </>
      )}
      {error && <p className="error" role="alert">{t[error]}</p>}
    </>
  );
}
