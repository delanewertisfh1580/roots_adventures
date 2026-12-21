import type { GameDefinition } from '@roots/contracts';
import { validateGame } from '@roots/runtime-domain';

export class StaticGameRegistry {
  private readonly games: Map<string, GameDefinition>;
  constructor(definitions: GameDefinition[]) {
    this.games = new Map();
    for (const game of definitions) {
      const id = game.manifest.id;
      if (this.games.has(id)) throw new Error(`Duplicate registered gameId: ${id}`);
      const errors = validateGame(game);
      if (errors.length) throw new Error(`Invalid registered game ${id}: ${errors.join('; ')}`);
      this.games.set(id, game);
    }
  }
  allGames(): GameDefinition[] { return [...this.games.values()]; }
  async getGame(gameId: string): Promise<GameDefinition | null> { return this.games.get(gameId) ?? null; }
  async listGames(): Promise<GameDefinition[]> { return [...this.games.values()]; }
  listStoryCards() {
    return [...this.games.values()].filter(({ manifest }) => !manifest.draft).map(({ manifest }) => ({
      gameId: manifest.id,
      title: manifest.title,
      summary: manifest.summary,
      subtitle: manifest.subtitle,
      cover: manifest.cover,
      musicTheme: manifest.musicTheme,
      locales: [...manifest.locales],
      entryPoint: manifest.entryPoint,
      status: 'available',
      ageRating: manifest.ageRating,
      genre: manifest.genre,
      skin: manifest.skin ?? 'book',
      glitch: Boolean(manifest.glitch),
    }));
  }
}
