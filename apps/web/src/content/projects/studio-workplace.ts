import { defineProject } from '../schema';

export default defineProject({
  slug: 'studio-workplace',
  title: 'Studio Workplace',
  category: 'commercial',
  typology: 'Creative workplace',
  status: 'sample-concept',
  clientConsent: null,
  location: 'Illustrative — not a real site',
  area: 'Approx. 480 m² (illustrative)',
  summary:
    'A sample concept for a creative studio on one open floor, balancing collaboration and concentration with oak, microcement and lime plaster.',
  description: [
    'This concept study imagines a workplace for a team of around forty on a single open floor. A central oak "workbench" spine holds shared tools and meeting tables, while quieter rooms line the perimeter.',
    'Microcement floors and lime-plastered walls keep the base calm and robust, so teams can pin up, build and rearrange without the space looking worn.',
  ],
  concept: 'A workshop spine for shared making, wrapped by quiet rooms for focus.',
  objectives: [
    'Support both collaborative and focused work on one floor',
    'Allow layouts to change without construction',
    'Use hard-wearing materials that look better with use',
  ],
  approach: [
    'Space planning compared three zoning strategies against the team’s daily routines.',
    'Joinery was designed on a modular grid so storage and tables can be reconfigured.',
  ],
  materials: [
    { materialId: 'natural-oak', application: 'Central workbench spine and shelving' },
    { materialId: 'microcement', application: 'Floors and reception counter' },
    { materialId: 'lime-plaster', application: 'Perimeter room walls' },
    { materialId: 'linen', application: 'Acoustic curtains for flexible rooms' },
  ],
  decisions: [
    {
      title: 'One spine, many uses',
      rationale:
        'Concentrating shared functions in one joinery element leaves the rest of the floor flexible.',
    },
    {
      title: 'Curtains instead of partitions',
      rationale: 'Heavy linen curtains create meeting rooms on demand without fixed walls.',
    },
  ],
  specifications: [
    { label: 'Typology', value: 'Open-plan workplace' },
    { label: 'Scope', value: 'Space planning, interior design, joinery' },
    { label: 'Workstations', value: 'Approx. 40' },
  ],
  heroImage: 'projects/studio-workplace/hero',
  heroAlt: 'Sample concept render of an open studio with a long oak workbench spine.',
  gallery: [
    {
      image: 'projects/studio-workplace/spine',
      caption: 'Workbench spine — shared tools and meeting tables.',
      alt: 'Long oak workbench with integrated shelving running through an open studio floor.',
    },
    {
      image: 'projects/studio-workplace/focus-room',
      caption: 'Focus room — linen curtain and plastered walls.',
      alt: 'Small meeting room enclosed by a heavy linen curtain and plastered walls.',
    },
  ],
  environment: null,
  featured: false,
  palette: ['#b8936a', '#a7a39b', '#e6e0d6', '#c9bda8'],
});
