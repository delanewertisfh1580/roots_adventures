import type { GameDefinition, GameManifest } from '@roots/contracts';
import { validateGame } from '@roots/runtime-domain';
import { parse } from 'yaml';
export { StaticGameRegistry } from './catalog.js';

export interface GameSource { manifest: string; content: Record<string, string>; assetPaths: string[] }

export function loadGameSource(source: GameSource): GameDefinition {
  const manifest = parse(source.manifest) as GameManifest;
  if (!manifest || !Array.isArray(manifest.content)) throw new Error('Invalid game manifest: content files are required');
  const scenes = Object.assign({}, ...manifest.content.map((file) => {
    if (file.startsWith('/') || file.split('/').includes('..')) throw new Error(`Unsafe content path: ${file}`);
    const raw = source.content[file];
    if (!raw) throw new Error(`Missing declared content file: ${file}`);
    return parse(raw);
  }));
  const errors = validateGame({ manifest, scenes });
  if (errors.length) throw new Error(`Game ${manifest.id} failed validation:\n- ${errors.join('\n- ')}`);
  const declaredAssets = new Set(manifest.assets.map((asset) => asset.path));
  for (const path of declaredAssets) if (path.startsWith('/') || path.split('/').includes('..')) throw new Error(`Unsafe asset path: ${path}`);
  for (const path of source.assetPaths) if (!declaredAssets.has(path)) throw new Error(`Undeclared asset: ${path}`);
  for (const asset of manifest.assets) if (!source.assetPaths.includes(asset.path)) throw new Error(`Missing game asset: ${asset.path}`);
  return { manifest, scenes };
}
