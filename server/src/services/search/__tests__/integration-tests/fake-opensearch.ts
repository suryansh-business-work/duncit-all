type Doc = { version: number; doc: Record<string, unknown> };

/**
 * An OpenSearch small enough to hold in memory: concrete indexes, aliases,
 * external versions and refusals. What real matching does is tested on a real
 * node (cluster-tests); this is for what the server does around it.
 */
export function fakeOpenSearch() {
  const indexes = new Map<string, Map<string, Doc>>();
  const aliases = new Map<string, string>();
  /** Status OpenSearch gives a record's write, by id. */
  const refusals = new Map<string, number>();
  const at = (name: string) => indexes.get(aliases.get(name) ?? name) ?? new Map<string, Doc>();

  const write = (kind: string, target: { _index: string; _id: string; version: number }, doc?: Record<string, unknown>) => {
    const refused = refusals.get(target._id);
    if (refused) return { _id: target._id, status: refused, ...(refused === 400 ? { error: { type: 'mapper_parsing_exception', reason: 'bad' } } : {}) };
    const index = at(target._index);
    const stored = index.get(target._id);
    if (stored && stored.version > target.version) return { _id: target._id, status: 409 };
    if (kind === 'delete') return { _id: target._id, status: index.delete(target._id) ? 200 : 404 };
    index.set(target._id, { version: target.version, doc: doc ?? {} });
    return { _id: target._id, status: 201 };
  };

  const client = {
    bulk: jest.fn(async ({ body }: { body: Record<string, never>[] }) => {
      const items: unknown[] = [];
      for (let i = 0; i < body.length; i += 1) {
        const kind = Object.keys(body[i])[0];
        const target = body[i][kind] as { _index: string; _id: string; version: number };
        if (kind === 'index') i += 1;
        items.push({ [kind]: write(kind, target, body[i]) });
      }
      return { body: { items } };
    }),
    count: jest.fn(async ({ index }: { index: string }) => ({ body: { count: at(index).size } })),
    search: jest.fn(async ({ index, body }: { index: string; body: { query: unknown } }) => {
      const wanted = /"value":"\*(.*?)\*"/.exec(JSON.stringify(body.query))?.[1]?.toLowerCase() ?? '\u0000';
      const found = [...at(index)].filter(([, { doc }]) => JSON.stringify(doc).toLowerCase().includes(wanted));
      return { body: { hits: { hits: found.map(([id]) => ({ fields: { id: [id] } })) } } };
    }),
    indices: {
      create: jest.fn(async ({ index }: { index: string }) => void indexes.set(index, new Map())),
      delete: jest.fn(async ({ index }: { index: string }) => void indexes.delete(index)),
      refresh: jest.fn(async () => undefined),
      updateAliases: jest.fn(async ({ body }: { body: { actions: { add?: { index: string; alias: string } }[] } }) => {
        for (const { add } of body.actions) if (add) aliases.set(add.alias, add.index);
      }),
    },
    cluster: { health: jest.fn(async () => ({ body: { status: 'green' } })) },
    cat: {
      nodes: jest.fn(async () => ({ body: [{ version: '3.10.1', 'heap.percent': '41', 'disk.used_percent': '35.4', 'disk.avail': '1000' }] })),
      indices: jest.fn(async () => ({ body: [...indexes].map(([index, docs]) => ({ index, 'docs.count': String(docs.size), 'store.size': '2048' })) })),
    },
  };
  return { client, indexes, aliases, refusals, at };
}
