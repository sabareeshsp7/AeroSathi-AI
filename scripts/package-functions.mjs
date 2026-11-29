import { execFileSync } from 'node:child_process';
import {
  cpSync,
  lstatSync,
  existsSync,
  mkdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { dirname, isAbsolute, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));
const api = resolve(root, 'apps', 'api');
const output = resolve(root, 'dist', 'functions');
if (relative(root, output) !== ['dist', 'functions'].join(sep))
  throw new Error('Invalid package directory.');
const manifest = JSON.parse(readFileSync(resolve(api, 'package.json'), 'utf8'));
if (!existsSync(resolve(api, manifest.main.replace('*', 'health')))) {
  throw new Error('Build the API workspace before packaging it.');
}
const npm = process.env.npm_execpath;
if (!npm) throw new Error('Run npm run package:functions from the workspace root.');
const installed = execFileSync(
  process.execPath,
  [npm, 'ls', '--all', '--omit=dev', '--workspace=@aerosathi/api', '--parseable'],
  {
    cwd: root,
    encoding: 'utf8',
  },
)
  .trim()
  .split(/\r?\n/);
for (const path of [dirname(output), output]) {
  if (existsSync(path) && lstatSync(path).isSymbolicLink())
    throw new Error('Package directory must not be a link.');
}
rmSync(output, { recursive: true, force: true });
mkdirSync(output, { recursive: true });
cpSync(resolve(api, 'host.json'), resolve(output, 'host.json'));
cpSync(resolve(api, 'dist'), resolve(output, 'dist'), {
  recursive: true,
  filter: (path) => !/\.test\.|\.(?:map|d\.ts)$/.test(path),
});
const { '@aerosathi/contracts': bundledContracts, ...dependencies } = manifest.dependencies;
if (!bundledContracts) throw new Error('Expected compiled shared contracts.');
writeFileSync(
  resolve(output, 'package.json'),
  JSON.stringify(
    {
      name: manifest.name,
      version: manifest.version,
      private: true,
      type: manifest.type,
      main: manifest.main,
      engines: { node: '22.x' },
      dependencies,
    },
    null,
    2,
  ) + '\n',
);

for (const path of installed) {
  const target = relative(root, path);
  if (
    isAbsolute(target) ||
    target.startsWith('..') ||
    !target.startsWith('node_modules' + sep) ||
    target.startsWith(['node_modules', '@aerosathi', ''].join(sep))
  )
    continue;
  const destination = resolve(output, target);
  mkdirSync(dirname(destination), { recursive: true });
  cpSync(path, destination, {
    recursive: true,
    filter: (entry) => !relative(path, entry).split(sep).includes('node_modules'),
  });
}
console.log('Packaged release Functions in dist/functions.');
