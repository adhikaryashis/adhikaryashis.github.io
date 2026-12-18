'use client';

import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { IconButton } from '@/design-system/primitives/Button';
import styles from './project-detail.module.css';

interface GalleryLightboxProps {
  children: ReactNode;
  count: number;
  captions: string[];
}

/** Wrap index into [0, count). Exported for unit tests. */
export function wrapIndex(index: number, count: number): number {
  return ((index % count) + count) % count;
}

/**
 * Progressive enhancement for a server-rendered gallery. Opening clones the
 * already-rendered media node into a native modal <dialog> — no duplicate
 * markup in the HTML or RSC payload. Keyboard: ←/→ navigate, Esc closes
 * (native), focus returns to the trigger. Touch: horizontal swipe.
 */
export function GalleryLightbox({ children, count, captions }: GalleryLightboxProps) {
  const rootRef = useRef<HTMLDivElement>(null);
  const dialogRef = useRef<HTMLDialogElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const swipeStart = useRef<number | null>(null);
  const [index, setIndex] = useState<number | null>(null);

  const show = useCallback((next: number) => {
    const root = rootRef.current;
    const stage = stageRef.current;
    if (!root || !stage) return;
    const media = root.querySelectorAll<HTMLElement>('[data-lightbox-media]')[next];
    if (!media) return;
    const clone = media.cloneNode(true) as HTMLElement;
    // Clone ids (SVG filters) would collide — strip them from the copy.
    clone.querySelectorAll('[id]').forEach((el) => el.removeAttribute('id'));
    stage.replaceChildren(clone);
    setIndex(next);
  }, []);

  useEffect(() => {
    const root = rootRef.current;
    if (!root) return;
    const onClick = (event: MouseEvent) => {
      const trigger = (event.target as HTMLElement).closest<HTMLElement>('[data-lightbox-index]');
      if (!trigger) return;
      show(Number(trigger.dataset.lightboxIndex));
      dialogRef.current?.showModal();
    };
    root.addEventListener('click', onClick);
    return () => root.removeEventListener('click', onClick);
  }, [show]);

  const step = useCallback(
    (delta: number) => {
      if (index === null) return;
      show(wrapIndex(index + delta, count));
    },
    [count, index, show],
  );

  return (
    <div ref={rootRef}>
      {children}
      <dialog
        ref={dialogRef}
        className={styles.lightbox}
        aria-label="Image viewer"
        onClose={() => setIndex(null)}
        onKeyDown={(event) => {
          if (event.key === 'ArrowRight') step(1);
          if (event.key === 'ArrowLeft') step(-1);
        }}
        onPointerDown={(event) => {
          swipeStart.current = event.clientX;
        }}
        onPointerUp={(event) => {
          if (swipeStart.current === null) return;
          const dx = event.clientX - swipeStart.current;
          swipeStart.current = null;
          if (Math.abs(dx) > 50) step(dx < 0 ? 1 : -1);
        }}
        onClick={(event) => {
          // Click on the backdrop (the dialog element itself) closes.
          if (event.target === dialogRef.current) dialogRef.current?.close();
        }}
      >
        <div className={styles.lightboxInner}>
          <div ref={stageRef} className={styles.lightboxStage} />
          <div className={styles.lightboxBar}>
            <p className={styles.lightboxCaption} aria-live="polite">
              {index !== null ? (
                <>
                  <span
                    className={styles.figIndex}
                  >{`${String(index + 1).padStart(2, '0')} / ${String(count).padStart(2, '0')}`}</span>
                  {captions[index]}
                </>
              ) : null}
            </p>
            <div className={styles.lightboxControls}>
              {count > 1 ? (
                <>
                  <IconButton icon="arrowLeft" label="Previous image" onClick={() => step(-1)} />
                  <IconButton icon="arrowRight" label="Next image" onClick={() => step(1)} />
                </>
              ) : null}
              <IconButton
                icon="close"
                label="Close image viewer"
                onClick={() => dialogRef.current?.close()}
                autoFocus
              />
            </div>
          </div>
        </div>
      </dialog>
    </div>
  );
}
