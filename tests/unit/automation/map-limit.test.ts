import { describe, expect, it } from 'vitest';
import { linearToSrgb8, mapLimit } from '../../../automation/src/optimize/optimize.ts';

describe('mapLimit', () => {
  it('visits every item once with its index and never exceeds the limit', async () => {
    let active = 0;
    let peak = 0;
    const seen: string[] = [];
    await mapLimit(['a', 'b', 'c', 'd', 'e'], 2, async (item, index) => {
      active++;
      peak = Math.max(peak, active);
      await new Promise((resolve) => setTimeout(resolve, 5));
      seen.push(`${item}${index}`);
      active--;
    });
    expect(seen.sort()).toEqual(['a0', 'b1', 'c2', 'd3', 'e4']);
    expect(peak).toBe(2);
  });

  it('resolves immediately for an empty list', async () => {
    await expect(mapLimit([], 3, async () => {})).resolves.toBeUndefined();
  });

  it('rejects when a task fails', async () => {
    await expect(
      mapLimit([1, 2], 2, async (n) => {
        if (n === 2) throw new Error('boom');
      }),
    ).rejects.toThrow('boom');
  });
});

describe('linearToSrgb8', () => {
  const encode = (values: number[]) => {
    const buf = Buffer.alloc(values.length * 2);
    values.forEach((v, i) => buf.writeUInt16LE(v, i * 2));
    return [...linearToSrgb8(buf)];
  };

  it('maps black, white and mid-grey through the sRGB curve', () => {
    expect(encode([0, 65535, Math.round(0.21586 * 65535)])).toEqual([0, 255, 128]);
  });

  it('keeps dark interiors distinct (1/30 of full scale is not crushed)', () => {
    const dark = encode([Math.round(65535 / 30), Math.round(65535 / 60)]);
    expect(dark[0]).toBeGreaterThan(45);
    expect(dark[1]).toBeGreaterThan(30);
  });
});
