import type { ChoiceId, GameDefinition, GameSession, KeyChoice, LocalizedText, Progress } from '@roots/contracts';
import { appendKeyChoice, buildSceneView, chooseNextScene, continueScene as continueDomain, createProgress, createSession, selectChoice as selectDomain } from '@roots/runtime-domain';

export interface GameRepository {
  getGame(gameId: string): Promise<GameDefinition | null>;
  listGames?(): Promise<GameDefinition[]>;
}
export type SaveStatus = 'none' | 'valid' | 'incompatible' | 'unavailable';
export interface ProgressStore {
  readStatus?(gameId: string): SaveStatus;
  read(gameId: string): Progress | null;
  write(progress: Progress): boolean;
  readChoices(gameId: string): KeyChoice[];
  writeChoices(gameId: string, choices: KeyChoice[]): boolean;
  clearChoices(gameId: string): boolean;
}

export class PlayGame {
  constructor(private readonly games: GameRepository, private readonly progressStore: ProgressStore) {}
  load(gameId: string) { return this.games.getGame(gameId); }
  getSaveStatus(gameId: string): SaveStatus { return this.progressStore.readStatus?.(gameId) ?? (this.progressStore.read(gameId) ? 'valid' : 'none'); }
  async listStories() {
    const games = await this.games.listGames?.() ?? [];
    return games.filter(({ manifest }) => !manifest.draft).map(({ manifest }) => ({ gameId: manifest.id, title: manifest.title, summary: manifest.summary, subtitle: manifest.subtitle, cover: manifest.cover, musicTheme: manifest.musicTheme, locales: manifest.locales, entryPoint: manifest.entryPoint, status: 'available' as const, ageRating: manifest.ageRating, genre: manifest.genre, skin: manifest.skin ?? 'book', glitch: Boolean(manifest.glitch) }));
  }
  async getStoryDetails(gameId: string, locale: string) {
    const game = await this.games.getGame(gameId);
    if (!game) return null;
    const { manifest } = game;
    const text = (value: Record<string, string>) => value[locale] || value[manifest.fallbackLocale] || '';
    const optional = (value?: LocalizedText) => value === undefined ? undefined : typeof value === 'string' ? value : text(value);
    return { gameId, title: text(manifest.title), summary: text(manifest.summary), subtitle: text(manifest.subtitle), cover: manifest.cover, musicTheme: manifest.musicTheme, locales: manifest.locales, entryPoint: manifest.entryPoint, status: 'available' as const, ageRating: manifest.ageRating, genre: optional(manifest.genre), skin: manifest.skin ?? 'book', glitch: Boolean(manifest.glitch) };
  }
  startSession(game: GameDefinition, sessionId = game.manifest.id, entryScene = game.manifest.entryPoint) { return createSession(game, sessionId, entryScene); }
  resumeSession(game: GameDefinition, sessionId = game.manifest.id): GameSession | null {
    const stored = this.progressStore.read(game.manifest.id);
    if (!stored) return null;
    return { sessionId, gameId: stored.gameId, specVersion: stored.specVersion, contentVersion: stored.contentVersion, sceneId: stored.lastScene, checkpoint: stored.checkpoint, state: stored.state, history: stored.history, status: game.scenes[stored.lastScene]?.endingKind ? 'completed' : 'active' };
  }
  selectChoice(game: GameDefinition, session: GameSession, choiceId: ChoiceId) { return selectDomain(game, session, choiceId); }
  continueSession(game: GameDefinition, session: GameSession) { return continueDomain(game, session); }
  restartSession(game: GameDefinition, sessionId = game.manifest.id) {
    this.progressStore.clearChoices(game.manifest.id);
    const session = createSession(game, sessionId, game.manifest.entryPoint);
    this.saveSession(game, session);
    return session;
  }
  getSessionView(game: GameDefinition, session: GameSession, locale: string) { return buildSceneView(game, session.sceneId, locale, session.state); }
  getSceneView(game: GameDefinition, sceneId: string, locale: string, state?: GameSession['state']) { return buildSceneView(game, sceneId, locale, state); }
  getSceneIds(game: GameDefinition) { return Object.keys(game.scenes); }
  getHistory(gameId: string) { return this.progressStore.readChoices(gameId); }
  saveSession(game: GameDefinition, session: GameSession): boolean {
    if (session.gameId !== game.manifest.id || session.specVersion !== game.manifest.specVersion || session.contentVersion !== game.manifest.contentVersion || !game.scenes[session.sceneId]) return false;
    return this.progressStore.write(createProgress(session.gameId, session.specVersion, session.contentVersion, session.checkpoint, session.sceneId, session.state, session.history));
  }
  continue(game: GameDefinition): string {
    const stored = this.progressStore.read(game.manifest.id);
    return stored?.lastScene && game.scenes[stored.lastScene] ? stored.lastScene : game.manifest.entryPoint;
  }
  save(game: GameDefinition, sceneId: string, checkpoint?: string): boolean {
    const { manifest } = game;
    const prior = this.progressStore.read(manifest.id);
    const activeCheckpoint = checkpoint ?? (manifest.checkpoints.includes(sceneId) ? sceneId : prior?.checkpoint ?? manifest.checkpoints[0]);
    const previousState = prior?.state ?? createSession(game, `${manifest.id}:save`, manifest.entryPoint).state;
    const state = { ...previousState, visited: previousState.visited.includes(sceneId) ? previousState.visited : [...previousState.visited, sceneId] };
    const progress = createProgress(manifest.id, manifest.specVersion, manifest.contentVersion, activeCheckpoint, sceneId, state, prior?.history);
    return this.progressStore.write(progress);
  }
  advance(game: GameDefinition, sceneId: string, choiceId?: ChoiceId): string | null {
    const scene = game.scenes[sceneId];
    return scene ? chooseNextScene(scene, choiceId) : null;
  }
  recordChoice(game: GameDefinition, sceneId: string, choiceId: ChoiceId): boolean {
    const scene = game.scenes[sceneId];
    if (!scene) return false;
    const history = this.progressStore.readChoices(game.manifest.id);
    const next = appendKeyChoice(history, sceneId, choiceId, scene);
    return next.length === history.length || this.progressStore.writeChoices(game.manifest.id, next);
  }
  clearHistory(game: GameDefinition): boolean { return this.progressStore.clearChoices(game.manifest.id); }
}
