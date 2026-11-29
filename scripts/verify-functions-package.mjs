import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { resolve, sep } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { createRequire } from 'node:module';

const root = fileURLToPath(new URL('../dist/functions/', import.meta.url));
const manifest = JSON.parse(readFileSync(resolve(root, 'package.json'), 'utf8'));
const host = JSON.parse(readFileSync(resolve(root, 'host.json'), 'utf8'));
assert.equal(host.version, '2.0');
assert.equal(host.extensions.http.routePrefix, 'api');
assert.equal(manifest.engines.node, '22.x');
const functionDirectory = resolve(root, manifest.main.split('/*')[0]);
const entries = readdirSync(functionDirectory).filter((name) => name.endsWith('.js'));
assert.deepEqual(entries.sort(), [
  'ai.js',
  'community.js',
  'commute.js',
  'environment.js',
  'fires.js',
  'health.js',
]);
const fromPackage = createRequire(pathToFileURL(resolve(root, 'package.json')));
for (const dependency of Object.keys(manifest.dependencies)) {
  assert(
    fromPackage.resolve(dependency).startsWith(resolve(root, 'node_modules') + sep),
    'Missing local packaged dependency: ' + dependency,
  );
}
const release = await Promise.all(
  entries.map((name) => import(pathToFileURL(resolve(functionDirectory, name)).href)),
);
const health = await release[entries.indexOf('health.js')].health();
assert.equal(health.status, 200);
assert.equal(health.jsonBody.service, 'aerosathi-api');
assert.equal(health.jsonBody.phase, '12');
assert.equal(health.headers['cache-control'], 'no-store');
assert(
  !readdirSync(root).some((name) => name.startsWith('.env') || name.startsWith('local.settings')),
);
console.log('Release entry modules load and packaged health handler returns 200.');
