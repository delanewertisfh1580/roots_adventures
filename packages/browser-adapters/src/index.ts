import type { InitialState, KeyChoice, Progress, StoryScene } from '@roots/contracts';
import type { ProgressStore } from '@roots/runtime-application';
import { isValidProgress } from '@roots/runtime-domain';

export class LocalStorageProgressStore implements ProgressStore {
  constructor(private readonly storage: Storage, private readonly games: Record<string, { specVersion: number; contentVersion: number; initialState?: InitialState; scenes: Record<string, StoryScene>; checkpoints: string[] }>) {}
  private key(gameId: string) { return `roots:session:v1:${gameId}:snapshot`; }
  readStatus(gameId: string): 'none' | 'valid' | 'incompatible' | 'unavailable' {
    const game = this.games[gameId];
    if (!game) return 'none';
    try {
      const raw = this.storage.getItem(this.key(gameId));
      if (!raw) return 'none';
      const value = JSON.parse(raw);
      return isValidProgress(value, gameId, game.specVersion, game.contentVersion, game.scenes, game.checkpoints, game.initialState) ? 'valid' : 'incompatible';
    } catch (error) { return error instanceof SyntaxError ? 'incompatible' : 'unavailable'; }
  }
  read(gameId: string): Progress | null {
    const game = this.games[gameId];
    if (!game) return null;
    try {
      const value = JSON.parse(this.storage.getItem(this.key(gameId)) || 'null');
      return isValidProgress(value, gameId, game.specVersion, game.contentVersion, game.scenes, game.checkpoints, game.initialState) ? value : null;
    } catch { return null; }
  }
  write(progress: Progress): boolean {
    const game = this.games[progress.gameId];
    if (!game || !isValidProgress(progress, progress.gameId, game.specVersion, game.contentVersion, game.scenes, game.checkpoints, game.initialState)) return false;
    try { this.storage.setItem(this.key(progress.gameId), JSON.stringify(progress)); return true; }
    catch { return false; }
  }
  readChoices(gameId: string): KeyChoice[] { return this.read(gameId)?.history ?? []; }
  writeChoices(gameId: string, choices: KeyChoice[]): boolean {
    const progress = this.read(gameId);
    return progress ? this.write({ ...progress, history: choices }) : false;
  }
  clearChoices(gameId: string): boolean {
    const progress = this.read(gameId);
    return progress ? this.write({ ...progress, history: [] }) : true;
  }
}
