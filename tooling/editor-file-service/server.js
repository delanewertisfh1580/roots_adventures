import { createServer } from 'node:http';
import { readdir, readFile, rename, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parse, stringify } from 'yaml';
import { validateData } from '../content-check/validate-package.js';

const defaultRoot = resolve(fileURLToPath(new URL('../..', import.meta.url)));
const json = (response, status, value) => {
  response.writeHead(status, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' });
  response.end(JSON.stringify(value));
};
const collectBody = async (request) => {
  let text = '';
  for await (const chunk of request) {
    text += chunk;
    if (text.length > 10_000_000) throw new Error('Request body exceeds 10 MB');
  }
  return JSON.parse(text || '{}');
};

export function createFileService(workspaceRoot = defaultRoot) {
  const gamesRoot = resolve(workspaceRoot, 'games');
  const readGame = async (gameId) => {
    if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(gameId)) throw new Error('Invalid game id');
    const gameRoot = resolve(gamesRoot, gameId);
    const manifestSource = await readFile(resolve(gameRoot, 'game.yaml'), 'utf8');
    let manifest;
    try { manifest = parse(manifestSource); }
    catch (error) { throw new Error(`${gameId}/game.yaml: ${error.message}`); }
    if (!manifest || !Array.isArray(manifest.content)) throw new Error(`${gameId}/game.yaml: content must be a list of YAML files`);
    const content = {};
    for (const path of manifest.content) {
      if (typeof path !== 'string' || path.startsWith('/') || path.split('/').includes('..')) throw new Error(`${gameId}/game.yaml: unsafe content path: ${path}`);
      try { content[path] = parse(await readFile(resolve(gameRoot, path), 'utf8')); }
      catch (error) { throw new Error(`${gameId}/${path}: ${error.message}`); }
    }
    return { gameRoot, manifest, content };
  };

  return createServer(async (request, response) => {
    try {
      const url = new URL(request.url, 'http://authoring.local');
      if (request.method === 'GET' && url.pathname === '/api/games') {
        const folders = await readdir(gamesRoot, { withFileTypes: true });
        const games = [];
        for (const folder of folders.filter((entry) => entry.isDirectory())) {
          try {
            const { manifest } = await readGame(folder.name);
            games.push({ id: manifest.id, title: manifest.title, summary: manifest.summary, cover: manifest.cover });
          } catch (error) {
            games.push({ id: folder.name, title: { en: 'Invalid game package', ru: 'Пакет игры с ошибкой' }, summary: { en: error.message, ru: error.message }, error: error.message });
          }
        }
        games.sort((left, right) => Number(Boolean(left.error)) - Number(Boolean(right.error)) || left.id.localeCompare(right.id));
        return json(response, 200, games);
      }

      const route = url.pathname.match(/^\/api\/games\/([a-z0-9-]+)$/);
      if (route && request.method === 'GET') {
        const { manifest, content } = await readGame(route[1]);
        return json(response, 200, { manifest, content });
      }
      if (route && request.method === 'PUT') {
        const current = await readGame(route[1]);
        const body = await collectBody(request);
        const manifest = body.manifest;
        const content = body.content;
        if (!manifest || !content || !Array.isArray(manifest.content)) return json(response, 400, { error: 'Expected manifest and content map' });
        if (manifest.content.length !== current.manifest.content.length || manifest.content.some((path, index) => path !== current.manifest.content[index] || !path.startsWith('content/') || !path.endsWith('.yaml'))) {
          return json(response, 400, { error: 'The editor may only write the package’s declared content YAML files.' });
        }
        const scenes = Object.assign({}, ...manifest.content.map((path) => content[path] || {}));
        const errors = await validateData({ gameId: route[1], gameRoot: current.gameRoot, manifest, scenes });
        if (errors.length) return json(response, 422, { errors });

        const fileMap = new Map([[resolve(current.gameRoot, 'game.yaml'), stringify(manifest, { lineWidth: 110 })]]);
        for (const path of manifest.content) {
          if (path.startsWith('/') || path.split('/').includes('..')) return json(response, 400, { error: `Unsafe content path: ${path}` });
          if (!content[path]) return json(response, 400, { error: `Missing content document: ${path}` });
          fileMap.set(resolve(current.gameRoot, path), stringify(content[path], { lineWidth: 110 }));
        }
        const originals = new Map();
        for (const path of fileMap.keys()) originals.set(path, await readFile(path, 'utf8'));
        const temporaries = [];
        try {
          for (const [path, text] of fileMap) {
            const temporary = `${path}.authoring-tmp`;
            await writeFile(temporary, text, 'utf8');
            temporaries.push([temporary, path]);
          }
          for (const [temporary, path] of temporaries) await rename(temporary, path);
        } catch (error) {
          for (const [path, text] of originals) await writeFile(path, text, 'utf8');
          throw error;
        }
        return json(response, 200, { saved: true, errors: [] });
      }
      return json(response, 404, { error: 'Not found' });
    } catch (error) {
      return json(response, error.code === 'ENOENT' ? 404 : 500, { error: error.message });
    }
  });
}

export const server = createFileService();
