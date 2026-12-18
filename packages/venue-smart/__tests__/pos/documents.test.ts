import { describe, expect, it } from 'vitest';
import { validate, type DocumentNode } from 'graphql';
import * as posReads from '../../src/pos/pos.documents';
import * as posWrites from '../../src/pos/pos.mutations';
import * as board from '../../src/kitchen/board.documents';
import * as settings from '../../src/pos-settings/settings.documents';
import { operationOf, variablesOf } from './gql-contract';
import { serverSchema } from './schema-mock';

const isDocument = (value: unknown): value is DocumentNode => typeof value === 'object' && value !== null && (value as { kind?: unknown }).kind === 'Document';
/** A shared fragment is checked inside every operation that spreads it. */
const isOperation = (doc: DocumentNode) => doc.definitions.some((def) => def.kind === 'OperationDefinition');
const documentsOf = (mod: Record<string, unknown>) => Object.entries(mod).filter((entry): entry is [string, DocumentNode] => isDocument(entry[1]) && isOperation(entry[1]));

const ALL = [...documentsOf(posReads), ...documentsOf(posWrites), ...documentsOf(board), ...documentsOf(settings)];

describe('Venue Smart web POS operations', () => {
  it('covers every read and write the three pages send', () => {
    expect(ALL.map(([, doc]) => operationOf(doc).name).sort()).toEqual(
      [
        'WebKitchenBoard',
        'WebKitchenSetKotStatus',
        'WebPosApproveRefund',
        'WebPosCard',
        'WebPosCash',
        'WebPosCheckUpi',
        'WebPosCloseShift',
        'WebPosCreateOrder',
        'WebPosCurrency',
        'WebPosDiscount',
        'WebPosEvents',
        'WebPosHold',
        'WebPosMenu',
        'WebPosMerge',
        'WebPosMoveTable',
        'WebPosOpenShift',
        'WebPosOrder',
        'WebPosOrders',
        'WebPosRegisters',
        'WebPosRejectRefund',
        'WebPosRemoveStaff',
        'WebPosReprintKot',
        'WebPosRequestRefund',
        'WebPosResume',
        'WebPosSaveRegister',
        'WebPosSaveStaff',
        'WebPosSendKot',
        'WebPosSetStaffPin',
        'WebPosShift',
        'WebPosShifts',
        'WebPosStaff',
        'WebPosStartUpi',
        'WebPosTables',
        'WebPosTodaySummary',
        'WebPosUpdateLines',
        'WebPosVoid',
      ].sort(),
    );
  });

  it.each(ALL)('%s is valid against the server schema', (_name, doc) => {
    const schema = serverSchema();
    expect(schema).toBeTruthy();
    if (!schema) return;
    expect(validate(schema, doc).map((err) => err.message)).toEqual([]);
  });

  it('never sends a device session: these are the owner calls', () => {
    for (const [, doc] of ALL) expect(Object.keys(variablesOf(doc))).not.toContain('deviceSession');
  });

});
