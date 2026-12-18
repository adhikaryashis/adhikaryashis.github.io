import { defineProject } from '../schema';

export default defineProject({
  slug: 'courtyard-residence',
  title: 'Courtyard Residence',
  category: 'residential',
  typology: 'Family residence · living pavilion',
  status: 'sample-concept',
  clientConsent: null,
  location: 'Illustrative — not a real site',
  area: 'Approx. 320 m² (illustrative)',
  summary:
    'A sample concept for a family home arranged around a planted courtyard, where travertine, oak and lime plaster carry daylight deep into the plan.',
  description: [
    'This concept study imagines a single-storey family residence organised around an open courtyard. Living, dining and kitchen open onto the court through full-height glazing, so every main room borrows its light and view from the same planted centre.',
    'The material palette is deliberately short — travertine floors running from inside to out, rift-cut oak joinery and breathable lime plaster walls — so the architecture, not decoration, sets the mood.',
  ],
  concept:
    'Treat the courtyard as the largest room in the house, and let the interior read as a continuous stone-and-timber shell around it.',
  objectives: [
    'Bring daylight into the centre of a deep plan without overheating',
    'Give a busy family a calm, uncluttered living pavilion with generous storage',
    'Blur the threshold between inside and the courtyard',
  ],
  approach: [
    'Space planning studies tested three courtyard positions; the central option gave every principal room a garden aspect.',
    'Full-height oak storage walls absorb everyday clutter so open surfaces stay clear.',
    'Interactive 3D lighting studies compared morning and golden-hour light to set glazing depth and ceiling heights.',
  ],
  materials: [
    {
      materialId: 'travertine',
      application: 'Floors throughout, continuing onto the courtyard terrace',
    },
    { materialId: 'natural-oak', application: 'Storage walls, kitchen fronts and window seats' },
    { materialId: 'lime-plaster', application: 'Walls and ceilings in living spaces' },
    { materialId: 'linen', application: 'Curtains and upholstered seating' },
    { materialId: 'brushed-brass', application: 'Door furniture and pendant details' },
  ],
  decisions: [
    {
      title: 'One floor finish, inside and out',
      rationale:
        'Matching travertine levels across the glazing line makes the courtyard read as part of the room.',
    },
    {
      title: 'Storage as architecture',
      rationale:
        'Deep oak walls double as thermal mass and acoustic absorption while hiding everyday objects.',
    },
    {
      title: 'Deep reveals, not blinds',
      rationale: 'A 600 mm window reveal shades high summer sun while admitting low winter light.',
    },
  ],
  specifications: [
    { label: 'Typology', value: 'Single-storey residence' },
    { label: 'Scope', value: 'Interior architecture, interior design, joinery, lighting' },
    { label: 'Key spaces', value: 'Living pavilion, kitchen, dining, courtyard' },
    { label: 'Ceiling height', value: '3.2 m in the living pavilion' },
  ],
  heroImage: 'projects/courtyard-residence/hero',
  heroAlt:
    'Sample concept render of a travertine-floored living pavilion opening onto a planted courtyard.',
  gallery: [
    {
      image: 'projects/courtyard-residence/living',
      caption: 'Living pavilion — oak storage wall and courtyard glazing.',
      alt: 'Living room with a full-height oak storage wall facing floor-to-ceiling courtyard windows.',
    },
    {
      image: 'projects/courtyard-residence/kitchen',
      caption: 'Kitchen — travertine island and lime-plastered walls.',
      alt: 'Kitchen with a travertine island, oak cabinetry and softly textured plaster walls.',
    },
    {
      image: 'projects/courtyard-residence/threshold',
      caption: 'Threshold — the floor continues onto the terrace.',
      alt: 'Travertine floor continuing through a wide glazed opening onto the courtyard terrace.',
    },
  ],
  environment: 'living-pavilion',
  featured: true,
  palette: ['#d9ccb6', '#b8936a', '#e6e0d6', '#c9bda8', '#b8955a'],
});
