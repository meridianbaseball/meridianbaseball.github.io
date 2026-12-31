// Idaho high school pitch count rules. The one copy: the Pitch limits page, the schedule rules and Game readiness read it.
// Source: "2027 IHSAA Pitch Count Rules", read Dec 31, 2026. The state posts a new sheet each year; check it then.

export const RULES_URL = 'https://idhsaa.org/asset/BASEBALL/pitch%20count%20rules%2027.pdf';

export type GameTeam = 'Varsity' | 'Sub-varsity';
/** early = first 30 days of the season, February 26 to April 1. late = April 2 to May 22. */
export type Period = 'early' | 'late';

export interface RestBand { from: number; to: number; days: number }

/** Full calendar days of rest after a day's pitches, biggest band first. The top of the first band is the daily limit. */
export const REST: Record<Period, Record<GameTeam, RestBand[]>> = {
  early: {
    Varsity: [{ from: 71, to: 88, days: 3 }, { from: 50, to: 70, days: 2 }, { from: 29, to: 49, days: 1 }, { from: 1, to: 28, days: 0 }],
    'Sub-varsity': [{ from: 50, to: 70, days: 3 }, { from: 29, to: 49, days: 2 }, { from: 1, to: 28, days: 0 }],
  },
  late: {
    Varsity: [{ from: 86, to: 110, days: 3 }, { from: 61, to: 85, days: 2 }, { from: 36, to: 60, days: 1 }, { from: 1, to: 35, days: 0 }],
    'Sub-varsity': [{ from: 61, to: 85, days: 3 }, { from: 36, to: 60, days: 2 }, { from: 26, to: 35, days: 1 }, { from: 1, to: 25, days: 0 }],
  },
};

/** Most pitches over two days in a row. Reaching it means two days of rest. */
export const TWO_DAY: Record<GameTeam, number> = { Varsity: 100, 'Sub-varsity': 60 };

export const PERIOD_LABEL: Record<Period, string> = { early: 'Feb 26 to Apr 1', late: 'Apr 2 to May 22' };
export const TEAM_LABEL: Record<GameTeam, string> = { Varsity: 'Varsity', 'Sub-varsity': 'JV and freshman' };

/** Which chart a date (YYYY-MM-DD) uses. Before the season it is the early one, which comes first and is the safer one. */
export function periodOn(date: string): Period {
  const md = date.slice(5);
  return md <= '04-01' || md >= '12-01' ? 'early' : 'late';
}

export function dayLimit(team: GameTeam, period: Period): number {
  return REST[period][team][0].to;
}
