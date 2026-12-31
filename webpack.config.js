const CopyPlugin = require('copy-webpack-plugin');
const path = require('path');

module.exports = (env, argv) => {
  // Keep the checked-in SDK until the installed package supports per-account IndexedDB.
  const sdk = env?.sdk || (require('tinode-sdk').IndexedDBAdapter?.prototype.forAccount && 'node_modules/tinode-sdk');
  const mode = argv.mode === 'production' ? 'prod' : 'dev';
  const maxAssetSize = mode === 'prod' ? 360000 : 1512000;
  return {
    target: ['web', 'es2020'],
    entry: {
      index: path.resolve(__dirname, 'src/index.js'),
    },
    resolve: {
      alias: {
        'react-intl$': path.resolve(__dirname, 'src/lib/react-intl-compat.js'),
        'react-intl-original$': path.resolve(__dirname, 'node_modules/react-intl'),
      },
    },
    devtool: 'source-map',
    module: {
      rules: [
        {
          test: /\.jsx?$/,
          use: [
            {
              loader: 'babel-loader',
              options: {
                envName: mode === 'prod' ? 'production' : 'development',
              },
            },
          ],
          exclude: /node_modules/,
        },
      ],
    },
    output: {
      path: path.resolve(__dirname, 'umd'),
      filename: `[name].${mode}.js`,
      publicPath: '/umd/',
      module: true
    },
    experiments: {
      outputModule: true,
    },
    optimization: {
      runtimeChunk: 'single',
      minimize: (mode === 'prod'),
      minimizer: ['...']
    },
    performance: {
      maxEntrypointSize: maxAssetSize,
      maxAssetSize: maxAssetSize,
      assetFilter: function(assetFilename) {
        // Exclude all sourcemaps
        if (/\.map$/.test(assetFilename)) {
          return false;
        }
        return true;
      },
    },
    plugins: sdk ? [
      new CopyPlugin({
        patterns: [
          { from: `${sdk}/umd/tinode.${mode}.js`, to: `tinode.${mode}.js`, info: {minimized: true} },
          { from: `${sdk}/umd/tinode.${mode}.js.map`, to: `tinode.${mode}.js.map` },
        ],
      }),
    ] : [],
    externalsType: 'module',
    externals: {
      'livekit-client': 'var LivekitClient',
      'qrcodejs': 'var QRCode',
      'react': 'react',
      'react/jsx-runtime': 'react/jsx-runtime',
      'react/jsx-dev-runtime': 'react/jsx-dev-runtime',
      'react-dom/client': 'react-dom/client',
      'react-intl-original': 'react-intl-original',
      'tinode-sdk': 'var tinode',
    },
  };
}
