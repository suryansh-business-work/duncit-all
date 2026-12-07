import type { CodegenConfig } from '@graphql-codegen/cli';

/**
 * Typed GraphQL operations for Venue Studio. The app runs the member app's
 * screens, so their operations are generated here too — into THIS app's
 * src/generated, which `@/generated/*` points at (metro, jest, tsconfig).
 * Same preset and options as the member app, so the two outputs agree.
 */
const config: CodegenConfig = {
  overwrite: true,
  schema: '.codegen/server-schema.graphql',
  ignoreNoDocuments: true,
  generates: {
    './src/generated/graphql/': {
      documents: [
        './src/**/*.{ts,tsx}',
        '../mobile-app/src/**/*.{ts,tsx}',
        '!./src/generated/**',
        '!../mobile-app/src/generated/**',
      ],
      preset: 'client',
      presetConfig: { gqlTagName: 'gql', fragmentMasking: false },
      config: { enumType: 'native' },
    },
  },
};

export default config;
