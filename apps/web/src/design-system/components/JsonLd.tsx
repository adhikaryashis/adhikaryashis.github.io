import { serializeJsonLd } from '@/lib/structured-data';

/** Inline structured data. A data block, never executed — CSP does not apply to it. */
export function JsonLd({ data }: { data: Record<string, unknown> }) {
  return (
    <script
      type="application/ld+json"
      dangerouslySetInnerHTML={{ __html: serializeJsonLd(data) }}
    />
  );
}
