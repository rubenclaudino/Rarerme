import type { Me, Others, Results, Tally } from './types';

async function call<T>(path: string, method: string, data?: unknown): Promise<T> {
  const r = await fetch(`/api/${path}`, {
    method,
    ...(data === undefined ? {} : { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data) }),
  });
  if (!r.ok) throw new Error(`${method} ${path} failed with ${r.status}`);
  return r.json() as Promise<T>;
}
export const api = {
  me: () => call<Me>('me', 'GET'),
  others: () => call<Others>('others', 'GET'),
  answer: (question: string, option: string) => call<Tally>('answers', 'POST', { question, option }),
  consent: (ok: boolean) => call('consent', 'POST', { ok }),
  results: () => call<Results | null>('results', 'GET'),
  /** Deletes your answers, or with keep only disconnects this device from them. */
  leave: (keep: boolean) => call('me', 'DELETE', { keep }),
};
