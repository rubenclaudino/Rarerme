import { Logo } from '@/components/Logo';
import type { Metadata } from 'next';
import { headers } from 'next/headers';
import { ways } from '@/lib/accounts';
import { LANGUAGES, type Lang } from '@/lib/i18n';
import { PRIVACY } from '@/lib/privacy';

type Props = { searchParams: Promise<{ lang?: string | string[] }> };

/** The language in the link, or else the browser's. */
async function language({ searchParams }: Props): Promise<Lang> {
  const { lang } = await searchParams;
  if (lang === 'en' || lang === 'pt') return lang;
  return (await headers()).get('accept-language')?.toLowerCase().startsWith('pt') ? 'pt' : 'en';
}

export async function generateMetadata(props: Props): Promise<Metadata> {
  return { title: `RarerMe: ${PRIVACY[await language(props)].title}` };
}

export default async function Privacy(props: Props) {
  const lang = await language(props), t = PRIVACY[lang], email = ways().includes('email');
  return (
    <main className="reading" lang={LANGUAGES.find((l) => l.id === lang)!.tag}>
      <header>
        <a href="/"><Logo /></a>
        <nav className="languages">
          {LANGUAGES.map((l) => <a key={l.id} lang={l.tag} href={`/privacy?lang=${l.id}`} aria-current={l.id === lang ? 'page' : undefined}>{l.name}</a>)}
        </nav>
      </header>
      <h1>{t.title}</h1>
      {t.sections.filter((s) => !s.when || email).map((s) => (
        <section key={s.title}>
          <h2>{s.title}</h2>
          {s.text.map((p) => <p key={p}>{p}</p>)}
        </section>
      ))}
      <p className="note">{t.updated}</p>
      <a className="light" href="/">{t.back}</a>
    </main>
  );
}
