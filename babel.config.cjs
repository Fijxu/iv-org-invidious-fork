// babel.config.js
module.exports = {
  plugins: [
    '@babel/plugin-transform-private-methods',
    ['@babel/plugin-transform-class-properties', { loose: false }],
    '@babel/plugin-transform-private-property-in-object',
  ],
};
