import type { Metadata } from 'next';
import Link from 'next/link';
import { primaryNavigation } from '@/content/navigation';
import { LinkButton } from '@/design-system/primitives/Button';
import { Container } from '@/design-system/primitives/Layout';
import { Accent, Eyebrow, Heading, Lead } from '@/design-system/primitives/Typography';
import { Drawing } from '@/design-system/visuals/Drawing';
import styles from '@/features/legal/not-found.module.css';

export const metadata: Metadata = {
  title: 'Page not found',
  robots: { index: false },
};

export default function NotFound() {
  return (
    <section className={styles.page} aria-labelledby="not-found-title">
      <Container className={styles.layout}>
        <div className={styles.text}>
          <Eyebrow index="404">Not found</Eyebrow>
          <Heading level={1} size="display" id="not-found-title">
            This room <Accent>isn&rsquo;t</Accent> on the plan.
          </Heading>
          <Lead>
            The page may have moved, or the link may be incomplete. These routes lead somewhere:
          </Lead>
          <ul className={styles.links}>
            {primaryNavigation.map((item) => (
              <li key={item.href}>
                <Link href={item.href}>
                  <span className={styles.index}>{item.index}</span>
                  {item.label}
                </Link>
              </li>
            ))}
          </ul>
          <div>
            <LinkButton href="/">Back to the home page</LinkButton>
          </div>
        </div>
        <div className={styles.drawing}>
          <Drawing motif="plan" seed="not-found" />
        </div>
      </Container>
    </section>
  );
}
