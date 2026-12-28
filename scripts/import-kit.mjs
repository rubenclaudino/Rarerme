// Brings a new batch of animated questions into the app.
//   node scripts/import-kit.mjs <kit folder> <questions json>
// Takes every question that is in the first or second bucket and has a scene and sounds in the kit, in bucket
// order, and rewrites content/ and public/sounds/. Made-up sample percentages are left out.
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';

const [kitDir, questionsFile] = process.argv.slice(2);
if (!questionsFile) throw new Error('Usage: node scripts/import-kit.mjs <kit folder> <questions json>');
const read = (f) => JSON.parse(fs.readFileSync(path.join(kitDir, f), 'utf8'));
const kit = read('kit.json');
// The kit was first drawn with its own name for 29 February. The bucket's id counts, and the question comes in once.
const RENAMED = { leap: 'q020' };
for (const [from, to] of Object.entries(RENAMED)) {
  const rename = (o) => {
    for (const k of Object.keys(o)) if (k === from || k.startsWith(`${from}.`)) {
      o[to + k.slice(from.length)] ??= o[k];
      delete o[k];
    }
  };
  [kit.scenes, kit.sounds, kit.levels].forEach(rename);
  if (kit.questions.some((q) => q.id === to)) kit.questions = kit.questions.filter((q) => q.id !== from);
  else kit.questions.forEach((q) => { if (q.id === from) q.id = to; });
}
const { HATS } = createRequire(import.meta.url)(path.resolve(kitDir, 'drawings.js'));
const bucket = JSON.parse(fs.readFileSync(questionsFile, 'utf8')).questions;
const old = fs.existsSync('content/questions.json') ? JSON.parse(fs.readFileSync('content/questions.json', 'utf8')) : [];

const errors = [];
const slug = (s) => s.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '');
const pairs = bucket
  .filter((b) => b.bucket === 'first' || b.bucket === 'second')
  .sort((a, b) => (a.bucket === b.bucket ? a.order - b.order : a.bucket === 'first' ? -1 : 1))
  .map((b) => [b, kit.questions.find((q) => q.id === b.id)])
  .filter(([b, q]) => q && kit.scenes[b.id] && kit.sounds[b.id]);

const questions = pairs.map(([b, q]) => {
  // Only a figure that follows from the calendar has no page to link to.
  if (!q.sample && !b.seed_source?.url && b.seed_source?.name !== 'Calendar arithmetic') errors.push(`${q.id}: published figure without a source link`);
  for (const [what, n] of [['scenes', kit.scenes[q.id].o.length], ['sounds', kit.sounds[q.id].show.length]])
    if (n !== q.o.length) errors.push(`${q.id}: ${q.o.length} answers but ${n} ${what}`);
  return {
    id: q.id,
    text: q.q,
    number: b.order,
    section: b.section,
    personal: b.sensitive,
    options: q.o.map(([label, survey, me, madeUp]) => ({
      // An answer already in the app keeps its id, whatever the bucket calls it now.
      id: [old.find((x) => x.id === q.id), b].flatMap((x) => x?.options ?? []).find((o) => o.label === label)?.id ?? slug(label),
      label,
      me,
      ...(q.sample || madeUp || survey == null ? {} : { survey }),
    })),
    survey: q.sample ? null : { place: q.place, note: q.src, url: b.seed_source?.url ?? null },
  };
});
// Stored answers point at these ids, so an id must never disappear once the app is live.
for (const was of old) {
  const now = questions.find((q) => q.id === was.id);
  if (!now) errors.push(`${was.id}: was in the app and is now missing`);
  else if (was.number && now.number !== was.number) errors.push(`${was.id}: its number changed from ${was.number} to ${now.number}`);
  else for (const o of was.options) if (!now.options.some((x) => x.id === o.id)) errors.push(`${was.id}: answer id "${o.id}" is gone`);
}

const ids = questions.map((q) => q.id);
const pick = (o) => Object.fromEntries(ids.map((id) => [id, o[id]]));
const scenes = pick(kit.scenes);
const sounds = pick(kit.sounds);

const parts = new Set();
JSON.stringify(scenes, (_, v) => (typeof v === 'string' && kit.drawings[v] ? (parts.add(v), v) : v));

const over = new Set(Object.values(scenes).flatMap((s) => s.o.flatMap((a) => (a.over ? [a.over[0]] : []))));
for (const name of over) if (!kit.over?.[name]) errors.push(`no large picture called ${name}`);

const samples = fs.readdirSync(path.join(kitDir, 'samples')).map((f) => path.parse(f).name);
const used = new Set(['popM', 'popS', 'cloth']);
const note = (voice, midi, where) => {
  const pitches = samples.filter((s) => s.startsWith(voice) && /^\d+$/.test(s.slice(3))).map((s) => +s.slice(3));
  if (!pitches.length) return errors.push(`${where}: no samples for instrument ${voice}`);
  used.add(voice + pitches.reduce((a, b) => (Math.abs(b - midi) < Math.abs(a - midi) ? b : a)));
};
for (const [id, s] of Object.entries(sounds))
  for (const [name, midi] of [s.ask, s.tap, s.end, ...s.show.map((x) => x.ev)].flat())
    if (midi != null) note(name, midi, id);
    else if (samples.includes(name)) used.add(name);
    else errors.push(`${id}: no sample called ${name}`);
// The interface and results sounds use the whole range of these instruments.
for (const voice of ['vib', 'mar', 'piz', 'hrp', 'glk']) for (const s of samples) if (s.startsWith(voice)) used.add(s);
note('bas', 36, 'interface');
// A typed favourite number has its own shirt and sound (lib/numbers.ts).
parts.add('shirtN');
for (const s of ['tockHi', 'faller', 'popS']) used.add(s);

if (errors.length) {
  console.error(errors.join('\n'));
  process.exit(1);
}

const write = (f, x) => fs.writeFileSync(`content/${f}`, `${JSON.stringify(x, null, 1)}\n`);
const round = (_, v) => (typeof v === 'number' ? Math.round(v * 1000) / 1000 : v);
const byLine = (o) => `{\n${Object.entries(o).map(([k, v]) => `${JSON.stringify(k)}:${JSON.stringify(v, round)}`).join(',\n')}\n}\n`;
fs.mkdirSync('content', { recursive: true });
write('questions.json', questions);
fs.writeFileSync('content/scenes.json', byLine(scenes));
fs.writeFileSync('content/sounds.json', byLine(sounds));
write('sound-levels.json', Object.fromEntries(Object.entries(kit.levels).filter(([k]) => ids.includes(k.split('.')[0]))));
// Hair redrawn for the app, so that the face shows between the strands, also when the figure is small.
const hair = (end) =>
  `<path d="M3.5 11a12.5 12 0 0 1 25 0V${end - 3}q0 3 -3 3t-3 -3V12q-1 -5 -6.5 -6.5q-5.5 1.5 -6.5 6.5V${end - 3}q0 3 -3 3t-3 -3z" fill="currentColor" stroke="#3b1604" stroke-width=".9" stroke-linejoin="round"></path>`;
Object.assign(kit.drawings, { hShoulder: hair(22), hStraight: hair(28), hLong: hair(35) });
// In the crowd, hair has the colour of its owner. It is solid, or the gaps beside the neck look like a mistake.
HATS[5] = '<path d="M6 10a10 10 0 0 1 20 0v11H6z"/>';
write('drawings.json', {
  hats: HATS,
  over: Object.fromEntries([...over].sort().map((k) => [k, kit.over[k]])),
  parts: Object.fromEntries([...parts].sort().map((k) => [k, kit.drawings[k]])),
  /** Where a drawing sits on a person, so that two never take the same place. "no": it fills the whole figure. */
  spots: Object.fromEntries([...parts].sort().filter((k) => kit.spots[k]).map((k) => [k, kit.spots[k]])),
});
write('samples.json', [...used].sort());
fs.copyFileSync(path.join(kitDir, 'movements.css'), 'content/movements.css');
fs.rmSync('public/sounds', { recursive: true, force: true });
fs.mkdirSync('public/sounds', { recursive: true });
for (const s of used) fs.copyFileSync(path.join(kitDir, 'samples', `${s}.mp3`), `public/sounds/${s}.mp3`);
console.log(`${questions.length} questions, ${parts.size} drawings, ${used.size} sounds`);
