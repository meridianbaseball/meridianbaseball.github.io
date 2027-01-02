// Core record types. Everything is stored on the device (IndexedDB) in this first slice.

export type Level = 'Freshman' | 'JV' | 'Varsity' | '';
export type Hand = 'R' | 'L' | 'S' | '';

export type TrackId = 'arm' | 'velo' | 'command' | 'arsenal';
/** His main focus, picked by a coach, and at most one second focus. The log keeps when each main focus started. */
export interface Track { main: TrackId; second: TrackId | null; log: Array<{ main: TrackId; from: string }>; start?: Start | null; /** The day a coach said he just carries on, so the app stops asking. */ okOn?: string; /** When this was last changed, on any coach's phone. The newest wins. */ at?: string }
/** Where a coach started him in the throwing program, and when. None: he is on the team schedule. */
export type StartId = 'pens' | 'catch' | 'some' | 'none';
export interface Start { level: StartId; from: string; /** Bullpens only: about how many pitches in one lately. */ pitches?: number }

/** The one thing he is working on, the cue any coach can give him, and one drill in his day. Set by a coach; the newest change wins. */
export interface Working {
  what: string; // '' when nothing is set
  cue: string;
  drill: DayDrill | null;
  /** The day this one started. */
  from: string;
  at: string;
  /** What he worked on before, newest first. */
  log: Array<{ what: string; from: string; to: string }>;
}
/** throws: every rep is a throw, so it comes out of that day's throws and is left off days he doesn't throw. */
export interface DayDrill { id: string; name: string; how: string; dose: string; throws: boolean }

/** The parts of his card besides pitching. */
export type PartId = 'hit' | 'field' | 'mind';
export type Parts = Partial<Record<PartId, Working>>;

/** Pitch library ids he throws, the one he wants to learn, and what his pitches do as he or a coach sees it. The newest change wins. */
export interface Arsenal {
  throws: string[]; learn: string; /** A coach said he can start on it. */ learnOk: boolean; hand: Hand;
  slot: '' | 'high' | 'mid' | 'low'; fb: '' | 'ride' | 'run' | 'sink' | 'cut' | 'straight'; bb: '' | 'down' | 'both' | 'side' | 'tight' | 'none'; ch: '' | 'drop' | 'fade' | 'slow' | 'none';
  at: string;
}

export interface Athlete {
  id: string;
  firstName: string;
  lastName: string;
  preferredName: string;
  pronunciation: string;
  birthDate: string; // YYYY-MM-DD or ''
  gradYear: number | null;
  level: Level;
  jersey: string;
  throws: Hand;
  bats?: Hand;
  positions: string[];
  photo: Blob | null;
  pitches?: string[]; // pitches he throws, picked on his player page
  pronunciationAudio: Blob | null;
  // Private memory aids. Never shown to athletes.
  faceCue: string;
  mnemonic: string;
  /** The coach's one or two current priorities for him, used in his messages. */
  focus?: string[];
  /** His main development focus. Unset until a coach picks it. */
  track?: Track | null;
  working?: Working | null;
  /** What he throws from the pitch library. When set, `pitches` (his chart buttons) follows it. */
  arsenal?: Arsenal | null;
  /** Hitting, fielding and mental: one thing and a cue each. */
  parts?: Parts;
  fictional: boolean;
  /** A coach's own pitcher profile: for testing the player app and his own throwing. Kept out of the roster, rankings, depth chart and name trainer. */
  /** His parent's OK is on file (given in the player app or recorded by the coach). Until then his photo stays off the server. */
  parentOk?: boolean;
  staff?: boolean;
  archived: boolean;
  createdAt: string;
  updatedAt: string;
}

export type Direction = 'f2n' | 'n2f';

export interface StoredFsrs {
  due: string;
  stability: number;
  difficulty: number;
  elapsed_days: number;
  scheduled_days: number;
  learning_steps: number;
  reps: number;
  lapses: number;
  state: number;
  last_review: string | null;
}

export interface MemoryCard {
  id: string; // `${athleteId}:${direction}`
  athleteId: string;
  direction: Direction;
  due: number; // epoch ms, indexed
  fsrs: StoredFsrs;
  learnedAt: string;
}

export interface ReviewLog {
  id?: number;
  cardId: string;
  athleteId: string;
  direction: Direction;
  at: string;
  correct: boolean;
  responseMs: number;
  rating: number;
  answeredAthleteId: string | null;
  mode: 'daily' | 'learn' | 'quick' | 'test';
}

export interface Confusion {
  id?: number;
  a: string; // the athlete shown
  b: string; // the athlete named or picked instead
  at: string;
}

export interface RetentionTest {
  id?: number;
  at: string;
  total: number;
  correct: number;
  avgMs: number;
}

export interface StageProposal {
  stage: number | null; // 1 to 8, null when on hold or not enough information
  hold: boolean;
  reasons: string[];
  flags: string[];
}

export interface IntakeRecord {
  id?: number;
  athleteId: string | null;
  matchName: string;
  importedAt: string;
  submittedAt: string;
  fields: Record<string, string>; // non-health answers keyed by field id
  proposal: StageProposal;
  status: 'proposed' | 'approved';
  approvedStage: number | null;
  approvedHold: boolean;
  approvedAt: string | null;
  fingerprint: string; // prevents importing the same response twice
}

// Health answers are kept in their own table so they can be restricted later.
export interface HealthRecord {
  id?: number;
  intakeId: number;
  athleteId: string | null;
  answers: Record<string, string>;
}

// ---------------------------------------------------------------------------
// Practice: bullpen tracking (added in database version 2, keyed to existing athlete ids).

export type Call = 'T' | 'Z' | 'O' | '?';

export interface SessionSetup {
  rubber: string; // where on the rubber the pitcher usually stands
  start: string; // stretch or windup
  surface: string; // mound or flat ground
  distance: string; // feet, as text so a blank stays blank
  effort: string;
}

/** The coach-approved individual plan. A blank ceiling means no live throwing. */
export interface PitchPlan {
  athleteId: string;
  ceiling: number | null; // approved upper limit of bullpen pitches for a day
  pitches: string[]; // pitches the athlete already throws
  setup: SessionSetup; // usual setup, pre-fills each card
  note: string;
  approvedAt: string | null;
  updatedAt: string;
}

export type ArmFeel = 'good' | 'tired' | 'sore' | 'pain' | '';
export type LastResponse = 'normal' | 'sore' | 'pain' | 'none' | '';
export type RecentWork = 'none' | 'light' | 'hard' | '';
export type RestAnswer = 'enough' | 'short' | '';
export type Restriction = 'none' | 'yes' | '';

/** A private arrival check-in. Kept apart from anything used to rank players. */
export interface CheckIn {
  id?: number;
  athleteId: string;
  date: string; // Boise calendar date, YYYY-MM-DD
  at: string;
  armScale?: number | null; // saved as 0 (none) to 10 (worst); he taps 1 to 5, see lib/armScale.ts. Tracked over time, never a clearance.
  areas?: string[]; // where he feels it, only when the number is above 0
  flag?: '' | 'pain' | 'restriction'; // pain or a restriction: no throwing, hold, athletic trainer
  timing?: 'before' | 'after'; // before throwing, or right after a bullpen (required to end it). Missing on older records = before.
  sessionId?: string; // the bullpen card an after-throwing check-in belongs to
  note: string;
  /** Set when the player checked in on his own phone. */
  remoteId?: string;
  // Fields from the first version of the check-in, kept so older records still read correctly.
  armFeel?: ArmFeel;
  restriction?: Restriction;
  lastResponse?: LastResponse;
  recentWork?: RecentWork;
  pitchesElsewhereToday?: number | null;
  rest?: RestAnswer;
  planReviewed?: boolean;
  coachReviewed?: boolean;
}

export type ConcernKind = 'pain' | 'restriction' | 'stop' | 'sore' | 'tired' | 'other';

/** A reported concern. Blocking concerns stop all live throwing until the school's return process is recorded. */
export interface Concern {
  id?: number;
  athleteId: string;
  date: string;
  at: string;
  kind: ConcernKind;
  blocking: boolean;
  note: string;
  sessionId: string | null;
  followUpDate: string; // next Boise day
  followUpDoneAt: string | null;
  followUpNote: string;
  resolvedAt: string | null;
  resolvedNote: string; // who cleared the athlete and through what process
}

export interface PitchSession {
  id: string;
  athleteId: string;
  date: string; // Boise calendar date
  groupId: string | null;
  lane: number; // 1 to 3, 0 for a paper-only record
  radar: boolean;
  ceiling?: number | null; // pitches allowed for this practice, set for everyone when the card starts
  setup: SessionSetup;
  planned: string[]; // 20 slots, '' when nothing is planned
  status: 'open' | 'finished';
  stopped: boolean; // ended through Stop and report
  source: 'live' | 'paper' | 'mixed' | 'helper';
  note: string;
  startedAt: string;
  finishedAt: string | null;
}

export interface PitchRecord {
  id: string; // `${sessionId}:${seq}` so a pitch number can exist once per card
  sessionId: string;
  athleteId: string;
  date: string;
  seq: number; // 1 to 20
  pitchType: string; // '' means unknown
  call: Call;
  mph: number | null; // measured by radar, or null
  start?: string; // 'Windup' or 'Stretch' for this pitch; missing on older cards
  source: 'live' | 'paper';
  at: string;
}

/** 'outing' is a whole outing entered by hand (live hitters, a simulated game, a game): that day counts as a bullpen on his road. */
export type OtherKind = 'catch' | 'warmup' | 'other' | 'outing';

/** Catch play, warm-up and other throws, recorded once, separate from bullpen pitches. */
export interface OtherThrows {
  id?: number;
  athleteId: string;
  date: string;
  kind: OtherKind;
  count: number;
  note: string;
  at: string;
  /** From a player's own throwing log on his phone: the server row it came from. */
  remoteId?: string;
}

// ---------------------------------------------------------------------------
// Test day (database version 4): a short battery every 6 to 8 weeks. Physical records:
// coaches and that player only, never in rankings, Stats, Depth or role decisions.

/** One pitcher's results on one test day. Each attempt is kept; the best one counts. Blank attempts are null. */
export interface TestDay {
  id: string; // `${athleteId}:${date}`
  athleteId: string;
  date: string; // Boise calendar date
  heightIn: number | null; // measured, shoes off. Coach-only.
  weightLb: number | null; // measured, same scale, morning. Never shown to players as a number; his app uses it for lift goals.
  jumpIn: Array<number | null>; // broad jump, inches to the back heel, up to 3
  ballLb: number | null; // med ball weight used for every throw below
  mbThrowSide: Array<number | null>; // rotational throw, throwing-arm side, mph, up to 3
  mbGloveSide: Array<number | null>; // rotational throw, glove side, mph, up to 3
  strideMph: Array<number | null>; // optional stride-and-push throw, flat ground, mph, up to 3
  // Added Jan 2027 for the level comparison; missing on older records.
  pushFt?: Array<number | null>; // push pass for distance, always the 6 lb ball, feet, up to 3
  sideIn?: Array<number | null>; // side-to-side jump, inches, up to 3
  chinUps?: Array<number | null>; // clean chin-ups, one set
  note: string;
  updatedAt: string;
}

/** One arm strength test: pounds on a hanging scale (rotating back and forward) and a grip gauge. A health record: coach only,
 * never on a player's phone, in rankings or on the depth chart. Body weight comes from Test day, so it is entered once. */
export interface ArmTest {
  id: string; // `${athleteId}:${date}`
  athleteId: string;
  date: string; // Boise calendar date
  back: Array<number | null>; // throwing arm, up to 3 pulls each, pounds, measured
  forward: Array<number | null>;
  raise?: Array<number | null>; // no longer tested (RJ, Dec 31 2026); kept so results already saved stay readable
  grip: Array<number | null>;
  twoFinger?: Array<number | null>; // index and middle finger on the grip gauge; missing on tests saved before it was added
  otherBack: Array<number | null>; // other arm
  otherForward: Array<number | null>;
  otherRaise?: Array<number | null>;
  otherGrip: Array<number | null>;
  otherTwoFinger?: Array<number | null>;
  note: string;
  updatedAt: string;
}
