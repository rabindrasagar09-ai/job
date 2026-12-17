module.exports = {
  moduleFileExtensions: ['js', 'json', 'ts'],
  rootDir: '.',
  testRegex: '.*\\.spec\\.ts$',
  transform: {
    '^.+\\.[tj]s$': [
      'ts-jest',
      {
        isolatedModules: true,
      },
    ],
  },
  transformIgnorePatterns: [
  '/node_modules/(?!(htmlparser2|domelementtype|domhandler|domutils|dom-serializer|entities)/)',
],
  testEnvironment: 'node',
};
