import { E2E_FLOW_CATALOGUE } from '../../catalogue';
import { E2E_FLOW_SPEC_LINKS } from '../../catalogue/spec-links';

/**
 * The flow catalogue the server seeds into Tests > Flows: every entry must read
 * as a test script somebody can follow, and every spec link must land on a flow
 * that exists — a flow renamed on one side only loses its run counts.
 */

const flowNames = E2E_FLOW_CATALOGUE.map((flow) => flow.name);
const flow = (name: string) => E2E_FLOW_CATALOGUE.find((each) => each.name === name);

describe('the E2E flow catalogue', () => {
  it('holds each flow once, with a description and at least one sub flow', () => {
    const keys = flowNames.map((name) => name.trim().toLowerCase());
    expect(new Set(keys).size).toBe(keys.length);
    expect(E2E_FLOW_CATALOGUE.filter((each) => !each.description.trim() || each.sub_flows.length === 0).map((each) => each.name)).toEqual([]);
  });

  it('gives every step something to do and something to see', () => {
    const blank = E2E_FLOW_CATALOGUE.flatMap((each) =>
      each.sub_flows
        .filter((sub) => sub.steps.length === 0 || sub.steps.some(([action, expected]) => !action.trim() || !expected.trim()))
        .map((sub) => `${each.name} › ${sub.name}`)
    );
    expect(blank).toEqual([]);
  });

  it('links specs only to flows it holds', () => {
    const known = new Set(flowNames);
    expect(Object.keys(E2E_FLOW_SPEC_LINKS).filter((name) => !known.has(name))).toEqual([]);
  });

  it('documents Move leads under the CRM, for its staff only', () => {
    const moveLeads = flow('CRM: Move leads');
    expect(moveLeads?.sub_flows.map((sub) => sub.name)).toEqual([
      'Pick the types and the leads',
      'Move leads and read the outcome',
      'Refused to everyone but CRM staff',
    ]);
    expect(moveLeads?.description).toContain('SUPER_ADMIN and CRM_MANAGER only');
    expect(flowNames.filter((name) => name.startsWith('Marketing:') && /move leads/i.test(name))).toEqual([]);
  });
});
