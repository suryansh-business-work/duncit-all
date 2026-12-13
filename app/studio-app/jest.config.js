/** @type {import('jest').Config} */
const MEMBER = '<rootDir>/../mobile-app';

module.exports = {
  preset: 'jest-expo',
  // The member app's native-module mocks first, so the screens this app imports
  // from it mount exactly as they do in the member app's own suite.
  setupFilesAfterEnv: [`${MEMBER}/jest.setup.js`, '<rootDir>/jest.setup.js'],
  testPathIgnorePatterns: ['/node_modules/', '/android/', '/ios/'],
  // A member file walks up from ../mobile-app/ for its packages, which finds
  // nothing in CI (only this app is installed): fall back to this app's.
  modulePaths: ['<rootDir>/node_modules'],
  transformIgnorePatterns: [
    'node_modules/(?!((jest-)?react-native|@react-native(-community)?|expo(nent)?|@expo(nent)?/.*|@expo-google-fonts/.*|react-navigation|@react-navigation/.*|@unimodules/.*|unimodules|sentry-expo|native-base|react-native-svg|react-native-reanimated|react-native-worklets|tamagui|@tamagui/.*|moti|rn-tourguide|@floating-ui/react-native|react-native-gifted-charts|gifted-charts-core))',
  ],
  moduleNameMapper: {
    '^@/generated/(.*)$': '<rootDir>/src/generated/$1',
    // Member modules a studio app answers with its own (metro.config.js OVERRIDES).
    '^@/components/AppHeader$': '<rootDir>/src/overrides/AppHeader.tsx',
    '^@/hooks/useTranslation$': '<rootDir>/src/overrides/useTranslation.ts',
    '^@/components/AuthBackground$': '<rootDir>/src/login/index.ts',
    '^@/(.*)$': `${MEMBER}/src/$1`,
    '^@studio/(.*)$': '<rootDir>/src/$1',
    '^@babel/runtime/(.*)$': '<rootDir>/node_modules/@babel/runtime/$1',
    '^date-fns$': '<rootDir>/node_modules/date-fns/index.cjs',
    '^date-fns/([^.]+)$': '<rootDir>/node_modules/date-fns/$1.cjs',
    '^date-fns-tz$': '<rootDir>/node_modules/date-fns-tz/dist/cjs/index.js',
    '^@duncit/utils$': '<rootDir>/../../packages/utils/src/index.ts',
    '^@duncit/datetime$': '<rootDir>/../../packages/datetime/src/index.ts',
    '^@duncit/forms/schemas$': '<rootDir>/../../packages/forms/src/schemas/index.ts',
  },
  collectCoverageFrom: [
    'src/**/*.{ts,tsx}',
    'index.js',
    'app.config.js',
    'variants.js',
    'plugins/*.js',
    '!src/**/*.d.ts',
    // Codegen output — not hand-written, validated by the compiler.
    '!src/generated/**',
  ],
  coverageThreshold: {
    global: { branches: 100, functions: 100, lines: 100, statements: 100 },
  },
};
