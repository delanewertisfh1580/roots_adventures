export type Locale = string;
export type LocalizedText = string | Record<Locale, string>;
export type ChoiceDirection = 'left' | 'right';
/** Stable identifier of one option inside a scene: `left`/`right` for legacy scenes, arbitrary slug for `choices`. */
export type ChoiceId = string;

export type StateValue = string | number | boolean;
export type ChoiceCondition =
  | { flag: { id: string; equals: StateValue } }
  | { hasItem: string }
  | { stat: { id: string; op: 'eq' | 'gte' | 'lte'; value: number } }
  | { visited: string };
export type StateEffect =
  | { setFlag: { id: string; value: StateValue } }
  | { adjustStat: { id: string; by: number } }
  | { addItem: string }
  | { removeItem: string };
export interface SceneChoice {
  /** Required for scenes that use `choices`; legacy `left`/`right` derive it from the direction. */
  id?: ChoiceId;
  text: LocalizedText;
  to: string;
  when?: ChoiceCondition[];
  effects?: StateEffect[];
  /** Short player-facing explanation of what this option does or risks. */
  hint?: LocalizedText;
}

/** Overrides the base scene text/art when every condition holds. First matching variant wins. */
export interface SceneVariant {
  when: ChoiceCondition[];
  title?: LocalizedText;
  text?: LocalizedText;
  place?: LocalizedText;
  imageAsset?: string;
  musicTheme?: string;
}

export interface InitialState {
  flags?: Record<string, StateValue>;
  stats?: Record<string, number>;
  items?: string[];
  inventory?: string[];
}
export interface SessionState {
  flags: Record<string, StateValue>;
  stats: Record<string, number>;
  inventory: string[];
  visited: string[];
}
export interface GameSession {
  sessionId: string;
  gameId: string;
  specVersion: number;
  contentVersion: number;
  sceneId: string;
  checkpoint: string;
  state: SessionState;
  history: KeyChoice[];
  status: 'active' | 'completed';
}

export interface StoryScene {
  title: LocalizedText;
  text: LocalizedText;
  place?: LocalizedText;
  imageAsset?: string;
  chapter?: LocalizedText;
  checkpoint?: boolean;
  keyChoice?: boolean;
  left?: SceneChoice;
  right?: SceneChoice;
  /** Two to four options; mutually exclusive with `left`/`right`. */
  choices?: SceneChoice[];
  /** State-dependent overrides for the same card. */
  variants?: SceneVariant[];
  musicTheme?: string;
  next?: string;
  endingKind?: 'open' | 'alternative' | 'main' | string;
  /** Localized kicker for the ending screen; defaults to the shell copy. */
  endingLabel?: LocalizedText;
  /** What she is trying to do right now; the player keeps the last value until it changes. */
  objective?: LocalizedText;
}

export interface GameManifest {
  id: string;
  specVersion: number;
  contentVersion: number;
  title: Record<Locale, string>;
  summary: Record<Locale, string>;
  subtitle: Record<Locale, string>;
  cover: string;
  musicTheme?: string;
  ageRating: string;
  /** Presentation skin id: `book` (default, Roots) or `archive` (Echo Requiem). */
  skin?: string;
  /** Draft packages stay buildable but never appear in the public catalog. */
  draft?: boolean;
  /** Enables the in-game glitch toggle when true. */
  glitch?: boolean;
  /** Localized title of the consequences screen; defaults to the shell copy. */
  ledgerLabel?: LocalizedText;
  genre?: LocalizedText;
  locales: Locale[];
  fallbackLocale: Locale;
  entryPoint: string;
  checkpoints: string[];
  capabilities: string[];
  initialState?: InitialState;
  content: string[];
  assets: Array<{ id: string; path: string; mediaType: string }>;
}

export interface GameDefinition {
  manifest: GameManifest;
  scenes: Record<string, StoryScene>;
}

export interface Progress {
  gameId: string;
  saveVersion: number;
  runtimeVersion: number;
  specVersion: number;
  contentVersion: number;
  checkpoint: string;
  lastScene: string;
  state: SessionState;
  history: KeyChoice[];
}

export interface KeyChoice {
  sceneId: string;
  choiceId: ChoiceId;
}
