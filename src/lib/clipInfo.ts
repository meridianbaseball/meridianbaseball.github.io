// Reads a video file's own frame table (the "moov" box of an MP4 or MOV), so the frame rate is counted from the file, not guessed
// from playback. Reads only the few kilobytes it needs, on this phone. Nothing is uploaded.

export interface ClipInfo {
  /** Frames a second for most of the clip. */
  fps: number;
  frames: number;
  seconds: number;
  width: number;
  height: number;
  codec: string; // 'hvc1', 'avc1'
  bytes: number;
  /** When it was filmed, in milliseconds, from the file itself. 0 when the file doesn't say. */
  filmedAt: number;
}

interface Box { type: string; start: number; end: number }
const CONTAINERS = new Set(['moov', 'trak', 'mdia', 'minf', 'stbl']);

function boxesIn(v: DataView, from: number, to: number): Box[] {
  const out: Box[] = [];
  for (let p = from; p + 8 <= to;) {
    let size = v.getUint32(p);
    const type = String.fromCharCode(v.getUint8(p + 4), v.getUint8(p + 5), v.getUint8(p + 6), v.getUint8(p + 7));
    let head = 8;
    if (size === 1 && p + 16 <= to) { size = Number(v.getBigUint64(p + 8)); head = 16; }
    if (size === 0) size = to - p;
    if (size < head || p + size > to) break;
    out.push({ type, start: p + head, end: p + size });
    p += size;
  }
  return out;
}

function find(v: DataView, from: number, to: number, type: string): Box | null {
  for (const b of boxesIn(v, from, to)) {
    if (b.type === type) return b;
    if (CONTAINERS.has(b.type)) { const hit = find(v, b.start, b.end, type); if (hit) return hit; }
  }
  return null;
}

async function moovOf(file: Blob): Promise<DataView | null> {
  for (let p = 0; p + 8 <= file.size;) {
    const h = new DataView(await file.slice(p, p + 16).arrayBuffer());
    let size = h.getUint32(0);
    const type = String.fromCharCode(h.getUint8(4), h.getUint8(5), h.getUint8(6), h.getUint8(7));
    if (size === 1 && h.byteLength === 16) size = Number(h.getBigUint64(8));
    if (size === 0) size = file.size - p;
    if (size < 8) return null;
    if (type === 'moov') return new DataView(await file.slice(p, p + size).arrayBuffer());
    p += size;
  }
  return null;
}

/** Null when the file is not an MP4 or MOV with a normal frame table. */
export async function clipInfo(file: Blob): Promise<ClipInfo | null> {
  const v = await moovOf(file);
  if (!v) return null;
  const moov = boxesIn(v, 0, v.byteLength)[0];
  if (!moov) return null;
  const mvhd = boxesIn(v, moov.start, moov.end).find((b) => b.type === 'mvhd');
  // Seconds since 1904.
  const made = !mvhd ? 0 : v.getUint8(mvhd.start) === 1 ? Number(v.getBigUint64(mvhd.start + 4)) : v.getUint32(mvhd.start + 4);
  const filmedAt = made > 2082844800 ? (made - 2082844800) * 1000 : 0;
  for (const trak of boxesIn(v, moov.start, moov.end).filter((b) => b.type === 'trak')) {
    const stsd = find(v, trak.start, trak.end, 'stsd');
    const mdhd = find(v, trak.start, trak.end, 'mdhd');
    const stts = find(v, trak.start, trak.end, 'stts');
    const hdlr = boxesIn(v, trak.start, trak.end).filter((b) => b.type === 'mdia').flatMap((m) => boxesIn(v, m.start, m.end)).find((b) => b.type === 'hdlr');
    if (!stsd || !mdhd || !stts || !hdlr || v.getUint32(hdlr.start + 8) !== 0x76696465 /* 'vide' */) continue;
    const scale = v.getUint32(mdhd.start + (v.getUint8(mdhd.start) === 1 ? 20 : 12));
    let frames = 0;
    let ticks = 0;
    // The time between frames that covers the most frames: a slowed-down copy can mix rates.
    const by = new Map<number, number>();
    const n = v.getUint32(stts.start + 4);
    for (let i = 0; i < n && stts.start + 16 + i * 8 <= stts.end; i++) {
      const count = v.getUint32(stts.start + 8 + i * 8);
      const delta = v.getUint32(stts.start + 12 + i * 8);
      frames += count;
      ticks += count * delta;
      // iPhones wobble by a tick or two, so rates are grouped to the nearest 5 frames a second.
      if (delta) { const rate = Math.round(scale / delta / 5) * 5; by.set(rate, (by.get(rate) ?? 0) + count); }
    }
    if (!frames || !ticks || !scale) return null;
    const most = [...by].sort((a, b) => b[1] - a[1])[0][0];
    const average = frames / (ticks / scale);
    const entry = stsd.start + 8;
    return {
      fps: Math.round(Math.abs(average - most) < 10 ? average : most), frames, seconds: Math.round((ticks / scale) * 10) / 10,
      width: v.getUint16(entry + 32), height: v.getUint16(entry + 34),
      codec: String.fromCharCode(v.getUint8(entry + 4), v.getUint8(entry + 5), v.getUint8(entry + 6), v.getUint8(entry + 7)), bytes: file.size, filmedAt,
    };
  }
  return null;
}

export type Verdict = 'full' | 'half' | 'lost';
/** 240 is what we want for ball release, 120 still works for everything slower than the arm. */
export const verdict = (fps: number): Verdict => (fps >= 200 ? 'full' : fps >= 100 ? 'half' : 'lost');
