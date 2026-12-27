const fs = require('fs');
const path = require('path');

const buildVersion = JSON.parse(
  fs.readFileSync(path.resolve(__dirname, 'public/meta.json'), 'utf8')
).v;

module.exports = {
  babel: {
    presets: [
      [
        '@babel/preset-env',
        {
          modules: false,
          useBuiltIns: 'usage', 
          corejs: 3, 
          targets: {
            browsers: ['last 2 versions', 'not dead', 'not IE 11', '> 0.5%']
          }
        }
      ]
    ]
  },
  webpack: {
    configure: (webpackConfig) => {
      // Eliminar ESLintPlugin de Webpack
      webpackConfig.plugins = webpackConfig.plugins.filter(
        (plugin) => plugin.constructor.name !== 'ESLintWebpackPlugin'
      );
      const definePlugin = webpackConfig.plugins.find(
        plugin => plugin.constructor.name === 'DefinePlugin'
      );
      if (!definePlugin) {
        throw new Error('No se encontró DefinePlugin para establecer la versión del frontend');
      }
      webpackConfig.plugins.push(new definePlugin.constructor({
        'process.env.REACT_APP_BUILD_VERSION': JSON.stringify(String(buildVersion)),
      }));
      return webpackConfig;
    },
  },
  devServer: {
    client: {
      overlay: {
        errors: false,
        warnings: false,
        runtimeErrors: false,
      },
    },
  },
};