/**
 * Studio philosophy content shared by the home and About pages.
 * Written as approach and capability — never as claims about history, clients or awards.
 */

export interface Principle {
  readonly id: string;
  readonly index: string;
  readonly title: string;
  readonly body: string;
}

export const introduction = {
  eyebrow: 'The studio',
  heading: 'Spaces explored with intelligence, resolved by designers, built with care.',
  body: [
    'We design interiors the way architects think about buildings: structure first, then light, then material, then everything you touch.',
    'AI lets us explore more possibilities, earlier. Designers decide which of them deserve to exist. And because we carry the work through to execution, what you approve is what gets built.',
  ],
} as const;

export const pillars: readonly Principle[] = [
  {
    id: 'ai-exploration',
    index: 'A',
    title: 'AI-assisted exploration',
    body: 'Wide option sets for layouts, palettes and light, generated early so more ideas can be tested and discarded before anyone commits.',
  },
  {
    id: 'designer-judgment',
    index: 'B',
    title: 'Designer judgment',
    body: 'Every option is weighed by people trained to see proportion, comfort and longevity. The final decisions are always human.',
  },
  {
    id: 'architectural-thinking',
    index: 'C',
    title: 'Architectural thinking',
    body: 'We start with the shell — volumes, openings, ceilings, circulation — so the interior is built into the space rather than applied to it.',
  },
  {
    id: 'real-execution',
    index: 'D',
    title: 'Real execution',
    body: 'Drawings, procurement, trades and quality checks under one accountable team, so the built space matches the approved design.',
  },
];

export const philosophy = {
  eyebrow: 'Philosophy',
  heading: 'Machines widen the field. People choose what matters.',
  ai: {
    label: 'What AI does',
    points: [
      'Generates many layout and palette options quickly',
      'Tests lighting across the day before scenes are finalised',
      'Keeps schedules, quantities and issue logs consistent',
    ],
  },
  human: {
    label: 'What designers do',
    points: [
      'Listen, interpret the brief and question assumptions',
      'Select, refine and draw every element of the scheme',
      'Choose materials by hand and protect the intent on site',
    ],
  },
} as const;

export const qualityStandards: readonly Principle[] = [
  {
    id: 'documented',
    index: '01',
    title: 'Everything documented',
    body: 'Drawings, specifications and schedules precise enough to price and build without guesswork.',
  },
  {
    id: 'tested-before-built',
    index: '02',
    title: 'Tested before built',
    body: 'Proportion, material and light reviewed in 3D before orders are placed.',
  },
  {
    id: 'inspected',
    index: '03',
    title: 'Inspected at every stage',
    body: 'Stage inspections and snag tracking, closed out before handover.',
  },
  {
    id: 'cared-for',
    index: '04',
    title: 'Designed to age well',
    body: 'Materials chosen for how they wear, with care guidance handed over with the keys.',
  },
];

export const expertise: readonly string[] = [
  'Residential interiors — apartments, villas and second homes',
  'Hospitality — lobbies, lounges, bars and restaurants',
  'Workplace and retail interiors',
  'Bespoke joinery and furniture',
  'Lighting design and daylight studies',
  'Interactive 3D environments and visualization',
];
