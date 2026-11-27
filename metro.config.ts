const path = require('path');
const { getDefaultConfig } = require('expo/metro-config');

const projectRoot = path.resolve('.');
const config = getDefaultConfig(projectRoot);

// Permite que o Metro resolva o arquivo .wasm do expo-sqlite na Web
if (!config.resolver.assetExts.includes('wasm')) {
  config.resolver.assetExts.push('wasm');
}

// Headers necessários para SharedArrayBuffer / OPFS do expo-sqlite no navegador
config.server = {
  ...config.server,
  enhanceMiddleware: (middleware: any) => {
    return (req: any, res: any, next: any) => {
      res.setHeader('Cross-Origin-Embedder-Policy', 'credentialless');
      res.setHeader('Cross-Origin-Opener-Policy', 'same-origin');
      middleware(req, res, next);
    };
  },
};

module.exports = config;