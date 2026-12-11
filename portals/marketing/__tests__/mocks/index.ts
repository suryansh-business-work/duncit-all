/**
 * Central barrel for the marketing-portal test mocks. Every spec imports its
 * typed factories + Apollo `MockedResponse` builders from here (or a specific
 * `../mocks/<domain>.mock` file) — never inline. Factories are typed against
 * the generated `@duncit/gql-types` schema (or the app-level row projections)
 * and carry `__typename`, so the `MockedProvider` cache behaves like production
 * without `addTypename`.
 */
export * from './ads.mock';
export * from './app-popups.mock';
export * from './audience.mock';
export * from './crm-audience.mock';
export * from './campaigns.mock';
export * from './notifications.mock';
export * from './mjml.mock';
export * from './short-links.mock';
export * from './dashboard.mock';
export * from './status.mock';
export * from './external-links.mock';
export * from './social.mock';
export * from './runs.mock';
export * from './agents.mock';
export * from './outreach.mock';
export * from './inbox.mock';
export * from './comments.mock';
export * from './dm.mock';
export * from './dm-automation.mock';
export * from './followers.mock';
export * from './chats.mock';
export * from './analytics.mock';
export * from './podPromo.mock';
export * from './auto-reply.mock';
export * from './profile-links.mock';
