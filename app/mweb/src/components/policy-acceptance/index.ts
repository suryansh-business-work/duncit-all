export { default as PolicyBodyDialog } from './PolicyBodyDialog';
export { useSignupPolicies, type SignupPolicy } from './useSignupPolicies';

/*
  Which app the acceptance was given in. Both signup doors stamp the same value,
  so an auditor reading the Legal log can tell a phone browser from the native
  app without inferring it from a user agent nobody stored.
*/
export const ACCEPTANCE_SURFACE = 'MWEB';
