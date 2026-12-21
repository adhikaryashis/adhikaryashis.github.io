import { defineBrand } from './schema';

/**
 * ─────────────────────────────────────────────────────────────────────────────
 *  BRAND IDENTITY — the single place to change who the studio is.
 *  Placeholders in [BRACKETS] are intentionally unconfigured. Run
 *  `npm run brand:check` to list what remains. Do not invent values.
 *  Colours: ./theme.ts · Typography: ./fonts.ts · Logo file: public/brand/
 * ─────────────────────────────────────────────────────────────────────────────
 */
export const brandConfig = defineBrand({
  identity: {
    name: '[COMPANY NAME]',
    shortName: '[COMPANY]',
    tagline: '[BRAND TAGLINE]',
    descriptor:
      'Interior architecture, interior design and turnkey execution — explored with AI, resolved by designers, built with care.',
    mission: '[MISSION STATEMENT]',
    vision: '[VISION STATEMENT]',
    manifesto: [
      '[BRAND MANIFESTO — OPENING STATEMENT]',
      '[BRAND MANIFESTO — HOW WE THINK ABOUT SPACE]',
      '[BRAND MANIFESTO — WHAT WE PROMISE CLIENTS]',
    ],
    values: [
      { title: '[CORE VALUE 1]', description: '[CORE VALUE 1 — ONE-SENTENCE DESCRIPTION]' },
      { title: '[CORE VALUE 2]', description: '[CORE VALUE 2 — ONE-SENTENCE DESCRIPTION]' },
      { title: '[CORE VALUE 3]', description: '[CORE VALUE 3 — ONE-SENTENCE DESCRIPTION]' },
      { title: '[CORE VALUE 4]', description: '[CORE VALUE 4 — ONE-SENTENCE DESCRIPTION]' },
    ],
  },
  logo: {
    wordmark: '[COMPANY NAME]',
    src: null,
    alt: '[COMPANY NAME] — home',
  },
  contact: {
    email: 'ashisadhikary71@gmail.com',
    phone: '+91 98300 93798',
    hours: '[STUDIO HOURS]',
  },
  location: {
    city: 'Kolkata',
    region: 'West Bengal',
    country: 'India',
    streetAddress: null,
    postalCode: null,
    serviceArea: '[SERVICE AREA — TO BE CONFIRMED]',
  },
  social: [
    { platform: 'instagram', label: 'Instagram', url: '[INSTAGRAM URL]' },
    { platform: 'linkedin', label: 'LinkedIn', url: '[LINKEDIN URL]' },
    { platform: 'pinterest', label: 'Pinterest', url: '[PINTEREST URL]' },
  ],
  /** Owner-approved attribution for the site's design and engineering. */
  credit: {
    name: 'Avishake Adhikary',
    url: 'https://avishakeadhikary.github.io',
  },
  registration: {
    legalName: null,
    companyNumber: null,
    taxId: null,
  },
});
