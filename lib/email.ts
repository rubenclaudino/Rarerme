import type { Lang } from './i18n';

const TEXT = {
  en: { subject: (c: string) => `${c} is your RarerMe code`, line: 'Your RarerMe code is', note: 'It works for 10 minutes. If you did not ask for it, you can ignore this email.' },
  pt: { subject: (c: string) => `${c} é o seu código do RarerMe`, line: 'Seu código do RarerMe é', note: 'Ele vale por 10 minutos. Se você não pediu, pode ignorar este e-mail.' },
};

/** Sent through Resend over HTTPS, because many hosts block the usual email ports. */
export async function sendCode(address: string, code: string, lang: Lang) {
  const t = TEXT[lang];
  const r = await fetch(process.env.EMAIL_API ?? 'https://api.resend.com/emails', {
    method: 'POST',
    headers: { Authorization: `Bearer ${process.env.RESEND_API_KEY}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      from: process.env.EMAIL_FROM,
      to: [address],
      subject: t.subject(code),
      text: `${t.line} ${code}\n\n${t.note}`,
    }),
    signal: AbortSignal.timeout(10_000),
  });
  // The reply may repeat the address, so only the status is logged.
  if (!r.ok) throw new Error(`Sending a code failed with ${r.status}`);
}
