import { serviceSchema, SERVICE_DISCIPLINES, type Service, type ServiceDiscipline } from './schema';

/**
 * Twelve services across four disciplines. Copy describes capabilities, never
 * claims (no awards, client counts or years in business). Availability stays
 * "to-be-confirmed" until the owner supplies service-area details.
 */
export const services: readonly Service[] = serviceSchema.array().parse([
  // ── Design ──────────────────────────────────────────────────────────────
  {
    slug: 'interior-architecture',
    title: 'Interior architecture',
    discipline: 'design',
    summary:
      'Reshaping the structure of a space — walls, openings, volumes and light — before a single object is placed.',
    intro:
      'Interior architecture works on the bones of a space. We study how volumes connect, where light enters and how people move, then reshape partitions, ceilings and openings so the architecture itself does the work.',
    scope: [
      'Spatial reconfiguration and partition design',
      'Ceiling geometry, bulkheads and integrated services',
      'Openings, thresholds and sightline studies',
      'Coordination with structural and MEP consultants',
    ],
    deliverables: [
      'Proposed plans and sections',
      'Reflected ceiling plans',
      'Demolition and construction layouts',
      'Design intent report',
    ],
    processRole:
      'Leads design development and sets the framework every later decision sits within.',
    processSteps: ['consultation', 'design-development'],
    relatedServices: ['space-planning', 'technical-documentation', 'lighting-design'],
    illustration: 'section',
    availability: 'to-be-confirmed',
  },
  {
    slug: 'interior-design',
    title: 'Interior design',
    discipline: 'design',
    summary:
      'A complete interior scheme: atmosphere, palette, furniture and detail resolved into one coherent language.',
    intro:
      'Interior design gives a space its character. We compose palette, furniture, textiles and objects around how the room will actually be used — so the result feels inevitable rather than decorated.',
    scope: [
      'Concept narrative and mood development',
      'Furniture, fixtures and equipment selection',
      'Colour, texture and finish palette',
      'Art, objects and styling direction',
    ],
    deliverables: [
      'Concept boards',
      'Furniture layout and schedule',
      'Finish and colour schedule',
      'Elevations of key walls',
    ],
    processRole:
      'Runs from concept through material selection, translating the brief into a resolved atmosphere.',
    processSteps: ['design-development', 'visualization', 'material-selection'],
    relatedServices: ['material-curation', 'bespoke-joinery', '3d-visualization'],
    illustration: 'elevation',
    availability: 'to-be-confirmed',
  },
  {
    slug: 'bespoke-joinery',
    title: 'Bespoke joinery & furniture',
    discipline: 'design',
    summary:
      'Built-in and freestanding pieces designed to the millimetre — storage, kitchens, wardrobes and statement furniture.',
    intro:
      'Joinery is where an interior becomes precise. We design cabinetry, wall panelling and furniture around the dimensions, habits and objects of the people who will use them, and detail them for the workshop.',
    scope: [
      'Kitchens, wardrobes and storage systems',
      'Wall panelling and integrated shelving',
      'Freestanding furniture design',
      'Hardware, edge and junction detailing',
    ],
    deliverables: [
      'Joinery drawings and details',
      'Material and hardware schedules',
      'Workshop-ready shop drawing review',
    ],
    processRole:
      'Develops alongside the interior scheme and is resolved fully before execution begins.',
    processSteps: ['design-development', 'material-selection', 'execution'],
    relatedServices: ['interior-design', 'technical-documentation', 'site-supervision'],
    illustration: 'detail',
    availability: 'to-be-confirmed',
  },
  {
    slug: 'lighting-design',
    title: 'Lighting design',
    discipline: 'design',
    summary:
      'Layered daylight and artificial lighting that shapes mood across the day, from morning light to late evening.',
    intro:
      'Light decides how materials read and how a room feels at each hour. We plan daylight, ambient, task and accent layers together, then test them in 3D lighting studies before anything is installed.',
    scope: [
      'Daylight analysis and glare control',
      'Layered lighting plans and scenes',
      'Fixture selection and integration details',
      'Control and dimming strategy',
    ],
    deliverables: [
      'Lighting layout',
      'Fixture schedule',
      'Lighting scene descriptions',
      'Day-to-night lighting study',
    ],
    processRole: 'Shapes design development and is verified during visualization.',
    processSteps: ['design-development', 'visualization'],
    relatedServices: ['interior-architecture', '3d-visualization', 'virtual-environments'],
    illustration: 'section',
    availability: 'to-be-confirmed',
  },

  // ── Planning ────────────────────────────────────────────────────────────
  {
    slug: 'space-planning',
    title: 'Space planning',
    discipline: 'planning',
    summary:
      'Layouts tested against how you live or operate — adjacency, circulation and storage worked out before style.',
    intro:
      'Good planning is invisible: things are simply where you need them. We generate and compare layout options, test circulation and furniture fit, and agree a plan that serves daily life or operations first.',
    scope: [
      'Adjacency and zoning studies',
      'Circulation and accessibility review',
      'Furniture fit and clearance testing',
      'Storage and services allocation',
    ],
    deliverables: [
      'Layout options with comparison notes',
      'Recommended space plan',
      'Area schedule',
    ],
    processRole: 'The first design output after consultation; every later decision depends on it.',
    processSteps: ['consultation', 'design-development'],
    relatedServices: ['interior-architecture', 'feasibility-and-budgeting', 'interior-design'],
    illustration: 'plan',
    availability: 'to-be-confirmed',
  },
  {
    slug: 'feasibility-and-budgeting',
    title: 'Feasibility & budgeting',
    discipline: 'planning',
    summary:
      'An early, honest view of what is possible for the space, the budget and the timeline — before commitments are made.',
    intro:
      'Before design deepens, we test the brief against the realities of the site, budget and programme. The result is a clear picture of priorities, risks and the trade-offs worth making.',
    scope: [
      'Site and existing-condition assessment',
      'Cost planning by work package',
      'Programme and phasing options',
      'Risk and constraint register',
    ],
    deliverables: ['Feasibility summary', 'Indicative cost plan', 'Outline programme'],
    processRole:
      'Frames the project during consultation and is refined as design decisions firm up.',
    processSteps: ['consultation', 'design-development'],
    relatedServices: ['space-planning', 'turnkey-execution', 'technical-documentation'],
    illustration: 'gantt',
    availability: 'to-be-confirmed',
  },
  {
    slug: 'technical-documentation',
    title: 'Technical documentation',
    discipline: 'planning',
    summary:
      'Construction-ready drawings and specifications that let contractors build the design exactly as intended.',
    intro:
      'Design intent survives construction only if it is documented precisely. We produce coordinated drawings, details and specifications that contractors can price and build from without guesswork.',
    scope: [
      'General arrangement and setting-out drawings',
      'Construction details and sections',
      'Finish, fixture and joinery specifications',
      'Consultant drawing coordination',
    ],
    deliverables: [
      'Construction drawing package',
      'Specification document',
      'Door, finish and fixture schedules',
    ],
    processRole: 'Bridges design and execution; the package contractors price and build from.',
    processSteps: ['design-development', 'execution'],
    relatedServices: ['interior-architecture', 'bespoke-joinery', 'site-supervision'],
    illustration: 'detail',
    availability: 'to-be-confirmed',
  },

  // ── Visualization ───────────────────────────────────────────────────────
  {
    slug: '3d-visualization',
    title: '3D visualization',
    discipline: 'visualization',
    summary:
      'Photographic renders of key views, so decisions on proportion, material and light are made with confidence.',
    intro:
      'Renders let you see a space before committing to it. We build accurate 3D scenes from the design drawings, calibrate real material references and compose views that answer specific design questions.',
    scope: [
      'Scene building from design drawings',
      'Material calibration against physical samples',
      'Key-view composition and rendering',
      'Revision rounds tied to design decisions',
    ],
    deliverables: [
      'Render set of agreed views',
      'Material study renders',
      'Comparison renders of design options',
    ],
    processRole: 'Tests design development and supports material selection.',
    processSteps: ['visualization', 'material-selection'],
    relatedServices: ['virtual-environments', 'lighting-design', 'material-curation'],
    illustration: 'perspective',
    availability: 'to-be-confirmed',
  },
  {
    slug: 'virtual-environments',
    title: 'Interactive 3D environments',
    discipline: 'visualization',
    summary:
      'Explorable 3D rooms in the browser — change materials, shift the light and move between spaces yourself.',
    intro:
      'An interactive environment lets you explore at your own pace: orbit the room, switch finishes, move from morning to evening light and walk through to the next space. It turns design reviews into conversations.',
    scope: [
      'Real-time scene preparation and optimisation',
      'Material and lighting variants',
      'Annotated hotspots and design notes',
      'Browser delivery on desktop and mobile',
    ],
    deliverables: [
      'Interactive environment link',
      'Material and lighting variant set',
      'Poster renders for non-3D devices',
    ],
    processRole: 'Used during visualization and material selection to review options together.',
    processSteps: ['visualization', 'material-selection'],
    relatedServices: ['3d-visualization', 'lighting-design', 'interior-design'],
    illustration: 'axonometric',
    availability: 'to-be-confirmed',
  },
  {
    slug: 'material-curation',
    title: 'Material & finish curation',
    discipline: 'visualization',
    summary:
      'Stone, timber, metal and textile chosen in hand and tested against light, use and long-term care.',
    intro:
      'Materials carry most of what a space feels like. We assemble physical sample boards, check performance and maintenance, and match every finish to its 3D counterpart so what you approve is what gets built.',
    scope: [
      'Sample sourcing and physical boards',
      'Performance and maintenance assessment',
      'Digital material matching for 3D reviews',
      'Supplier and lead-time coordination',
    ],
    deliverables: ['Material board', 'Finish schedule', 'Care and maintenance notes'],
    processRole: 'The core of material selection, informed by visualization.',
    processSteps: ['visualization', 'material-selection'],
    relatedServices: ['interior-design', '3d-visualization', 'bespoke-joinery'],
    illustration: 'material-board',
    availability: 'to-be-confirmed',
  },

  // ── Execution ───────────────────────────────────────────────────────────
  {
    slug: 'turnkey-execution',
    title: 'Turnkey execution',
    discipline: 'execution',
    summary:
      'One accountable team from drawings to handover — procurement, trades, programme and quality under one roof.',
    intro:
      'Turnkey delivery means a single point of responsibility. We procure, coordinate trades, manage the programme and inspect quality throughout, so the finished space matches the approved design.',
    scope: [
      'Procurement and vendor management',
      'Trade coordination and sequencing',
      'Programme and cost tracking',
      'Quality inspections and snag close-out',
    ],
    deliverables: ['Project programme', 'Progress reports', 'Inspection records', 'Handover pack'],
    processRole: 'Owns execution and handover.',
    processSteps: ['execution', 'handover'],
    relatedServices: ['site-supervision', 'feasibility-and-budgeting', 'technical-documentation'],
    illustration: 'gantt',
    availability: 'to-be-confirmed',
  },
  {
    slug: 'site-supervision',
    title: 'Site supervision',
    discipline: 'execution',
    summary:
      'Design oversight on site — resolving details, reviewing workmanship and protecting the design intent.',
    intro:
      'Even with a contractor you appoint, design intent needs a guardian on site. We attend at key stages, answer queries, review shop drawings and inspect workmanship against the documents.',
    scope: [
      'Stage inspections and site meetings',
      'Shop drawing and sample review',
      'Response to contractor queries',
      'Snag lists and completion checks',
    ],
    deliverables: ['Site visit reports', 'Shop drawing comments', 'Snag list'],
    processRole: 'Runs through execution until handover.',
    processSteps: ['execution', 'handover'],
    relatedServices: ['turnkey-execution', 'technical-documentation', 'bespoke-joinery'],
    illustration: 'detail',
    availability: 'to-be-confirmed',
  },
]);

export function serviceBySlug(slug: string): Service | undefined {
  return services.find((service) => service.slug === slug);
}

export function servicesByDiscipline(): ReadonlyArray<{
  discipline: ServiceDiscipline;
  services: Service[];
}> {
  return SERVICE_DISCIPLINES.map((discipline) => ({
    discipline,
    services: services.filter((service) => service.discipline === discipline),
  }));
}

export const DISCIPLINE_LABELS: Record<ServiceDiscipline, { label: string; description: string }> =
  {
    design: { label: 'Design', description: 'Architecture, atmosphere and detail.' },
    planning: {
      label: 'Planning',
      description: 'Layouts, budgets and documents that hold the design together.',
    },
    visualization: { label: 'Visualization', description: 'Seeing and choosing before building.' },
    execution: { label: 'Execution', description: 'Building it exactly as designed.' },
  };
