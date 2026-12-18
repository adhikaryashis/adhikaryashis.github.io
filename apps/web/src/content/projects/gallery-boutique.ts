import { defineProject } from '../schema';

export default defineProject({
  slug: 'gallery-boutique',
  title: 'Gallery Boutique',
  category: 'commercial',
  typology: 'Retail boutique',
  status: 'sample-concept',
  clientConsent: null,
  location: 'Illustrative — not a real site',
  area: 'Approx. 95 m² (illustrative)',
  summary:
    'A sample concept for a small boutique treated like a gallery — Carrara plinths, brass rails and lime plaster that let the product lead.',
  description: [
    'This concept study explores a compact boutique where each product is displayed like an exhibit. A few precise pieces — marble plinths, brass hanging rails and a single long counter — do all the work.',
    'The room is kept almost entirely white and stone-toned, so colour arrives only with the merchandise.',
  ],
  concept: 'Fewer, better fixtures — a gallery where the product is the only colour in the room.',
  objectives: [
    'Display a small, changing collection with flexibility',
    'Create a memorable storefront within a narrow frontage',
    'Use fixtures that can be reconfigured each season',
  ],
  approach: [
    'Display studies tested plinth heights and spacing in 3D before fabrication.',
    'Track lighting on a continuous brass rail allows displays to move without rewiring.',
  ],
  materials: [
    { materialId: 'carrara-marble', application: 'Display plinths and counter top' },
    { materialId: 'brushed-brass', application: 'Hanging rails and lighting track' },
    { materialId: 'lime-plaster', application: 'Walls and ceiling' },
    { materialId: 'natural-oak', application: 'Fitting-room doors and floor' },
  ],
  decisions: [
    {
      title: 'Plinths as furniture',
      rationale: 'Movable marble plinths let the layout change with each collection.',
    },
    {
      title: 'Light on a rail',
      rationale: 'A single continuous track keeps the ceiling clean and the lighting flexible.',
    },
  ],
  specifications: [
    { label: 'Typology', value: 'Boutique retail' },
    { label: 'Scope', value: 'Interior design, fixtures, lighting' },
    { label: 'Frontage', value: 'Approx. 5 m' },
  ],
  heroImage: 'projects/gallery-boutique/hero',
  heroAlt: 'Sample concept render of a white boutique with Carrara marble plinths and brass rails.',
  gallery: [
    {
      image: 'projects/gallery-boutique/plinths',
      caption: 'Plinths — Carrara marble at three heights.',
      alt: 'Three white marble plinths of different heights displaying objects.',
    },
    {
      image: 'projects/gallery-boutique/rail',
      caption: 'Rail — brushed brass hanging and lighting track.',
      alt: 'Brushed brass hanging rail with a lighting track running above it.',
    },
  ],
  environment: null,
  featured: false,
  palette: ['#e9e7e2', '#b8955a', '#e6e0d6', '#b8936a'],
});
