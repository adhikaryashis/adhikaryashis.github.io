import type { EnvironmentDefinition } from '@studio/asset-schema';
import { environmentPalette, environmentStatus, flythroughSources } from '@/content/environments';
import { IntentLink } from '@/design-system/components/IntentLink';
import { SampleBadge } from '@/design-system/components/PageParts';
import { Visual } from '@/design-system/components/Visual';
import { FlythroughVideo } from './FlythroughVideo';
import styles from './gallery.module.css';
import { environmentHref } from '@/lib/routes';

export function EnvironmentCard({
  environment,
  index,
}: {
  environment: EnvironmentDefinition;
  index: number;
}) {
  const status = environmentStatus(environment.id);
  return (
    <article className={styles.card}>
      <div className={styles.cardMedia}>
        <Visual
          imageKey={`environments/${environment.id}/poster`}
          alt={`Generated study of the ${environment.title}.`}
          palette={environmentPalette(environment)}
          ratio="3/2"
          sizes="(min-width: 64rem) 50vw, 100vw"
          // The first poster is the page's largest paint: loading it eagerly also holds the
          // load event, so the fly-through can't paint first and become the LCP element.
          priority={index === 0}
        />
        <FlythroughVideo
          sources={flythroughSources(environment.id)}
          label={`Fly-through of the ${environment.title}`}
        />
        <SampleBadge tone="overlay" className={styles.cardBadge} />
      </div>
      <div className={styles.cardBody}>
        <p className={styles.cardMeta}>
          <span>{`Environment ${String(index + 1).padStart(2, '0')}`}</span>
          <span aria-hidden="true">·</span>
          <span>{status === 'published' ? 'Walk-through 3D' : '3D preview'}</span>
        </p>
        <h2 className={styles.cardTitle}>
          <IntentLink href={environmentHref(environment.id)} className={styles.cardLink}>
            {environment.title}
          </IntentLink>
        </h2>
        <p className={styles.cardSummary}>{environment.summary}</p>
        <ul className={styles.cardFeatures} aria-label="Features">
          <li>{`${environment.materialSlots.length} material choices`}</li>
          <li>{`${environment.lighting.presets.length} lighting moods`}</li>
          <li>{`${environment.hotspots.length} design notes`}</li>
          {environment.connections.length ? <li>Connected rooms</li> : null}
        </ul>
      </div>
    </article>
  );
}
