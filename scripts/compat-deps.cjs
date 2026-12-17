// Adaptadores para las API antiguas que todavía consume Expo SDK 54.
// Si cambia un consumidor, revisar la adaptación antes de instalarlo.
const fs = require('node:fs');
const path = require('node:path');

function adapt(file, before, after) {
  const target = path.join(__dirname, '..', 'node_modules', file);
  const source = fs.readFileSync(target, 'utf8');
  if (source.includes(after)) return;
  if (source.split(before).length !== 2) {
    throw new Error(`Revisar compatibilidad de ${file}`);
  }
  fs.writeFileSync(target, source.replace(before, after));
}

// image-size 2 solo admite bytes, incluso para recursos fuera de ZIP.
adapt('metro/src/Assets.js',
  'const isImageInput = assetInfo.files[0].includes(".zip/")\n    ? _fs.default.readFileSync(assetInfo.files[0])\n    : assetInfo.files[0];',
  'const isImageInput = isImage && _fs.default.readFileSync(assetInfo.files[0]);');

// decode-uri-component 0.5 expone la función como exportación por defecto.
adapt('query-string/index.js',
  "const decodeComponent = require('decode-uri-component');",
  "const decodeComponent = require('decode-uri-component').default;");

// glob 14 devuelve promesas y conserva glob.sync.
adapt('test-exclude/index.js',
  "const { promisify } = require('util');\nconst glob = promisify(require('glob'));",
  "const { glob } = require('glob');");
adapt('rimraf/rimraf.js',
  'glob(p, options.glob, afterGlob)',
  'glob.glob(p, options.glob).then(paths => afterGlob(null, paths), afterGlob)');

// tar 8 consume un iterable de bytes. Conservamos el hash del flujo original
// y el cambio de nombres de la plantilla que realiza Expo.
const npmUtils = 'expo/node_modules/@expo/cli/build/src/utils/npm.js';
adapt(npmUtils, `    const transformStream = new (_stream()).PassThrough();
    transformStream.on('data', (chunk)=>{
        hash.update(chunk);
    });
    await pipeline(stream, transformStream, (0, _tar().extract)({
        cwd,
        filter,
        onentry: (0, _createFileTransform.createEntryResolver)(name),
        strip: strip ?? 1
    }, fileList));`, `    async function* input() {
        for await (const chunk of stream) {
            hash.update(chunk);
            yield chunk;
        }
    }
    await (0, _tar().extract)({
        input: input(),
        cwd,
        filter,
        onEntry: (0, _createFileTransform.createEntryResolver)(name),
        strip: strip ?? 1
    }, fileList);`);
