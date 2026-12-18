import { blueprintPlan, buildBlueprintRoom } from './logic/blueprint';
import styles from './home.module.css';

/**
 * Floor plan of the blueprint room as server-rendered SVG — fully drawn with
 * no JavaScript; `BlueprintStage` draws it in on scroll. Every path has
 * `pathLength=1` so the draw-in needs no length measurement.
 */
export function BlueprintPlan() {
  const plan = blueprintPlan(buildBlueprintRoom());
  return (
    <svg
      className={styles.plan}
      viewBox={plan.viewBox}
      role="img"
      aria-label="Floor plan of a living room: a door with its swing, two windows, a sofa, a low table, an armchair, a console and a dining table."
      focusable="false"
    >
      {plan.paths.map((path, i) => (
        <path
          key={i}
          d={path.d}
          className={styles[`plan${path.weight[0]?.toUpperCase()}${path.weight.slice(1)}`]}
          pathLength={1}
          data-plan-path=""
        />
      ))}
      <text
        x={plan.dimension.x}
        y={plan.dimension.y}
        className={styles.planLabel}
        data-plan-label=""
        textAnchor="middle"
      >
        {plan.dimension.text}
      </text>
    </svg>
  );
}
