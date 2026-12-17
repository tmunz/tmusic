const { merge } = require('webpack-merge');
const common = require('./webpack.common.js');

module.exports = (env) => {
  const config = env.env === "production" ? require('./webpack.prod.js') : require('./webpack.dev.js');
  // the production settings depend on what is built (site or extension), so they come as a function
  return merge(common(env), typeof config === 'function' ? config(env) : config);
};
