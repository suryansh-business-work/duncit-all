/* global jest */
// The member app's jest.setup.js runs first (see jest.config.js). Jest only
// picks up a root __mocks__ folder next to the project's own node_modules, so
// the member app's manual mock for rn-tourguide is wired in by hand here.
jest.mock('rn-tourguide', () => jest.requireActual('../mobile-app/__mocks__/rn-tourguide'));
