// https://docs.expo.dev/guides/using-eslint/
const { defineConfig } = require('eslint/config');
const expoConfig = require('eslint-config-expo/flat');

module.exports = defineConfig([
  expoConfig,
  {
    // Build output and generated files (CNG native projects, Expo types).
    ignores: ['dist/*', '.expo/*', 'expo-env.d.ts', 'android/*', 'ios/*'],
  },
  {
    // Jest mock factories run before imports are available, so they must use
    // require(). They also define throwaway inline components; a display name
    // adds nothing there and would only clutter the mocks.
    files: ['__tests__/**'],
    rules: {
      '@typescript-eslint/no-require-imports': 'off',
      'react/display-name': 'off',
    },
  },
]);
