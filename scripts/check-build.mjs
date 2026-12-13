// Fails if dist/ is over the brief's budgets: 2.5 MB uncompressed, 70 files.
import { readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';

const MAX_BYTES = 2.5 * 1024 * 1024; // music (2 tracks, about 1.3 MB) streams lazily after the first tap
const MAX_FILES = 70;
let bytes = 0;
let files = 0;
const walk = (dir) => {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    const st = statSync(p);
    if (st.isDirectory()) walk(p);
    else {
      files++;
      bytes += st.size;
    }
  }
};
walk('dist');
console.log(`dist: ${files} files, ${(bytes / 1024).toFixed(1)} KB (budget ${MAX_FILES} files, ${MAX_BYTES / 1024} KB)`);
if (bytes > MAX_BYTES || files > MAX_FILES) {
  console.error('Over budget');
  process.exit(1);
}
