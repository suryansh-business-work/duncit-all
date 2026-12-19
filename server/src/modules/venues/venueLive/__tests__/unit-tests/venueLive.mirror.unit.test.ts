/**
 * The apps talk to the live view's socket through @duncit/utils' copy of its
 * event names and limits. This pins that copy to the server's, and the GraphQL
 * enum to both.
 */
import { parse, type EnumTypeDefinitionNode } from 'graphql';
import * as client from '../../../../../../../packages/utils/src/venue-live';
import * as server from '../../venueLive.constants';
import { venueLiveTypeDefs } from '../../venueLive.schema';

describe('the @duncit/utils mirror of the live view', () => {
  it('has the same namespace, events and limits', () => {
    expect(client.VENUE_LIVE_NAMESPACE).toBe(server.VENUE_LIVE_NAMESPACE);
    expect(client.VENUE_LIVE_EVENT).toEqual(server.VENUE_LIVE_EVENT);
    expect(client.VENUE_LIVE_LIMITS).toEqual(server.VENUE_LIVE_LIMITS);
  });

  it('has words for every mode the server stores, and no other', () => {
    expect(Object.keys(client.VENUE_LIVE_MODE_COPY)).toEqual([...server.VENUE_LIVE_MODES]);
    expect(Object.keys(server.VENUE_LIVE_MODE_NAMES)).toEqual([...server.VENUE_LIVE_MODES]);
  });

  it('offers the same modes in GraphQL', () => {
    const modes = parse(venueLiveTypeDefs).definitions.find(
      (node): node is EnumTypeDefinitionNode => node.kind === 'EnumTypeDefinition' && node.name.value === 'VenueLiveMode'
    );
    expect(modes?.values?.map((value) => value.name.value)).toEqual([...server.VENUE_LIVE_MODES]);
  });
});
