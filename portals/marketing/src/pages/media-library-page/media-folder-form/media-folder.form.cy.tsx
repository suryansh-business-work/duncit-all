import { describe, expect, it } from 'vitest';
import { renderHook } from '@testing-library/react';
import { useTranslation } from '@duncit/app-settings';
import { blankMediaFolderValues, mediaFolderSchema, mediaFolderValuesOf, toCreateFolderInput, toUpdateFolderInput } from './media-folder.form';

const translator = () => renderHook(() => useTranslation()).result.current.t;
const messages = (result: { success: boolean; error?: { issues: Array<{ path: PropertyKey[]; message: string }> } }) =>
  result.success ? [] : (result.error?.issues ?? []).map((issue) => `${issue.path.join('.')}: ${issue.message}`);

const library = { name: 'Diwali 2026', source: 'LIBRARY' as const, storage: 'VPS' as const, drive_url: '' };
const drive = { name: 'Shoot', source: 'DRIVE' as const, storage: 'AUTO' as const, drive_url: 'https://drive.google.com/drive/folders/abc' };

describe('media folder form', () => {
  it('starts as a library folder that keeps files wherever fits', () => {
    expect(blankMediaFolderValues()).toEqual({ name: '', source: 'LIBRARY', storage: 'AUTO', drive_url: '' });
  });

  it('takes a library folder with a store, and a Drive folder with its link', () => {
    const schema = mediaFolderSchema(translator());
    expect(schema.safeParse(library).success).toBe(true);
    expect(schema.safeParse(drive).success).toBe(true);
    expect(schema.safeParse({ ...library, name: 'n'.repeat(60) }).success).toBe(true);
  });

  it('asks for a name under 61 characters without a slash', () => {
    const schema = mediaFolderSchema(translator());
    expect(messages(schema.safeParse({ ...library, name: '  ' }))).toEqual(['name: Give the folder a name.']);
    expect(messages(schema.safeParse({ ...library, name: 'n'.repeat(61) }))).toEqual(['name: Keep the name under 60 characters.']);
    expect(messages(schema.safeParse({ ...library, name: 'Diwali/2026' }))).toEqual(['name: A folder name cannot have a slash in it.']);
  });

  it('refuses an unknown kind or store', () => {
    const schema = mediaFolderSchema(translator());
    expect(messages(schema.safeParse({ ...library, source: 'S3' }))).toEqual(['source: Say what the folder is.']);
    expect(messages(schema.safeParse({ ...library, storage: 'S3' }))).toEqual(['storage: Say where to keep the file.']);
  });

  it('asks a new Drive folder for its link, but lets a changed one keep its link', () => {
    expect(messages(mediaFolderSchema(translator()).safeParse({ ...drive, drive_url: '  ' }))).toEqual(['drive_url: Paste the Google Drive folder link.']);
    expect(mediaFolderSchema(translator(), 'edit').safeParse({ ...drive, drive_url: '' }).success).toBe(true);
  });

  it('works without a translator, on the shipped copy', () => {
    expect(messages(mediaFolderSchema().safeParse({ ...library, name: '' }))).toEqual(['name: Give the folder a name.']);
  });

  it('starts a change from the folder as it is, with the Drive link empty to keep it', () => {
    expect(mediaFolderValuesOf({ name: 'Shoot', source: 'DRIVE', storage: 'AUTO' })).toEqual({ name: 'Shoot', source: 'DRIVE', storage: 'AUTO', drive_url: '' });
  });

  it('sends only the fields each kind of folder uses, trimmed', () => {
    expect(toCreateFolderInput({ ...library, name: ' Diwali ' }, 'f1')).toEqual({ name: 'Diwali', source: 'LIBRARY', parent_id: 'f1', storage: 'VPS' });
    expect(toCreateFolderInput({ ...drive, drive_url: ' https://drive.google.com/drive/folders/abc ' }, null)).toEqual({
      name: 'Shoot',
      source: 'DRIVE',
      parent_id: null,
      drive_url: 'https://drive.google.com/drive/folders/abc',
    });
    expect(toUpdateFolderInput(library)).toEqual({ name: 'Diwali 2026', storage: 'VPS' });
    expect(toUpdateFolderInput(drive)).toEqual({ name: 'Shoot', drive_url: 'https://drive.google.com/drive/folders/abc' });
    expect(toUpdateFolderInput({ ...drive, drive_url: '  ' })).toEqual({ name: 'Shoot', drive_url: null });
  });
});
