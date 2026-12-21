import { parse } from 'yaml';
import { loadGameSource, StaticGameRegistry } from '@roots/game-registry';

const manifestFiles = import.meta.glob('../../../games/*/game.yaml', { eager: true, query: '?raw', import: 'default' }) as Record<string, string>;
const contentFiles = import.meta.glob('../../../games/*/content/**/*.yaml', { eager: true, query: '?raw', import: 'default' }) as Record<string, string>;
const imageFiles = import.meta.glob('../../../games/*/assets/*', { eager: true, query: '?url', import: 'default' }) as Record<string, string>;

export const games = Object.entries(manifestFiles).map(([path, manifestSource]) => {
  const manifest = parse(manifestSource);
  const content = Object.fromEntries(manifest.content.map((file: string) => {
    const key = `../../../games/${manifest.id}/${file}`;
    if (!(key in contentFiles)) throw new Error(`Missing statically registered game content: ${manifest.id}/${file}`);
    return [file, contentFiles[key]];
  }));
  return loadGameSource({ manifest: manifestSource, content, assetPaths: manifest.assets.map((asset: { path: string }) => asset.path) });
});

export const gameRegistry = new StaticGameRegistry(games);
export const storyCatalog = gameRegistry.listStoryCards();
const defaultGame = games[0];
if (!defaultGame) throw new Error('No statically registered game packages found under games/.');
export let game = defaultGame;
export let story = defaultGame.scenes;
export let checkpoints = defaultGame.manifest.checkpoints;
export let GAME_ID = defaultGame.manifest.id;

export function activateGame(gameId: string) {
  const selected = games.find((entry) => entry.manifest.id === gameId);
  if (!selected) throw new Error(`Registered game not found: ${gameId}`);
  game = selected;
  story = selected.scenes;
  checkpoints = selected.manifest.checkpoints;
  GAME_ID = selected.manifest.id;
}

export function assetUrl(id: string, gameId = GAME_ID): string {
  const selected = games.find((entry) => entry.manifest.id === gameId);
  const asset = selected?.manifest.assets.find((item) => item.id === id);
  if (!asset) return '';
  return imageFiles[`../../../games/${gameId}/${asset.path}`] || '';
}
