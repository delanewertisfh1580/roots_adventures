export type Locale = string;
export type LocalizedText = string | Record<Locale, string>;
export type ChoiceDirection = 'left' | 'right';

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
  text: LocalizedText;
  to: string;
  when?: ChoiceCondition[];
  effects?: StateEffect[];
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
  next?: string;
  endingKind?: 'open' | 'alternative' | 'main' | string;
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
  choiceId: ChoiceDirection;
}
