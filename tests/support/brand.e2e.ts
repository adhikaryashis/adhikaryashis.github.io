/**
 * E2E brand fixture. `npm run build:e2e` (E2E_BRAND_FIXTURE=1) aliases
 * `@brand-config` to this file so the enquiry composer has a configured address
 * to compose to. Every value here is obviously fake (`.test` is a reserved TLD,
 * 555 numbers are fictional) and never reaches a production build.
 */
import { brandConfig as base } from '../../apps/web/src/brand/brand.config';

export const brandConfig = {
  ...base,
  contact: {
    ...base.contact,
    email: 'studio@example.test',
    phone: '+1 555 0100',
  },
};
