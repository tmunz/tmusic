const path = require('path');
const webpack = require('webpack');
const HtmlWebpackPlugin = require('html-webpack-plugin');
const { CleanWebpackPlugin } = require('clean-webpack-plugin');
const CopyWebpackPlugin = require('copy-webpack-plugin');
const pkg = require('../package.json');

module.exports = (env) => {
  const isExtension = env.extension === 'true';
  
  return {
  entry: isExtension ? {
    extension: path.resolve(__dirname, '..', './src/extension.ts'),
    app: path.resolve(__dirname, '..', './src/index.tsx'),
  } : {
    app: path.resolve(__dirname, '..', './src/index.tsx'),
  },
  module: {
    rules: [{
      test: /\.(j|t)sx?$/,
      exclude: /node_modules/,
      loader: 'babel-loader',
      // Babel compiles JSX for development unless it is told otherwise, and React's production build
      // cannot run that: tell it which of the two is being built.
      options: {
        envName: env.env === 'production' ? 'production' : 'development',
      },
    }, {
      test: /\.(ttf|eot|svg|otf)(\?v=[0-9]\.[0-9]\.[0-9])?$/,
      type: 'asset/resource',
    }, {
      test: /\.glb$|\.cube$/,
      type: 'asset/resource',
    }, {
      test: /\.jpe?g$|\.gif$|\.png$/i,
      type: 'asset/resource',
    }, {
      test: /\.css$/,
      use: [
        'style-loader',
        'css-loader',
        {
          loader: 'postcss-loader',
          options: {
            postcssOptions: {
              plugins: [
                [
                  'autoprefixer',
                  {
                    // Options
                  },
                ],
              ],
            },
          },
        },
      ],
    }
    ]
  },
  plugins: [
    new CleanWebpackPlugin(),
    new CopyWebpackPlugin({
      patterns: [
        { 
          from: path.resolve(__dirname, '..', './public/'),
        }
      ]
    }),
    new HtmlWebpackPlugin({
      template: path.resolve(__dirname, '..', './template/index.html'),
      filename: 'index.html',
      chunks: ['app']
    }),
    new webpack.DefinePlugin({
      "process.env": {
        "APP_VERSION": JSON.stringify(pkg.version),
        "MODE": JSON.stringify(env.env),
        "PUBLIC_PATH": JSON.stringify(env.env === "production" && !isExtension ? '/tmusic/' : '/'),
        "IS_EXTENSION": JSON.stringify(isExtension),
      }
    }),
  ],
  resolve: {
    extensions: ['.js', '.ts', '.tsx']
  },
  };
};
