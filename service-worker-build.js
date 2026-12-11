import { randomUUID } from 'node:crypto';
import { readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

export function serviceWorkerBuild() {
  let outputDirectory;
  return {
    name: 'public-service-worker-precache',
    apply: 'build',
    enforce: 'post',
    configResolved(config) {
      outputDirectory = join(config.root, config.build.outDir);
    },
    async writeBundle(_options, bundle) {
      const html = bundle['index.html']?.source;
      if (typeof html !== 'string') throw new Error('Public index.html is missing from the build');
      const assets = new Set();
      const external = new Set();
      const queue = [];
      function add(file) {
        const name = file.replace(/^\//, '');
        if (name.startsWith('assets/') && bundle[name] && !assets.has(name)) {
          assets.add(name);
          queue.push(name);
        }
      }
      for (const match of html.matchAll(/\/(assets\/[^\s"'()<>?#]+)/g)) add(match[1]);
      for (const match of html.matchAll(/<(script|link)\b[^>]*>/gi)) {
        const tag = match[0];
        if (match[1].toLowerCase() === 'link' && !/\brel\s*=\s*["']stylesheet["']/i.test(tag)) continue;
        const url = tag.match(/\b(?:src|href)\s*=\s*["'](https:\/\/[^"']+)["']/i)?.[1];
        if (url) external.add(url);
      }
      while (queue.length) {
        const item = bundle[queue.shift()];
        if (item.type === 'chunk') {
          item.imports.forEach(add);
          item.viteMetadata?.importedCss?.forEach(add);
          item.viteMetadata?.importedAssets?.forEach(add);
        } else if (typeof item.source === 'string' && item.fileName.endsWith('.css')) {
          for (const match of item.source.matchAll(/url\(\s*["']?([^"')?#]+)["']?\s*\)/g)) {
            const path = match[1].trim();
            add(path.startsWith('/') ? path : `assets/${path.replace(/^\.\//, '')}`);
          }
        }
      }
      const workerPath = join(outputDirectory, 'service-worker.js');
      const worker = await readFile(workerPath, 'utf8');
      const output = worker.replace('__BUILD_CACHE_VERSION__', randomUUID())
        .replace('/* __BUILD_PRECACHE_ASSETS__ */ []', JSON.stringify([...assets].sort()))
        .replace('/* __BUILD_PRECACHE_EXTERNAL__ */ []', JSON.stringify([...external].sort()));
      await writeFile(workerPath, output);
    },
  };
}
