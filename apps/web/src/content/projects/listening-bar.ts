import { defineProject } from '../schema';

export default defineProject({
  slug: 'listening-bar',
  title: 'Listening Bar',
  category: 'hospitality',
  typology: 'Bar · acoustic interior',
  status: 'sample-concept',
  clientConsent: null,
  location: 'Illustrative — not a real site',
  area: 'Approx. 140 m² (illustrative)',
  summary:
    'A sample concept for an intimate listening bar where walnut, linen and bronze are tuned as much for sound as for sight.',
  description: [
    'This concept study explores a small bar designed around recorded music. Every surface is considered acoustically: absorptive linen panels, diffusing walnut slats and a heavy bronze-topped bar that anchors the room.',
    'Lighting is low and directional, pooling on the bar and the record wall so the rest of the room falls into a warm shadow.',
  ],
  concept:
    'An instrument you can sit inside — every surface tuned for sound, every light aimed at what matters.',
  objectives: [
    'Achieve a short, even reverberation time for clear playback at low volume',
    'Seat guests so every position has a sightline to the record wall',
    'Keep the palette dark and warm without feeling heavy',
  ],
  approach: [
    'Acoustic zoning placed absorption behind seating and diffusion opposite the speakers.',
    'A section study set a dropped timber ceiling over the bar to compress the space and focus sound.',
  ],
  materials: [
    { materialId: 'walnut', application: 'Slatted diffuser walls and record shelving' },
    { materialId: 'linen', application: 'Acoustic wall panels and banquettes' },
    { materialId: 'bronze', application: 'Bar top edge and lighting' },
    { materialId: 'nero-marquina', application: 'Bar counter surface' },
  ],
  decisions: [
    {
      title: 'Slats with a purpose',
      rationale: 'Varying slat depths diffuse reflections instead of decorating the wall.',
    },
    {
      title: 'Light only what matters',
      rationale: 'Narrow-beam fixtures on the bar and records keep the room dark and focused.',
    },
  ],
  specifications: [
    { label: 'Typology', value: 'Bar and listening room' },
    { label: 'Scope', value: 'Interior design, acoustics coordination, joinery, lighting' },
    { label: 'Seating', value: 'Approx. 40 covers' },
  ],
  heroImage: 'projects/listening-bar/hero',
  heroAlt: 'Sample concept render of a dark walnut-lined bar with a softly lit record wall.',
  gallery: [
    {
      image: 'projects/listening-bar/bar',
      caption: 'Bar — Nero Marquina counter with a bronze edge.',
      alt: 'Black marble bar counter with a bronze edge under narrow pools of light.',
    },
    {
      image: 'projects/listening-bar/records',
      caption: 'Record wall — walnut shelving and diffuser slats.',
      alt: 'Wall of walnut record shelving between vertical diffuser slats.',
    },
  ],
  environment: null,
  featured: false,
  palette: ['#5b3f2c', '#c9bda8', '#5a4632', '#232220'],
});
