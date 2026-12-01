const { createHash } = require('node:crypto');
const { readFileSync } = require('node:fs');
const { createRequire } = require('node:module');

const expoRequire = createRequire(require.resolve('expo/package.json'));
const upstream = expoRequire('@expo/metro-config/babel-transformer');
const resources = [
  '@xterm/xterm/css/xterm.css',
  '@xterm/xterm',
  '@xterm/addon-fit',
].map(resource => readFileSync(require.resolve(resource), 'utf8'));

function buildDocument(template) {
  const [css, terminal, fit] = resources;
  const script = contents => '<script>' + contents.replace(/<\/script/gi, '<\\/script') + '</script>';
  return template.replace('<!-- xterm -->', () =>
    '<style>' + css + '</style>' + script(terminal) + script(fit));
}

module.exports.buildDocument = buildDocument;
module.exports.getCacheKey = () => createHash('sha256')
  .update(upstream.getCacheKey?.() ?? '')
  .update(resources.join('\n'))
  .digest('hex');

module.exports.transform = ({ src, filename, ...args }) => {
  if (filename.endsWith('.terminal')) {
    return upstream.transform({
      ...args,
      src: 'export default ' + JSON.stringify(buildDocument(src)) + ';',
      filename: filename + '.js',
    });
  }
  return upstream.transform({ ...args, src, filename });
};
