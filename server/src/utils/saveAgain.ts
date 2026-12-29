import { createRequire } from 'node:module';
import type { ClientSession, Document } from 'mongoose';

interface Symbols {
  sessionNewDocuments: symbol;
  arrayAtomicsSymbol: symbol;
}
// Mongoose notes on a session what each document was before it was saved in it, and how its lists had changed.
const { sessionNewDocuments, arrayAtomicsSymbol } = createRequire(__filename)('mongoose/lib/helpers/symbols') as Symbols;

/** What Mongoose notes of a document just before it saves it in a transaction. */
interface Before {
  isNew?: true;
  versionKey?: number;
  modifiedPaths: Set<string>;
  atomics: Map<string, unknown>;
}
type Noted = Map<Document, Before>;
interface Inside {
  $isNew: boolean;
  $__setValue(path: string, value: unknown): void;
  $__getValue(path: string): unknown;
  $__: { activePaths: { modify(path: string): void } };
}

const notedOn = (session: ClientSession) => session as unknown as Record<symbol, Noted | undefined>;

/** Put a document back to what it was before the save that was undone, so that saving it again writes the same. */
function putBack(doc: Document, before: Before): void {
  const inside = doc as unknown as Inside;
  inside.$isNew = before.isNew === true;
  inside.$__setValue('__v', before.versionKey);
  for (const path of before.modifiedPaths) inside.$__.activePaths.modify(path);
  for (const [path, changes] of before.atomics) {
    (inside.$__getValue(path) as Record<symbol, unknown>)[arrayAtomicsSymbol] = changes;
  }
}

/**
 * Save one document in a transaction that may be run more than once. Mongoose
 * takes a document for saved as soon as MongoDB has answered; when the
 * transaction is undone after that, it would write nothing the second time.
 */
export function savedAgain(doc: Document, save: (session: ClientSession) => Promise<unknown>): { attempt: (session: ClientSession) => Promise<void>; undone: () => void } {
  const noted: Noted = new Map();
  const undone = () => {
    noted.forEach((before, one) => putBack(one, before));
    noted.clear();
  };
  const attempt = async (session: ClientSession) => {
    undone();
    notedOn(session)[sessionNewDocuments] = noted;
    try {
      await save(session);
    } finally {
      notedOn(session)[sessionNewDocuments] = undefined;
      doc.$session(null);
    }
  };
  return { attempt, undone };
}
