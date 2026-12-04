'use strict';

// Retain CRA's application compiler, environment handling and public path while
// using the maintained development server. CRA 5's launcher supplies removed
// server-4 hooks and cannot safely launch a patched server unchanged.
process.env.BABEL_ENV = 'development';
process.env.NODE_ENV = 'development';
require('react-scripts/config/env');

const fs = require('node:fs');
const path = require('node:path');
const webpack = require('webpack');
const WebpackDevServer = require('webpack-dev-server');
const paths = require('react-scripts/config/paths');
const createCompilerConfig = require('react-scripts/config/webpack.config');
const createLegacyServerConfig = require('react-scripts/config/webpackDevServer.config');
const { prepareProxy } = require('react-dev-utils/WebpackDevServerUtils');
const evalSourceMap = require('react-dev-utils/evalSourceMapMiddleware');
const redirectServedPath = require('react-dev-utils/redirectServedPathMiddleware');
const noopServiceWorker = require('react-dev-utils/noopServiceWorkerMiddleware');

function createDevelopmentServer({ port = Number(process.env.PORT || 3000) } = {}) {
  if (!Number.isInteger(port) || port < 0 || port > 65535) throw new Error('PORT must be an integer from 0 to 65535');
  const proxy = prepareProxy(require(paths.appPackageJson).proxy, paths.appPublic, paths.publicUrlOrPath);
  const legacy = createLegacyServerConfig(proxy, 'localhost');
  const { https, onBeforeSetupMiddleware, onAfterSetupMiddleware, ...options } = legacy;
  // Never inherit the legacy wildcard CORS or host-check escape hatch. This
  // entry is for local development and is not a production data API boundary.
  const configuration = {
    ...options,
    host: '127.0.0.1', port,
    allowedHosts: ['localhost', '127.0.0.1'],
    headers: {},
    server: https ? { type: 'https', options: typeof https === 'object' ? https : {} } : 'http',
    setupMiddlewares(middlewares, server) {
      // These inherited debug helpers must stay behind local request checks.
      middlewares.unshift({ name: 'local-request-boundary', middleware(req, res, next) {
        try {
          const requestUrl = new URL(`http://${req.headers.host}`);
          const loopback = hostname => ['localhost', '127.0.0.1'].includes(hostname);
          const origin = req.headers.origin ? new URL(req.headers.origin) : null;
          if (!loopback(requestUrl.hostname) || req.headers['sec-fetch-site'] === 'cross-site' ||
              (origin && (!['http:', 'https:'].includes(origin.protocol) || !loopback(origin.hostname) || origin.port !== requestUrl.port))) {
            res.statusCode = 403; res.end('Local development request required.'); return;
          }
        } catch { res.statusCode = 403; res.end('Local development request required.'); return; }
        next();
      } }, { name: 'cra-source-map', middleware: evalSourceMap(server) });
      if (fs.existsSync(paths.proxySetup)) require(paths.proxySetup)(server.app);
      middlewares.push({ name: 'cra-public-path', middleware: redirectServedPath(paths.publicUrlOrPath) });
      middlewares.push({ name: 'cra-noop-worker', middleware: noopServiceWorker(paths.publicUrlOrPath) });
      return middlewares;
    },
  };
  const compilerConfig = createCompilerConfig('development');
  // CRA's generic asset rule predates .cjs browser modules. Parse the maintained
  // dev runtime's CommonJS logger as JavaScript instead of emitting a file URL.
  compilerConfig.module.rules.find(rule => Array.isArray(rule.oneOf)).oneOf.unshift({
    test: /\.cjs$/,
    include: path.dirname(require.resolve('webpack-dev-middleware/package.json')),
    type: 'javascript/auto',
  });
  return new WebpackDevServer(configuration, webpack(compilerConfig));
}

module.exports = { createDevelopmentServer };

if (require.main === module) {
  const server = createDevelopmentServer();
  const stop = () => server.stop().then(() => process.exit(0)).catch(error => { console.error(error.message); process.exit(1); });
  process.once('SIGINT', stop);
  process.once('SIGTERM', stop);
  server.start().then(() => console.log('ENVIS local listener started; compiler results follow.')).catch(error => { console.error(error.message); process.exitCode = 1; });
}
