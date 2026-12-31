import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { clipInfo, verdict } from '../src/lib/clipInfo';

const clip = (n: string) => {
  const b = readFileSync(`tests/clips/${n}`);
  // jsdom's Blob has no arrayBuffer(); this is the part of a File the reader uses.
  const blob = (x: Uint8Array): Blob => ({ size: x.length, slice: (a: number, z: number) => blob(x.slice(a, z)), arrayBuffer: async () => x.slice().buffer }) as unknown as Blob;
  return blob(new Uint8Array(b));
};

describe('slow-mo check', () => {
  it('counts the real frame rate from the file, with the frame table at the end or the front', async () => {
    expect(await clipInfo(clip('slow240.mov'))).toMatchObject({ fps: 240, frames: 240, seconds: 1, width: 64, height: 48, codec: 'avc1' });
    expect(await clipInfo(clip('slow30.mp4'))).toMatchObject({ fps: 30, frames: 30, seconds: 1 });
  });
  it('says plainly when slow-mo was lost, and when a file is not a video', async () => {
    expect([240, 238, 120, 60, 30].map(verdict)).toEqual(['full', 'full', 'half', 'lost', 'lost']);
    const text = new TextEncoder().encode('this is not a video at all');
    expect(await clipInfo({ size: text.length, slice: (a: number, z: number) => ({ arrayBuffer: async () => text.slice(a, z).buffer }) } as unknown as Blob)).toBeNull();
  });
});
