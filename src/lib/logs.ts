// Players' own logs and drills on the server: throwing, arm care done and lifts.
// The same calls serve the player's phone (his own rows) and the coach view (the team's rows); row-level security decides.
import type { SupabaseClient } from '@supabase/supabase-js';
import type { LiftId, LiftLog } from './lifts';
import { must } from './playerApp';

export type ThrowKind = 'catch' | 'long_toss' | 'flat' | 'bullpen' | 'game' | 'other';
export const THROW_KINDS: Array<{ id: ThrowKind; label: string }> = [
  { id: 'catch', label: 'Catch play' },
  { id: 'long_toss', label: 'Long toss' },
  { id: 'flat', label: 'Flat ground' },
  { id: 'bullpen', label: 'Bullpen' },
  { id: 'game', label: 'Game' },
  { id: 'other', label: 'Other' },
];
export const throwLabel = (k: string) => THROW_KINDS.find((x) => x.id === k)?.label ?? k;

export interface ThrowLog { id: string; player_id: string; day: string; kind: ThrowKind; throws: number | null; minutes: number | null; effort: number | null; note: string; created_at: string }
export type ArmCareDone = 'all' | 'some' | 'none';
export interface ArmCareLog { player_id: string; day: string; role: string; done: ArmCareDone; updated_at: string; /** Which parts of the day's plan he ticked off, and how many there were. */ parts?: string[]; total?: number | null; /** Single moves he checked, and every move that was on his list, as 'step title|exercise id'. */ moves?: string[]; listed?: string[] }

export function logs(sb: SupabaseClient) {
  return {
    async throws(playerIds: string[], since: string): Promise<ThrowLog[]> {
      if (!playerIds.length) return [];
      return must(await sb.from('player_throws').select('*').in('player_id', playerIds).gte('day', since).order('day', { ascending: false })) as ThrowLog[];
    },
    async addThrow(t: { player_id: string; day: string; kind: ThrowKind; throws: number | null; minutes: number | null; effort: number | null; note: string }): Promise<void> {
      must(await sb.from('player_throws').insert(t));
    },
    async removeThrow(id: string): Promise<void> {
      must(await sb.from('player_throws').delete().eq('id', id));
    },
    async armCare(playerIds: string[], since: string): Promise<ArmCareLog[]> {
      if (!playerIds.length) return [];
      return must(await sb.from('player_armcare').select('*').in('player_id', playerIds).gte('day', since).order('day', { ascending: false })) as ArmCareLog[];
    },
    async setArmCare(a: { player_id: string; day: string; role: string; done: ArmCareDone; parts?: string[]; total?: number | null; moves?: string[]; listed?: string[] }): Promise<void> {
      must(await sb.from('player_armcare').upsert({ ...a, updated_at: new Date().toISOString() }));
    },
    async lifts(playerIds: string[]): Promise<LiftLog[]> {
      if (!playerIds.length) return [];
      return must(await sb.from('player_lifts').select('*').in('player_id', playerIds).order('day')) as LiftLog[];
    },
    async addLift(l: { player_id: string; day: string; lift: LiftId; weight_lb: number; reps: number }): Promise<void> {
      must(await sb.from('player_lifts').insert(l));
    },
    async removeLift(id: string): Promise<void> {
      must(await sb.from('player_lifts').delete().eq('id', id));
    },
  };
}

/** Days in the last `days` (today included) with at least one throwing log. */
export function throwingDays(t: ThrowLog[], today: string, days = 7): number {
  const from = shift(today, -(days - 1));
  return new Set(t.filter((x) => x.day >= from && x.day <= today).map((x) => x.day)).size;
}
export function shift(d: string, n: number): string {
  const x = new Date(`${d}T12:00:00Z`);
  x.setUTCDate(x.getUTCDate() + n);
  return x.toISOString().slice(0, 10);
}
