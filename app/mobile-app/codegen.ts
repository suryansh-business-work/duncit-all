import type { CodegenConfig } from '@graphql-codegen/cli';

/**
 * Mobile GraphQL Code Generator. Mirrors the mWeb/admin `client` preset so
 * operations are fully typed (rule 13). The schema is read directly from the
 * server's GraphQL type definitions — the same source the server generates
 * from — keeping the contract in lock-step without a running server.
 */
const config: CodegenConfig = {
  overwrite: true,
  // The server's schema as plain SDL, resolved by
  // `scripts/verify-gql-schema.mjs --emit` (the `codegen` script runs it
  // first): the type definitions interpolate shared field blocks, which the
  // codegen file loader cannot read as text.
  schema: '.codegen/server-schema.graphql',
  ignoreNoDocuments: true,
  generates: {
    './src/generated/graphql/': {
      documents: ['./src/**/*.{ts,tsx}', '!./src/generated/**'],
      preset: 'client',
      presetConfig: {
        gqlTagName: 'gql',
        // A shared selection is a plain fragment spread, typed inline into each
        // operation's result — no useFragment unmasking at every read.
        fragmentMasking: false,
      },
      // TypeScript enums, as client-preset 4 made them: the app reads values
      // like AdMediaType.Image at runtime. Preset 6+ defaults to type-only
      // string unions, which have no runtime object.
      config: { enumType: 'native' },
    },
  },
};

export default config;
