import { LOGO, logoSvg } from '@/lib/logo';

/** The logo with the name beside it. */
export const Logo = () => (
  <span className="logo">
    <svg viewBox={`0 0 ${LOGO.width} ${LOGO.height}`} aria-hidden="true" dangerouslySetInnerHTML={{ __html: logoSvg('logo-gap') }} />
    <span>RarerMe</span>
  </span>
);
