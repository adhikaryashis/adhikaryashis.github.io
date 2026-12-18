import { Visual } from '@/design-system/components/Visual';
import type { PlateVariant } from '@/design-system/visuals/plate';
import { GalleryLightbox } from './GalleryLightbox';
import styles from './project-detail.module.css';

interface GalleryItem {
  image: string;
  caption: string;
  alt: string;
  variant?: PlateVariant;
}

/** Server-rendered gallery; the lightbox island enhances it when JS is available. */
export function ProjectGallery({
  items,
  palette,
}: {
  items: GalleryItem[];
  palette: readonly string[];
}) {
  return (
    <GalleryLightbox count={items.length} captions={items.map((item) => item.caption)}>
      <ul className={styles.gallery}>
        {items.map((item, i) => (
          <li key={item.image} className={i === 0 ? styles.galleryWide : undefined}>
            <figure className={styles.figure}>
              <button
                type="button"
                className={styles.figureButton}
                data-lightbox-index={i}
                aria-label={`View larger: ${item.caption}`}
              >
                <span data-lightbox-media="" className={styles.figureMedia}>
                  <Visual
                    imageKey={item.image}
                    alt={item.alt}
                    palette={palette}
                    ratio={i === 0 ? '16/10' : '4/5'}
                    variant={item.variant}
                    sizes={
                      i === 0 ? '(min-width: 64rem) 66vw, 100vw' : '(min-width: 64rem) 33vw, 100vw'
                    }
                  />
                </span>
              </button>
              <figcaption className={styles.figcaption}>
                <span className={styles.figIndex}>{`Fig. ${String(i + 1).padStart(2, '0')}`}</span>
                {item.caption}
              </figcaption>
            </figure>
          </li>
        ))}
      </ul>
    </GalleryLightbox>
  );
}
