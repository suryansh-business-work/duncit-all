import { describe, expect, it } from 'vitest';
import { idDocumentProblem, idDocumentsOf, patchIdDocument, toggleIdDocument, toIdDocumentsInput, type IdDocumentValue } from './idDocuments';

const voter: IdDocumentValue = { kind: 'VOTER_ID', number: 'ABC1234567', image_url: '' };

describe('idDocumentProblem', () => {
  it('passes each document whose number fits, as printed', () => {
    expect(idDocumentProblem({ kind: 'DRIVING_LICENCE', number: 'mh-02 2008 0012345' })).toBeNull();
    expect(idDocumentProblem({ kind: 'VOTER_ID', number: 'abc1234567' })).toBeNull();
    expect(idDocumentProblem({ kind: 'PASSPORT', number: 'K1234567' })).toBeNull();
    expect(idDocumentProblem({ kind: 'ELECTRICITY_BILL', number: '0123/456-789' })).toBeNull();
  });

  it('says a blank number is required and a wrong one invalid', () => {
    expect(idDocumentProblem({ kind: 'PASSPORT', number: ' - ' })).toBe('required');
    expect(idDocumentProblem({ kind: 'PASSPORT', number: 'Z1234567' })).toBe('invalid');
  });

  it('calls a number for a kind it does not know invalid', () => {
    expect(idDocumentProblem({ kind: 'RATION_CARD' as never, number: '123456' })).toBe('invalid');
  });
});

describe('toggleIdDocument', () => {
  it('adds a blank document when switched on, after the ones already on', () => {
    expect(toggleIdDocument([voter], 'PASSPORT', true)).toEqual([voter, { kind: 'PASSPORT', number: '', image_url: '' }]);
  });

  it('keeps a document that is already on as it is', () => {
    expect(toggleIdDocument([voter], 'VOTER_ID', true)).toEqual([voter]);
  });

  it('drops a document switched off', () => {
    expect(toggleIdDocument([voter], 'VOTER_ID', false)).toEqual([]);
  });
});

describe('patchIdDocument', () => {
  it('changes only the named document', () => {
    const passport: IdDocumentValue = { kind: 'PASSPORT', number: '', image_url: '' };
    expect(patchIdDocument([voter, passport], 'PASSPORT', { image_url: 'u' })).toEqual([voter, { ...passport, image_url: 'u' }]);
  });
});

describe('idDocumentsOf / toIdDocumentsInput', () => {
  it('reads nothing stored as none, and blanks for nulls', () => {
    expect(idDocumentsOf(null)).toEqual([]);
    expect(idDocumentsOf(undefined)).toEqual([]);
    expect(idDocumentsOf([{ kind: 'PASSPORT', number: null, image_url: null }])).toEqual([{ kind: 'PASSPORT', number: '', image_url: '' }]);
  });

  it('cleans the number and the link for the server', () => {
    expect(toIdDocumentsInput([{ kind: 'VOTER_ID', number: 'abc 123-4567', image_url: ' u ' }])).toEqual([
      { kind: 'VOTER_ID', number: 'ABC1234567', image_url: 'u' },
    ]);
  });
});
