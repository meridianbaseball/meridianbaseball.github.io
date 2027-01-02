export type GripState = Partial<Record<'f' | 'i' | 't' | 'r' | 'ball' | 'gap' | 'spin' | 'up' | 'pan' | 'ay' | 'see' | 'az' | 'tilt' | 'yaw' | 'half' | 'spot' | 'arrow' | 'tag' | 'dist' | 'out' | 'y' | 'z', number>>;
export interface GripApi {
  pitch(key: string): void;
  go(state: GripState, snap?: boolean): void;
  left(on: boolean): void;
  gapLabel(text: string): void;
  spin(clock: number, side: number, speed: number): void;
  label(text: string): void;
  destroy(): void;
}
export function gripView(el: HTMLElement, o: { pitch: string; onDrag?: () => void }): GripApi;
