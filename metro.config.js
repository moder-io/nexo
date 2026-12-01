const { getDefaultConfig } = require('expo/metro-config');

const config = getDefaultConfig(__dirname);
config.resolver.sourceExts.push('terminal');
config.transformer.babelTransformerPath = require.resolve('./scripts/terminal-transformer.cjs');

module.exports = config;
