import http from 'node:http';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { loadEnvFile } from 'node:process';
import { fileURLToPath } from 'node:url';
import { crops, regions } from './public/domain.mjs';
import { nearbyStates } from './public/nearby.mjs';
import { findIndiaPlaces } from './india-places.mjs';
import { createPriceProvider } from './agmarknet.mjs';

const publicDir = fileURLToPath(new URL('./public/', import.meta.url));
const files = new Map([
  ['/', ['index.html', 'text/html; charset=utf-8']], ['/styles.css', ['styles.css', 'text/css; charset=utf-8']],
  ['/app.mjs', ['app.mjs', 'text/javascript; charset=utf-8']], ['/strings.mjs', ['strings.mjs', 'text/javascript; charset=utf-8']],
  ...['domain', 'guide', 'conversation', 'speech', 'nearby', 'commodity-catalog', 'crop-names'].map(name => [
    '/' + name + '.mjs', [name + '.mjs', 'text/javascript; charset=utf-8'],
  ]),
  ['/assets/mark.svg', ['assets/mark.svg', 'image/svg+xml']],
  ['/assets/fraunces.woff2', ['assets/fraunces.woff2', 'font/woff2']],
  ['/assets/manrope.woff2', ['assets/manrope.woff2', 'font/woff2']],
  ['/assets/noto-sans-telugu.woff2', ['assets/noto-sans-telugu.woff2', 'font/woff2']],
  ['/assets/crop-tomato.webp', ['assets/crop-tomato.webp', 'image/webp']],
  ['/assets/crop-onion.webp', ['assets/crop-onion.webp', 'image/webp']],
  ['/assets/crop-chilli.webp', ['assets/crop-chilli.webp', 'image/webp']],
  ['/assets/farmers-harvest.webp', ['assets/farmers-harvest.webp', 'image/webp']],
  ['/assets/sale-checklist.webp', ['assets/sale-checklist.webp', 'image/webp']],
]);
const headers = {
  'Content-Security-Policy': "default-src 'self'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'self'",
  'Permissions-Policy': 'camera=(), microphone=(), geolocation=(self)',
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'strict-origin-when-cross-origin',
};

export function createServer({ key = process.env.DATA_GOV_IN_API_KEY, provider = createPriceProvider({ key }) } = {}) {
  return http.createServer(async (req, res) => {
    const send = (status, type, body, cache = 'no-store') => {
      res.writeHead(status, { ...headers, 'Content-Type': type, 'Cache-Control': cache });
      res.end(req.method === 'HEAD' ? undefined : body);
    };
    const json = (status, payload) => send(status, 'application/json; charset=utf-8', JSON.stringify(payload));
    try {
      if (req.method !== 'GET' && req.method !== 'HEAD') return json(405, { error: 'Method not supported' });
      const url = new URL(req.url, 'http://localhost');
      if (url.pathname === '/health') return json(200, { ok: true });
      if (url.pathname === '/api/status') return json(200, { governmentFeedConfigured: Boolean(key?.trim()) });
      if (['/market-locations.json', '/market-directory.json'].includes(url.pathname)) {
        const name = url.pathname === '/market-directory.json' ? 'agmarknet-market-directory.json' : 'market-locations.json';
        const file = new URL('./data/' + name, import.meta.url);
        return send(200, 'application/json; charset=utf-8', await readFile(file), 'no-cache');
      }
      if (url.pathname === '/api/places') {
        const query = url.searchParams.get('q')?.trim();
        if (!query || query.length > 120) return json(400, { error: 'Enter a place name' });
        // Only the updated guide knows that a suggested place requires confirmation.
        return json(200, await findIndiaPlaces(query, { suggestions: url.searchParams.get('suggestions') === '1' }));
      }
      if (url.pathname === '/api/prices') {
        const region = url.searchParams.get('region');
        const crop = url.searchParams.get('crop');
        const state = url.searchParams.get('state');
        const source = url.searchParams.get('source') ?? 'government';
        if (!Object.hasOwn(crops, crop)) return json(400, { error: 'Unknown crop' });
        if (state !== null) {
          if (region !== null || !nearbyStates.includes(state) || source !== 'government') {
            return json(400, { error: 'Unknown government market area' });
          }
          return json(200, await provider({ state }, crop, 'government'));
        }
        if (!Object.hasOwn(regions, region)) return json(400, { error: 'Unknown market area' });
        if (!['government', 'archive', 'demo'].includes(source)) return json(400, { error: 'Unknown price source' });
        return json(200, await provider(region, crop, source));
      }
      const file = files.get(url.pathname);
      if (!file) return json(404, { error: 'Not found' });
      const [path, type] = file;
      return send(200, type, await readFile(join(publicDir, path)), path.startsWith('assets/') ? 'public, max-age=86400' : 'no-cache');
    } catch {
      return json(500, { error: 'Unable to complete request' });
    }
  });
}

if (fileURLToPath(import.meta.url) === process.argv[1]) {
  try { loadEnvFile(); } catch (error) { if (error.code !== 'ENOENT') throw error; }
  const host = process.env.HOST || '127.0.0.1';
  const port = Number(process.env.PORT || 4173);
  createServer().listen(port, host, () => console.log('Awaaz Kisan · http://' + host + ':' + port));
}
