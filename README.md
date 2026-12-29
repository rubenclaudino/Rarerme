# RarerMe

Answer quick questions and see how rare you are, compared with everyone else who has played.

## Run it

```
npm install
npm run dev
```

No setup is needed: without `DATABASE_URL`, answers are kept in `.data/` on your machine. Delete that folder to start again.
Other commands: `npm test`, `npm run typecheck`, `npm run build`.

## Put it online

It needs a host for Next.js and any Postgres database.

1. Set `DATABASE_URL` on the host.
2. Prepare the database with `npm run migrate`, and again whenever `db/schema.sql` changes. On Vercel every build does this.

`render.yaml` describes the test version on Render's free plan. It sleeps after 15 minutes without visitors, and its free
database expires after 30 days.

## Signing in

Everyone plays as a guest. Signing in appears only once it is set up, with these settings on the host:

| Setting | What it is |
|---|---|
| `AUTH_SECRET` | At least 32 random characters. Never change it: every sign-in depends on it |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` | A Google "web application" client with the redirect address `<app address>/api/sign-in/google/callback` |
| `RESEND_API_KEY`, `EMAIL_FROM` | For codes by email. The sender needs a domain that is verified at Resend, such as `RarerMe <hello@example.com>` |
| `PUBLIC_URL` | The app's address. Not needed on Render, unless it has its own domain. Set it only once that domain works: from then on, Render's own address sends players there with their answers (`lib/move.ts`), and Google must know the redirect address on the new domain |

## Add questions

```
node scripts/import-kit.mjs <kit folder> <questions json>
```

This rebuilds `content/` and `public/sounds/` from the design kit. Do not edit those by hand. It stops if an answer that
is already in the app would disappear, because stored answers point at it.

## Languages

English and Brazilian Portuguese. Interface text is in `lib/i18n.ts`, and the Portuguese questions are in `content/pt-BR.json`.
The tests fail if a question or answer has no translation, so add those together with new questions.

## How the numbers work

- Percentages are counted from stored answers, one per player per question, from the first player on. The number of players is always shown beside them.
- Published surveys appear only in the Surveys tab of the results, naming who they are about.
- Favourite number is open: players type any number up to six digits and match whoever typed the same one.
- The card for sharing leaves out personal answers in its list and its claims. It uses at most three of the others, picked so that the crowd shrinks in stages.
- Made-up sample percentages from the design are never imported.
- The bucket holds every question. Each has a permanent number, the same for everyone. Players answer them in sessions of 10 (`SESSION`), see their result, and choose whether to do more. The order of play mixes the sections and is the same for everyone.
- You and another player are compared only on questions you both answered, at least 5. A question someone has not reached never counts as a difference.
- An answer is as rare as the share of players who did not give it: if 10% give it, it is 90% rare. A player is as rare as all their answers on average. The rank and the leaderboard both use this.
- The leaderboard gives a place to everyone with at least 30 answers (`MIN_BOARD`). Personal questions count there once 20 players have answered them. It never shows names or answers. From 100 players on it, the rank of someone who has a place is that place, so the two agree.
- A rank needs 10 answers and one other comparable player. Under 100 players it is a count, such as "3 of 4", and a percentage after that. Matches are counted player by player.

## Privacy

- A player is a random id in a cookie. Playing needs no account, and the app does not store IP addresses.
- Signing in stores a keyed hash of the Google account number or email address, never the number, the address or a name. Google also sends the address, because it does not allow asking for the number alone. The app ignores it. The app can recognise a returning player but cannot look up or contact anyone.
- A guest who signs in keeps their answers. If the account already had answers, the two are joined and counted as one player, and the latest answer to a question wins.
- Questions that may hint at health, ethnicity or religion are only asked after consent, and the server refuses to store them without it.
- The results of personal questions stay hidden until 20 players have answered them (`MIN_PERSONAL`), so a small group cannot guess who gave which answer.
- Players can delete everything from the start screen.
- `/privacy` says all this to players, in both languages (`lib/privacy.ts`). Change it whenever what the app stores changes.

## Where things are

| Folder | What it holds |
|---|---|
| `lib/players.ts` | Storing answers, percentages and results |
| `lib/board.ts`, `components/Board.tsx` | The leaderboard |
| `lib/crowd.ts`, `lib/sound.ts` | What the crowd does and what you hear, ported from the design |
| `components/Game.tsx` | The flow from question to question |
| `components/ResultPanels.tsx` | The results screens |
| `lib/card.ts`, `lib/compare.ts` | The card at the end, one SVG that is both shown and saved as a picture |

All sounds are CC0. The font is Baloo 2 (SIL Open Font License).
