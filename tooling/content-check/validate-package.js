import { readFile, stat } from 'node:fs/promises';
import { resolve, relative, isAbsolute } from 'node:path';
import { parse } from 'yaml';
import Ajv2020 from 'ajv/dist/2020.js';
import { validateGame } from '../../packages/runtime-domain/src/index.ts';

const schemaBase = new URL('../../packages/contracts/schemas/', import.meta.url);
const localizedSchema = JSON.parse(await readFile(new URL('localized-text.schema.json', schemaBase), 'utf8'));
const manifestSchema = JSON.parse(await readFile(new URL('game-manifest.schema.json', schemaBase), 'utf8'));
const scenesSchema = JSON.parse(await readFile(new URL('scenes.schema.json', schemaBase), 'utf8'));
const ajv = new Ajv2020({ allErrors: true, strict: true });
ajv.addSchema(localizedSchema);
const validateManifest = ajv.compile(manifestSchema);
const validateScenes = ajv.compile(scenesSchema);
const safePath = (path) => typeof path === 'string' && path.length > 0 && !isAbsolute(path) && !path.split(/[\\/]/).includes('..');

export async function validateData({ gameId, gameRoot, manifest, scenes }) {
  const errors = [];
  if (!validateManifest(manifest)) errors.push(...(validateManifest.errors ?? []).map((error) => `game.yaml${error.instancePath || '/'}: ${error.message}`));
  if (!manifest?.id || manifest.id !== gameId) errors.push(`game.yaml/id: must match package directory "${gameId}"`);
  if (!validateScenes(scenes)) errors.push(...(validateScenes.errors ?? []).map((error) => `content/scenes.yaml${error.instancePath || '/'}: ${error.message}`));
  if (errors.length) return errors;

  const assetIds = new Set();
  for (const asset of manifest.assets) {
    if (assetIds.has(asset.id)) errors.push(`game.yaml/assets: duplicate asset id ${asset.id}`);
    assetIds.add(asset.id);
    if (!safePath(asset.path)) { errors.push(`game.yaml/assets/${asset.id}/path: unsafe path`); continue; }
    const path = resolve(gameRoot, asset.path);
    if (!path.startsWith(`${resolve(gameRoot)}/`)) { errors.push(`game.yaml/assets/${asset.id}/path: outside package`); continue; }
    try { await stat(path); } catch { errors.push(`game.yaml/assets/${asset.id}/path: missing ${asset.path}`); }
  }
  if (!assetIds.has(manifest.cover)) errors.push(`game.yaml/cover: undeclared asset ${manifest.cover}`);
  for (const contentPath of manifest.content) if (!safePath(contentPath)) errors.push(`game.yaml/content: unsafe path ${contentPath}`);
  for (const [id, scene] of Object.entries(scenes)) {
    if (scene.imageAsset && !assetIds.has(scene.imageAsset)) errors.push(`content/scenes.yaml/${id}/imageAsset: undeclared asset ${scene.imageAsset}`);
    for (const [index, variant] of (scene.variants ?? []).entries()) {
      if (variant.imageAsset && !assetIds.has(variant.imageAsset)) errors.push(`content/scenes.yaml/${id}/variants[${index}]/imageAsset: undeclared asset ${variant.imageAsset}`);
    }
  }
  errors.push(...validateGame({ manifest, scenes }).map((error) => `content/scenes.yaml: ${error}`));

  const reached = new Set([manifest.entryPoint]);
  const pending = [manifest.entryPoint];
  while (pending.length) {
    const scene = scenes[pending.pop()];
    if (!scene) continue;
    const targets = [scene.next, scene.left?.to, scene.right?.to, ...(scene.choices ?? []).map((choice) => choice.to)].filter(Boolean);
    for (const id of targets) if (!reached.has(id)) { reached.add(id); pending.push(id); }
  }
  for (const id of Object.keys(scenes)) if (!reached.has(id)) errors.push(`content/scenes.yaml/${id}: unreachable scene`);
  return [...new Set(errors)];
}

export async function validatePackage({ gameId, gameRoot }) {
  const root = resolve(gameRoot);
  const read = async (path) => {
    if (!safePath(path)) throw new Error(`unsafe relative path ${path}`);
    const absolute = resolve(root, path);
    if (!absolute.startsWith(`${root}/`)) throw new Error(`path outside package ${path}`);
    return readFile(absolute, 'utf8');
  };
  let manifest;
  try { manifest = parse(await read('game.yaml')); }
  catch (error) { return [`${gameId}/game.yaml: ${error.message}`]; }
  if (!manifest || !Array.isArray(manifest.content)) return [`${gameId}/game.yaml/content: expected a list of content files`];
  const content = {};
  for (const path of manifest.content) {
    try { content[path] = parse(await read(path)); }
    catch (error) { return [`${gameId}/${path}: ${error.message}`]; }
  }
  const scenes = Object.assign({}, ...Object.values(content));
  return (await validateData({ gameId, gameRoot: root, manifest, scenes })).map((error) => `${gameId}/${error}`);
}
