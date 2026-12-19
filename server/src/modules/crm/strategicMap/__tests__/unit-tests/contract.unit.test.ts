jest.mock('@utils/clusterJob', () => ({ startClusterJob: jest.fn() }));

import '../fixtures';
import { Kind, parse, type FieldDefinitionNode, type ObjectTypeExtensionNode } from 'graphql';
import { RECORD_TYPES } from '@modules/crm/strategic/strategic.constants';
import { startClusterJob } from '@utils/clusterJob';
import { CENTRE_GROUPS, CENTRE_SOURCES, MAP_STATUSES, NEARBY_TYPES } from '../../strategicMap.constants';
import { strategicMapResolvers } from '../../strategicMap.resolver';
import { startStrategicMapScheduler } from '../../strategicMap.scheduler';
import { strategicMapTypeDefs } from '../../strategicMap.schema';
import * as settings from '../../strategicMap.settings';

const document = parse(strategicMapTypeDefs);
const sorted = (values: readonly string[]) => [...values].sort((a, b) => a.localeCompare(b));
const fieldsOf = (root: 'Query' | 'Mutation'): string[] =>
  document.definitions
    .filter((node): node is ObjectTypeExtensionNode => node.kind === Kind.OBJECT_TYPE_EXTENSION && node.name.value === root)
    .flatMap((node) => (node.fields ?? []).map((field: FieldDefinitionNode) => field.name.value));
const enumOf = (name: string): string[] =>
  document.definitions.flatMap((node) => (node.kind === Kind.ENUM_TYPE_DEFINITION && node.name.value === name ? (node.values ?? []).map((value) => value.name.value) : []));

describe('the nearby GraphQL schema', () => {
  it.each(['Query', 'Mutation'] as const)('has a resolver for every %s field, and no resolver without one', (root) => {
    const resolvers = strategicMapResolvers as Record<string, Record<string, unknown>>;
    expect(sorted(Object.keys(resolvers[root]))).toEqual(sorted(fieldsOf(root)));
  });

  it.each([
    ['StrategicNearbyType', NEARBY_TYPES],
    ['StrategicNearbyAnchorType', RECORD_TYPES],
    ['StrategicNearbyStatus', MAP_STATUSES],
    ['StrategicNearbyCentreGroup', CENTRE_GROUPS],
    ['StrategicNearbyCentreSource', CENTRE_SOURCES],
  ])('offers in %s exactly the words the code stores', (name, words) => {
    expect(sorted(enumOf(name))).toEqual(sorted(words));
  });
});

describe('startStrategicMapScheduler', () => {
  it('looks for due lists every minute on one server, and stops again', async () => {
    const stop = jest.fn();
    jest.mocked(startClusterJob).mockReturnValue(stop);
    startStrategicMapScheduler()();
    const [job] = jest.mocked(startClusterJob).mock.calls[0];
    expect(job).toMatchObject({ component: 'strategic-map', operation: 'refresh', intervalMs: 60_000 });
    expect(stop).toHaveBeenCalledTimes(1);
    // The tick runs the real sweep: it gets as far as reading the settings.
    jest.spyOn(jest.requireActual('@modules/platform/settings/featureFlag.gate') as { isFeatureEnabled: () => Promise<boolean> }, 'isFeatureEnabled').mockResolvedValue(true);
    const read = jest.spyOn(settings, 'mapSettings').mockRejectedValue(new Error('settings are away'));
    await expect(job.run()).rejects.toThrow('settings are away');
    expect(read).toHaveBeenCalledTimes(1);
  });
});
