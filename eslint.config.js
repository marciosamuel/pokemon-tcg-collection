// https://docs.expo.dev/guides/using-eslint/
const { defineConfig } = require('eslint/config');
const expoConfig = require('eslint-config-expo/flat');

module.exports = defineConfig([
  expoConfig,
  {
    ignores: ['dist/*', 'android/*', 'ios/*', '.expo/*'],
  },
  {
    rules: {
      // Screen text goes into <Text>, where quotes need no HTML entity.
      'react/no-unescaped-entities': 'off',
      // What the React Compiler asks of the code. These stay warnings until the screens are split
      // (docs/adr/0013) and the compiler is turned on (docs/adr/0016); then they become errors.
      'react-hooks/set-state-in-effect': 'warn',
      'react-hooks/refs': 'warn',
      'react-hooks/static-components': 'warn',
      'react-hooks/purity': 'warn',
      'react-hooks/immutability': 'warn',
      'react-hooks/use-memo': 'warn',
    },
  },
  {
    // Node scripts: tests of the logic, the browser check and the icon maker.
    files: ['scripts/**'],
    languageOptions: { globals: { process: 'readonly', console: 'readonly', __dirname: 'readonly', Buffer: 'readonly' } },
  },
]);
