/**
 * What may be sent to make or change a Media Library folder: the same rules
 * for the console form and an MCP client, each refusal naming its field, and a
 * Drive folder needing a link that really names a Drive folder.
 */
import { GraphQLError } from 'graphql';
import { Types } from 'mongoose';
import { parseFolderCreate, parseFolderUpdate } from '../../mediaFolder.input';

const DRIVE_ID = '1AbCdEfGhIjKlMnOp';

const refusal = (run: () => unknown): GraphQLError => {
  try {
    run();
  } catch (error) {
    if (error instanceof GraphQLError) return error;
    throw error;
  }
  throw new Error('expected a refusal');
};

describe('parseFolderCreate', () => {
  it('makes a top-level library folder, AUTO unless a store is named', () => {
    expect(parseFolderCreate({ name: '  Logos ', source: 'LIBRARY' })).toEqual({
      name: 'Logos',
      parent_id: null,
      source: 'LIBRARY',
      storage: 'AUTO',
      drive_folder_id: '',
      drive_url: '',
    });
    expect(parseFolderCreate({ name: 'Clips', source: 'LIBRARY', storage: 'VPS', drive_url: 'ignored' })).toMatchObject({ storage: 'VPS', drive_url: '', drive_folder_id: '' });
  });

  it('files a folder inside another', () => {
    const parent = new Types.ObjectId().toHexString();
    expect(parseFolderCreate({ name: 'Diwali', source: 'LIBRARY', parent_id: parent }).parent_id).toBe(parent);
  });

  it('reads the folder id out of a Drive folder link, or takes the bare id', () => {
    const link = `https://drive.google.com/drive/folders/${DRIVE_ID}?usp=sharing`;
    expect(parseFolderCreate({ name: 'Shoot', source: 'DRIVE', drive_url: ` ${link} ` })).toMatchObject({ source: 'DRIVE', drive_folder_id: DRIVE_ID, drive_url: link });
    expect(parseFolderCreate({ name: 'Shoot', source: 'DRIVE', drive_url: DRIVE_ID }).drive_folder_id).toBe(DRIVE_ID);
  });

  it.each([
    [{ name: '   ' }, 'name: Give the folder a name.'],
    [{ name: 'n'.repeat(61) }, 'name: A folder name is at most 60 characters.'],
    [{ name: 'a/b' }, 'name: A folder name cannot hold a slash.'],
    [{ source: 'S3' }, 'source: Pick LIBRARY or DRIVE.'],
    [{ storage: 'DISK' }, 'storage: Pick AUTO, IMAGEKIT or VPS.'],
    [{ parent_id: 'x' }, 'parent_id: That folder does not exist.'],
    [{ source: 'DRIVE' }, 'drive_url: Give a Google Drive folder link (or its id).'],
    [{ source: 'DRIVE', drive_url: 'https://example.com/folders/1AbCdEfGhIjKlMnOp' }, 'drive_url: Give a Google Drive folder link (or its id).'],
    [{ drive_url: `https://drive.google.com/${'a'.repeat(2048)}` }, 'drive_url: That link is too long.'],
  ])('refuses %p', (change, message) => {
    const error = refusal(() => parseFolderCreate({ name: 'Logos', source: 'LIBRARY', ...change }));
    expect(error.message).toBe(message);
    expect(error.extensions.field).toBe(message.split(':')[0]);
  });

  it('accepts a 60-character name', () => {
    expect(parseFolderCreate({ name: 'n'.repeat(60), source: 'LIBRARY' }).name).toHaveLength(60);
  });
});

describe('parseFolderUpdate', () => {
  it('takes a name, and keeps the store and link when they are not sent', () => {
    expect(parseFolderUpdate({ name: ' Brand ' })).toEqual({ name: 'Brand', storage: null, drive_url: '' });
  });

  it('takes a new store or link', () => {
    expect(parseFolderUpdate({ name: 'x', storage: 'IMAGEKIT', drive_url: ' https://drive.google.com/drive/folders/1AbCdEfGhIjKlMnOp ' })).toEqual({
      name: 'x',
      storage: 'IMAGEKIT',
      drive_url: 'https://drive.google.com/drive/folders/1AbCdEfGhIjKlMnOp',
    });
  });

  it('refuses a bad name or store', () => {
    expect(refusal(() => parseFolderUpdate({ name: '' })).message).toBe('name: Give the folder a name.');
    expect(refusal(() => parseFolderUpdate({ name: 'x', storage: 'S3' })).message).toBe('storage: Pick AUTO, IMAGEKIT or VPS.');
  });
});
