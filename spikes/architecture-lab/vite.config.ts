import { defineConfig, type Plugin } from 'vite';
import { readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { parseDocument, stringify } from 'yaml';
import { validatePrototypeStory } from './src/story-spec';

const storyFile = fileURLToPath(new URL('./fixtures/story.yaml', import.meta.url));

function localStoryFileApi(): Plugin {
  return {
    name: 'local-story-file-api',
    configureServer(server) {
      server.middlewares.use('/__local/story', async (req, res, next) => {
        const origin = req.headers.origin;
        const host = req.headers.host;
        if (origin && host && new URL(origin).host !== host) {
          res.statusCode = 403;
          res.end('Cross-origin editor writes are disabled.');
          return;
        }
        if (req.method === 'GET') {
          res.setHeader('Content-Type', 'text/yaml; charset=utf-8');
          res.end(await readFile(storyFile, 'utf8'));
          return;
        }
        if (req.method !== 'PUT') return next();
        let body = '';
        req.setEncoding('utf8');
        req.on('data', (chunk: string) => {
          body += chunk;
          if (body.length > 250_000) req.destroy();
        });
        req.on('end', async () => {
          try {
            const document = parseDocument(body, { uniqueKeys: true });
            const story = document.toJS();
            const errors = validatePrototypeStory(story);
            if (errors.length) throw new Error(errors.join(' '));
            await writeFile(storyFile, stringify(story), 'utf8');
            res.statusCode = 200;
            res.setHeader('Content-Type', 'application/json; charset=utf-8');
            res.end(JSON.stringify({ ok: true }));
          } catch (error) {
            res.statusCode = 400;
            res.setHeader('Content-Type', 'application/json; charset=utf-8');
            res.end(JSON.stringify({ error: error instanceof Error ? error.message : 'Invalid YAML' }));
          }
        });
      });
    },
  };
}

export default defineConfig({
  plugins: [localStoryFileApi()],
  server: { host: '0.0.0.0', port: 4173, strictPort: true, allowedHosts: true },
  build: { outDir: 'dist', emptyOutDir: true },
});
