import fsp from 'node:fs/promises';
import path from 'node:path';
import { getEntries } from './get-entries';
import gzipSize from 'gzip-size';
import { file as brotliSizeFile } from 'brotli-size';
import { file as zstdSizeFile } from 'zstd-size';

import zlib from 'node:zlib';

import type { PackageJson } from '@package-json/types';

const rootDir = process.cwd();
const distDir = path.resolve(rootDir, 'dist');

interface GzipStats {
  total: { raw: number, gzip: number, br: number, zstd: number },
  exports: Record<string, { raw: number, gzip: number, br: number, zstd: number }>
}

function copyAndCreateFiles() {
  return Promise.all([
    fsp.copyFile(
      path.resolve(rootDir, 'LICENSE'),
      path.resolve(distDir, 'LICENSE')
    ),
    fsp.copyFile(
      path.resolve(rootDir, 'README.md'),
      path.resolve(distDir, 'README.md')
    ),
    fsp.writeFile(path.resolve(distDir, 'ts_version_4.8_and_above_is_required.d.ts'), '')
  ]);
}

async function createPackageJson(entries: Promise<Record<string, string>>) {
  const packageJsonCopy = JSON.parse(
    await fsp.readFile(path.resolve(rootDir, 'package.json'), 'utf-8')
  ) as PackageJson;

  delete packageJsonCopy.devDependencies;
  delete packageJsonCopy.private;
  delete packageJsonCopy.scripts;

  packageJsonCopy.typeVersions = {
    '>=4.8': {
      '*': ['*']
    },
    '*': {
      '*': ['ts_version_4.8_and_above_is_required.d.ts']
    }
  };

  const pkgExports: NonNullable<PackageJson['exports']> = {
    './package.json': './package.json',
    './sizes.json': './sizes.json'
  };

  Object.keys(await entries).forEach(entryName => {
    (pkgExports as Record<string, unknown>)[`./${entryName}`] = {
      types: `./${entryName}/index.d.ts`,
      import: {
        types: `./${entryName}/index.d.ts`,
        default: `./${entryName}/index.mjs`
      },
      require: `./${entryName}/index.cjs`,
      default: `./${entryName}/index.cjs`
    };
  });

  packageJsonCopy.exports = pkgExports;

  await fsp.writeFile(
    path.resolve(distDir, 'package.json'),
    JSON.stringify(packageJsonCopy, null, 2)
  );
}

async function createSizesJson(entries: Promise<Record<string, string>>) {
  const gzipSizeStat: GzipStats = {
    total: { raw: 0, gzip: 0, br: 0, zstd: 0 },
    exports: {}
  };

  await Promise.all(
    Object.keys(await entries)
      // .filter(([_entryName, filename]) => filename.endsWith('.mjs'))
      .map(async (entryName) => {
        const filePath = path.join(distDir, entryName, 'index.mjs');

        const [fileSize, fileGzipSize, fileBrotliSize, fileZstdSize] = await Promise.all([
          fsp.stat(filePath).then(stat => stat.size),
          // Cloudflare uses gzip level 8 and brotli level 4 as default
          // https://blog.cloudflare.com/this-is-brotli-from-origin/
          gzipSize.file(filePath, { level: 8 }),
          brotliSizeFile(filePath, {
            [zlib.constants.BROTLI_PARAM_MODE]: zlib.constants.BROTLI_MODE_TEXT,
            [zlib.constants.BROTLI_PARAM_QUALITY]: 4
          }),
          zstdSizeFile(filePath, {
            level: zlib.constants.ZSTD_CLEVEL_DEFAULT
          })
        ]);

        gzipSizeStat.total.raw += fileSize;
        gzipSizeStat.total.gzip += fileGzipSize;
        gzipSizeStat.total.br += fileBrotliSize;
        gzipSizeStat.total.zstd += fileZstdSize;

        gzipSizeStat.exports[entryName] = {
          raw: fileSize,
          gzip: fileGzipSize,
          br: fileBrotliSize,
          zstd: fileZstdSize
        };
      })
  );

  await fsp.writeFile(
    path.resolve(distDir, 'sizes.json'),
    JSON.stringify(gzipSizeStat)
  );
}

(async () => {
  const entriesPromise = getEntries();

  await Promise.all([
    copyAndCreateFiles(),
    createPackageJson(entriesPromise),
    createSizesJson(entriesPromise)
  ]);
})();
