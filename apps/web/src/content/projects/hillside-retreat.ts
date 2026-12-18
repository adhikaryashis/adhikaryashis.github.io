import { defineProject } from '../schema';

export default defineProject({
  slug: 'hillside-retreat',
  title: 'Hillside Retreat',
  category: 'residential',
  typology: 'Second home · dining gallery',
  status: 'sample-concept',
  clientConsent: null,
  location: 'Illustrative — not a real site',
  area: 'Approx. 210 m² (illustrative)',
  summary:
    'A sample concept for a weekend house on a slope, built around a long dining gallery that frames the valley in walnut and Nero Marquina.',
  description: [
    'This concept study explores a compact second home stepping down a hillside. The plan is organised as a sequence of rooms along a single gallery, ending in a dining room that cantilevers toward the view.',
    'Darker materials — walnut, black marble and patinated bronze — make the interior recede so the landscape becomes the focal point, while bouclé and lime plaster keep the rooms warm.',
  ],
  concept:
    'A gallery of rooms that steps down the slope, darkening toward the view so the landscape reads brightest.',
  objectives: [
    'Make the dining table the social centre of weekend life',
    'Frame long views without glare or reflections at night',
    'Keep maintenance low for a house used intermittently',
  ],
  approach: [
    'Section studies set floor levels to follow the slope and keep sightlines open from the entrance to the valley.',
    'Lighting design layered low, warm practicals so the glazing does not mirror the room after dark.',
    'Material selection favoured finishes that patinate gracefully between visits.',
  ],
  materials: [
    { materialId: 'walnut', application: 'Dining table, wall panelling and sideboard' },
    { materialId: 'nero-marquina', application: 'Dining sideboard top and fireplace surround' },
    { materialId: 'bronze', application: 'Pendant, door pulls and window frames' },
    { materialId: 'boucle', application: 'Dining chairs and lounge seating' },
    { materialId: 'lime-plaster', application: 'Walls and vaulted ceiling' },
  ],
  decisions: [
    {
      title: 'Dark interior, bright view',
      rationale:
        'Lower interior reflectance reduces glare and night-time reflections on the large glazing.',
    },
    {
      title: 'A table, not a room',
      rationale: 'A single 3.6 m walnut table organises the dining gallery and anchors the plan.',
    },
  ],
  specifications: [
    { label: 'Typology', value: 'Weekend house on a slope' },
    { label: 'Scope', value: 'Interior architecture, lighting, bespoke furniture' },
    { label: 'Key spaces', value: 'Dining gallery, lounge, entrance sequence' },
    { label: 'Dining table', value: '3.6 m solid walnut, bespoke' },
  ],
  heroImage: 'projects/hillside-retreat/hero',
  heroAlt: 'Sample concept render of a walnut dining gallery facing a wide window onto a valley.',
  gallery: [
    {
      image: 'projects/hillside-retreat/dining',
      caption: 'Dining gallery — walnut table under a bronze pendant.',
      alt: 'Long walnut dining table with bouclé chairs beneath a bronze pendant light.',
    },
    {
      image: 'projects/hillside-retreat/fireplace',
      caption: 'Fireplace — Nero Marquina surround and plastered vault.',
      alt: 'Black marble fireplace set into a softly lit lime-plastered wall.',
    },
    {
      image: 'projects/hillside-retreat/evening',
      caption: 'Evening — low practical light keeps the glazing clear.',
      alt: 'Dining room at dusk lit by low warm lamps, with the valley still visible through the glass.',
    },
  ],
  environment: 'dining-gallery',
  featured: true,
  palette: ['#5b3f2c', '#232220', '#5a4632', '#e8e1d4', '#e6e0d6'],
});
