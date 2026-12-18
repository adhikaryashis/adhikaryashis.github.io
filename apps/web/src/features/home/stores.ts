import { createProgressStore } from '@/motion/progress-store';

/** Hero scroll progress: 0 at the top of the page, 1 once the hero has scrolled away. */
export const heroProgress = createProgressStore();

/** Blueprint volume: wall extrusion 0 (plan) → 1 (full height). */
export const blueprintRise = createProgressStore();
