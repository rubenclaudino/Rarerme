/** The logo: you in red, two people behind you. Holes and gaps are cut out, so it sits on any ground. The two behind take the text colour. */
export const LOGO = { width: 104, height: 84 };
const person = (x: number, y: number, r: number, body: string) => `<path d="${body}"/><circle cx="${x}" cy="${y}" r="${r}"/>`;
const YOU = person(52, 21.69, 18.28, 'M25 84V61.15a27 24.92 0 0 1 54 0V84z');
export const logoSvg = (id: string) =>
  `<mask id="${id}" maskUnits="userSpaceOnUse" x="0" y="0" width="104" height="84"><path fill="#fff" d="M0 0h104v84H0z"/>` +
  `<g fill="#000" stroke="#000" stroke-width="6">${YOU}</g><g fill="#000"><circle cx="12.95" cy="44.77" r="2.22"/><circle cx="21.05" cy="44.77" r="2.22"/><circle cx="82.95" cy="44.77" r="2.22"/><circle cx="91.05" cy="44.77" r="2.22"/></g></mask>` +
  `<g fill="currentColor" mask="url(#${id})">${person(17, 44.77, 11.51, 'M0 84V69.62a17 15.69 0 0 1 34 0V84z')}${person(87, 44.77, 11.51, 'M70 84V69.62a17 15.69 0 0 1 34 0V84z')}</g>` +
  `<g fill="#c81e1e">${YOU}</g><g fill="#fff"><circle cx="45.56" cy="21.69" r="3.53"/><circle cx="58.44" cy="21.69" r="3.53"/></g>`;
