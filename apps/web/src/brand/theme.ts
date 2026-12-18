import { defineTheme } from './schema';

/**
 * BRAND COLOURS — provisional placeholders.
 *   primary   → [PRIMARY BRAND COLOR]   (currently a muted bronze accent)
 *   secondary → [SECONDARY BRAND COLOR] (currently a deep verdigris)
 * The light ("Stone") and dark ("Graphite") palettes in
 * `src/design-system/tokens/palettes.css` derive their accent roles from these.
 */
export const brandTheme = defineTheme({
  colors: {
    primary: '#8a6a46',
    secondary: '#3d4b47',
  },
});
