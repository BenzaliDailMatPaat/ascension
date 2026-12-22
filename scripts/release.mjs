/** Copies the production build to ../release and zips it for Cloudflare Pages. Run through `npm run release`. */
import { execFileSync } from 'node:child_process';
import { cpSync, existsSync, readdirSync, readFileSync, rmSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const dist = fileURLToPath(new URL('../dist', import.meta.url));
const out = fileURLToPath(new URL('../../release', import.meta.url));
const zip = fileURLToPath(new URL('../../ascension-release.zip', import.meta.url));

rmSync(out, { recursive: true, force: true });
rmSync(zip, { force: true });
// Every browser that can install the app uses .woff2, so the older .woff copies are left out.
cpSync(dist, out, { recursive: true, filter: (from) => !from.endsWith('.woff') });
for (const file of ['index.html', 'sw.js', 'manifest.webmanifest', '_headers', 'body/body.bin']) {
  if (!existsSync(join(out, file))) throw new Error(`Missing from the build: ${file}`);
}
// Windows' own tar writes zip files with normal forward-slash paths.
execFileSync(join(process.env.SystemRoot ?? 'C:\\Windows', 'System32', 'tar.exe'), ['-a', '-c', '-f', zip, '-C', out, ...readdirSync(out)]);
const files = readdirSync(out, { recursive: true }).filter((f) => statSync(join(out, f)).isFile());
const bytes = files.reduce((a, f) => a + readFileSync(join(out, f)).length, 0);
console.log(`release: ${files.length} files, ${(bytes / 1048576).toFixed(2)} MB\nzip: ${(statSync(zip).size / 1048576).toFixed(2)} MB`);
