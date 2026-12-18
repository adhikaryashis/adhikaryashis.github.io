import { processStepSchema, type ProcessStep } from './schema';

/**
 * The studio's six-step process. The `aiRole` / `humanRole` pair states plainly
 * where AI-assisted exploration contributes and where designers decide.
 */
export const processSteps: readonly ProcessStep[] = processStepSchema.array().parse([
  {
    id: 'consultation',
    index: '01',
    title: 'Consultation',
    summary:
      'We listen first — to how you live or operate, the constraints of the site, and what the space must make possible.',
    activities: [
      'Briefing conversation and site visit',
      'Measured survey and photographic record',
      'Budget, programme and priorities workshop',
    ],
    outputs: ['Written brief', 'Survey drawings', 'Indicative budget framework'],
    aiRole: 'Organises survey data and surfaces precedents that match the brief.',
    humanRole:
      'Designers interpret what matters, question assumptions and agree the brief with you.',
  },
  {
    id: 'design-development',
    index: '02',
    title: 'Design development',
    summary:
      'Planning studies become a resolved spatial concept: circulation, proportion, light and the sequence of rooms.',
    activities: [
      'Space planning options and adjacency studies',
      'Concept narrative and reference boards',
      'Reflected ceiling and joinery strategy',
    ],
    outputs: ['Concept plans', 'Design narrative', 'Preliminary sections and elevations'],
    aiRole: 'Generates wide option sets quickly so more layouts can be tested and discarded.',
    humanRole:
      'Designers select, refine and draw the scheme — every line is a decision someone owns.',
  },
  {
    id: 'visualization',
    index: '03',
    title: 'Visualization',
    summary:
      'You walk the space before it exists, through 3D environments, renders and studies of light across the day.',
    activities: [
      'Interactive 3D walkthroughs',
      'Photographic renders of key views',
      'Daylight and artificial lighting studies',
    ],
    outputs: ['3D environment', 'Render set', 'Lighting study'],
    aiRole: 'Accelerates early mood and lighting explorations before final scenes are built.',
    humanRole:
      'Designers compose views, calibrate materials and judge what feels right — not just what renders well.',
  },
  {
    id: 'material-selection',
    index: '04',
    title: 'Material selection',
    summary:
      'Stone, timber, metal and textile are chosen in hand, tested against light, use and maintenance.',
    activities: [
      'Physical sample boards',
      'Finish and maintenance review',
      'Procurement and lead-time check',
    ],
    outputs: ['Material schedule', 'Finish specifications', 'Sample board'],
    aiRole: 'Compares specifications and flags availability or lead-time risks.',
    humanRole:
      'Designers and you choose by touch, colour under real light and long-term character.',
  },
  {
    id: 'execution',
    index: '05',
    title: 'Execution',
    summary:
      'Drawings become a built interior: coordinated trades, controlled sequencing and quality checked at every stage.',
    activities: [
      'Construction drawing package',
      'Contractor coordination and site supervision',
      'Quality inspections and snag tracking',
    ],
    outputs: ['Construction documents', 'Programme', 'Inspection records'],
    aiRole: 'Keeps schedules, quantities and issue logs consistent across the team.',
    humanRole:
      'Site teams and designers resolve details, approve workmanship and protect the design intent.',
  },
  {
    id: 'handover',
    index: '06',
    title: 'Handover',
    summary: 'A finished, documented space — with care guidance so it ages as intended.',
    activities: [
      'Final inspection and snag close-out',
      'Styling and installation',
      'Care and maintenance guidance',
    ],
    outputs: ['Handover pack', 'Maintenance guide', 'As-built record'],
    aiRole: 'Compiles the as-built record and maintenance information.',
    humanRole: 'The team walks the space with you and stays accountable for what was built.',
  },
]);

export function processStepById(id: string): ProcessStep | undefined {
  return processSteps.find((step) => step.id === id);
}
