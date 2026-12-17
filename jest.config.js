const esModules = ['three', '@react-three/postprocessing', 'postprocessing', 'maath', 'n8ao'].join('|');

module.exports = {
  testEnvironment: 'jsdom',
  setupFilesAfterEnv: ['<rootDir>/jest.setup.js'],
  roots: ['./src'],
  testRegex: 'spec\\.(j|t)sx?$',
  collectCoverage: true,
  collectCoverageFrom: [
    '**/*.{ts,tsx}',
    '!**/node_modules/**',
    '!**/vendor/**'
  ],
  coverageReporters: ['text-summary'],
  // Some packages only ship ES modules, which Jest cannot load as they are: compile them.
  transform: {
    [`/node_modules/(${esModules})/.+\\.m?js$`]: [
      'babel-jest',
      { babelrc: false, configFile: false, presets: [['@babel/preset-env', { targets: { node: 'current' } }]] },
    ],
    '\\.[jt]sx?$': 'babel-jest',
  },
  transformIgnorePatterns: [`/node_modules/(?!(${esModules})/)`],
  moduleNameMapper: {
    '\\.(css|styl)$': '<rootDir>/__mocks__/styleMock.js',
    '\\.(jpg|jpeg|png|gif|svg|webp|ico|webmanifest|glb|gltf)$': '<rootDir>/__mocks__/fileMock.js',
  },
};
