import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');

function readDotEnv() {
  const envPath = resolve(root, '.env');
  if (!existsSync(envPath)) return {};
  const values = {};
  for (const line of readFileSync(envPath, 'utf8').split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const index = trimmed.indexOf('=');
    if (index === -1) continue;
    const key = trimmed.slice(0, index).trim();
    const value = trimmed.slice(index + 1).trim().replace(/^['"]|['"]$/g, '');
    values[key] = value;
  }
  return values;
}

const dotenv = readDotEnv();
const openapiUrl = process.env.OPENAPI_URL || dotenv.OPENAPI_URL || 'http://localhost:3000/api/openapi.json';

console.log(`Downloading OpenAPI specification from ${openapiUrl} ...`);
let response;
try {
  response = await fetch(openapiUrl, { headers: { Accept: 'application/json' } });
} catch (error) {
  console.error(`Cannot reach ${openapiUrl}. Start the backend (pnpm start:dev in backend/) and try again.`);
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
}
if (!response.ok) {
  console.error(`OpenAPI request failed with HTTP ${response.status}`);
  process.exit(1);
}
const text = await response.text();
try {
  JSON.parse(text);
} catch {
  console.error('OpenAPI endpoint did not return JSON');
  process.exit(1);
}

const specPath = resolve(root, 'openapi.json');
writeFileSync(specPath, text, 'utf8');

console.log('Generating RTK Query client into src/api/generated ...');
mkdirSync(resolve(root, 'src/api/generated'), { recursive: true });
const result = spawnSync('pnpm', ['exec', 'rtk-query-codegen-openapi', 'openapi-config.mjs'], {
  cwd: root,
  stdio: 'inherit',
  shell: process.platform === 'win32',
  env: { ...process.env, OPENAPI_SPEC_FILE: './openapi.json' },
});
if (result.status === 0) {
  const generatedPath = resolve(root, 'src/api/generated/api.ts');
  const generated = readFileSync(generatedPath, 'utf8');
  writeFileSync(
    generatedPath,
    generated.replace(/\/\*\* status (\d+)\s*\*\//g, '/** статус $1 */'),
    'utf8',
  );
}
process.exit(result.status ?? 1);
