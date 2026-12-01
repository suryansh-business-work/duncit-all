/**
 * Staff-only plain fields. A tool that returned a User failed for every member:
 * the fields staff alone may read are non-null, so their refusal emptied the
 * whole answer — after the write had run. They are now asked for only when the
 * caller may read them.
 */
import { print } from 'graphql';
import { resolvers, typeDefsByModule } from '@modules/index';
import { getCatalog, registerCatalogSource } from '../../catalog/catalog';
import { readsStaffFields, STAFF_FIELDS, staffFieldDirective } from '../../catalog/staff-fields';
import type { GraphQLTool } from '../../tools/tool.types';

registerCatalogSource({ typeDefsByModule, resolvers });
const tool = (name: string) => getCatalog().byName.get(name) as GraphQLTool;

describe('tools that return a User', () => {
  it.each(['account_me', 'account_update_my_profile'])('%s asks for the staff fields only when switched on, and is off by default', (name) => {
    const document = print(tool(name).document);
    expect(tool(name).staffFields).toBe(true);
    expect(document).toContain('$mcp_staff_fields: Boolean! = false');
    for (const field of ['data_issues', 'platforms_used', 'last_activity_at']) {
      expect(document).toContain(`${field} @include(if: $mcp_staff_fields)`);
    }
    expect(document).toMatch(/\n\s+phone_number\n/);
  });

  it('keeps its own arguments beside the switch', () => {
    expect(print(tool('account_update_my_profile').document)).toContain('($input: UpdateMyProfileInput!, $mcp_staff_fields: Boolean! = false)');
    expect(tool('account_update_my_profile').argNames).toEqual(['input']);
  });

  it('leaves every other tool as it was', () => {
    expect(tool('finance_my_wallet').staffFields).toBeUndefined();
    expect(print(tool('finance_my_wallet').document)).not.toContain('mcp_staff_fields');
  });
});

describe('who reads them', () => {
  it('is the user directory’s own roles', () => {
    expect(readsStaffFields({ id: 'u', roles: ['SUPPORT_USER'] })).toBe(true);
    expect(readsStaffFields({ id: 'u', roles: ['SUPER_ADMIN'] })).toBe(true);
    expect(readsStaffFields({ id: 'u', roles: ['USER', 'HOST'] })).toBe(false);
  });

  it('marks exactly the listed fields', () => {
    expect(staffFieldDirective('User', 'platforms_used')).toBe(' @include(if: $mcp_staff_fields)');
    expect(staffFieldDirective('User', 'username')).toBe('');
    expect(staffFieldDirective('Pod', 'platforms_used')).toBe('');
  });
});

describe('a role-guarded field added to an object type', () => {
  /** Every plain field of an object type whose own resolver demands a role. */
  const guarded = resolvers.flatMap((map) =>
    Object.entries(map as Record<string, Record<string, unknown>>)
      .filter(([type]) => type !== 'Query' && type !== 'Mutation' && type !== 'Subscription')
      .flatMap(([type, fields]) =>
        Object.entries(fields ?? {})
          .filter(([, resolver]) => typeof resolver === 'function' && /requireRole\)?\(/.test(String(resolver)))
          .map(([field]) => `${type}.${field}`)
      )
  );
  const leaves = guarded.filter((name) => {
    const [type, field] = name.split('.');
    const named = getCatalog().schema.getType(type) as unknown as { getFields(): Record<string, { type: unknown }> } | undefined;
    const returns = String(named?.getFields?.()[field]?.type ?? '').replace(/[[\]!]/g, '');
    const returned = getCatalog().schema.getType(returns) as { getFields?: unknown } | undefined;
    return Boolean(returned) && !returned?.getFields;
  });

  it('is found by this check at all', () => {
    expect(leaves).toEqual(expect.arrayContaining(['User.data_issues', 'User.platforms_used']));
  });

  it('is listed in STAFF_FIELDS, or it fails every member’s tool that returns the type', () => {
    expect(leaves.filter((name) => !STAFF_FIELDS.has(name))).toEqual([]);
  });

  it('is still a field of the API', () => {
    for (const name of STAFF_FIELDS) {
      const [type, field] = name.split('.');
      const named = getCatalog().schema.getType(type) as unknown as { getFields(): Record<string, unknown> };
      expect(Object.keys(named.getFields())).toContain(field);
    }
  });
});
