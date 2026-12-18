import { defineProject } from '../schema';

export default defineProject({
  slug: 'atrium-hotel-lobby',
  title: 'Atrium Hotel Lobby',
  category: 'hospitality',
  typology: 'Hotel lobby & lounge',
  status: 'sample-concept',
  clientConsent: null,
  location: 'Illustrative — not a real site',
  area: 'Approx. 640 m² (illustrative)',
  summary:
    'A sample concept for a hotel lobby beneath a skylit atrium, where a travertine reception and brass-lined lounge choreograph arrival.',
  description: [
    'This concept study imagines the ground floor of a mid-sized hotel: arrival, reception, a lounge and a bar arranged under a tall atrium.',
    'Arrival is treated as a sequence — compression at the entrance, release under the skylight, then intimacy in the lounge — with materials stepping from stone to timber to textile as guests move deeper in.',
  ],
  concept:
    'Arrival as a sequence of compression and release, with materials softening as guests move inward.',
  objectives: [
    'Make reception legible within seconds of entering',
    'Create lounge zones that work for a single guest or a group of ten',
    'Hold a consistent atmosphere from morning coffee to late evening',
  ],
  approach: [
    'Circulation studies separated luggage, arrival and lounge routes so each zone stays calm.',
    'Lighting scenes were designed for five times of day and reviewed in the interactive environment.',
    'Durable, repairable finishes were specified for high-traffic surfaces.',
  ],
  materials: [
    { materialId: 'travertine', application: 'Reception desk and atrium floor' },
    { materialId: 'brushed-brass', application: 'Lounge screens, bar front and lighting' },
    { materialId: 'walnut', application: 'Lounge panelling and furniture' },
    { materialId: 'boucle', application: 'Lounge seating' },
    { materialId: 'microcement', application: 'Back-of-house and bar counter' },
  ],
  decisions: [
    {
      title: 'Reception as a monolith',
      rationale:
        'A single travertine block under the skylight makes reception the first thing guests read.',
    },
    {
      title: 'Screens, not walls',
      rationale:
        'Brass-and-walnut screens define lounge zones while keeping sightlines and daylight open.',
    },
  ],
  specifications: [
    { label: 'Typology', value: 'Hotel lobby, lounge and bar' },
    { label: 'Scope', value: 'Interior architecture, lighting, FF&E, 3D environment' },
    { label: 'Atrium height', value: '11 m to skylight' },
    { label: 'Lounge capacity', value: 'Approx. 60 covers' },
  ],
  heroImage: 'projects/atrium-hotel-lobby/hero',
  heroAlt:
    'Sample concept render of a skylit hotel atrium with a monolithic travertine reception desk.',
  gallery: [
    {
      image: 'projects/atrium-hotel-lobby/reception',
      caption: 'Reception — a travertine monolith beneath the skylight.',
      alt: 'Travertine reception desk lit from above by a tall atrium skylight.',
    },
    {
      image: 'projects/atrium-hotel-lobby/lounge',
      caption: 'Lounge — brass screens and bouclé seating.',
      alt: 'Lounge seating in ivory bouclé framed by brushed-brass and walnut screens.',
    },
    {
      image: 'projects/atrium-hotel-lobby/bar',
      caption: 'Bar — microcement counter with a brass front.',
      alt: 'Bar counter in warm grey microcement with a brushed-brass front panel.',
    },
  ],
  environment: 'hospitality-lounge',
  featured: true,
  palette: ['#d9ccb6', '#b8955a', '#5b3f2c', '#e8e1d4', '#a7a39b'],
});
