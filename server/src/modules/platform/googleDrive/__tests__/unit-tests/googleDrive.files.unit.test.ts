import type { ReelMediaLinks } from '@modules/ai/reel/reel.media';
import { FILE_FIELDS, KIND_CLAUSES, kindOf, quoteQuery, toDriveFile } from '../../googleDrive.files';

const links: ReelMediaLinks = {
  media: (id) => `https://server.test/reels/media/signed-${id}`,
  thumbnail: (id) => `https://server.test/reels/thumbnail/signed-${id}`,
};

describe('kindOf', () => {
  it.each([
    ['application/vnd.google-apps.folder', 'FOLDER'],
    ['application/vnd.google-apps.document', 'DOCUMENT'],
    ['application/vnd.google-apps.spreadsheet', 'SPREADSHEET'],
    ['application/vnd.google-apps.presentation', 'PRESENTATION'],
    ['application/pdf', 'PDF'],
    ['video/mp4', 'VIDEO'],
    ['video/quicktime', 'VIDEO'],
    ['image/jpeg', 'IMAGE'],
    ['audio/mpeg', 'AUDIO'],
    ['application/zip', 'OTHER'],
    ['application/vnd.google-apps.form', 'OTHER'],
    ['', 'OTHER'],
  ])('%s is %s', (mime, kind) => {
    expect(kindOf(mime)).toBe(kind);
  });
});

describe('KIND_CLAUSES', () => {
  it('finds exact types by equality and media families by prefix', () => {
    expect(KIND_CLAUSES.FOLDER).toBe("mimeType = 'application/vnd.google-apps.folder'");
    expect(KIND_CLAUSES.DOCUMENT).toBe("mimeType = 'application/vnd.google-apps.document'");
    expect(KIND_CLAUSES.PDF).toBe("mimeType = 'application/pdf'");
    expect(KIND_CLAUSES.VIDEO).toBe("mimeType contains 'video/'");
    expect(KIND_CLAUSES.AUDIO).toBe("mimeType contains 'audio/'");
  });

  it('every searchable kind finds files of that kind', () => {
    const sample: Record<string, string> = {
      FOLDER: 'application/vnd.google-apps.folder',
      VIDEO: 'video/mp4',
      IMAGE: 'image/png',
      AUDIO: 'audio/wav',
      PDF: 'application/pdf',
      DOCUMENT: 'application/vnd.google-apps.document',
      SPREADSHEET: 'application/vnd.google-apps.spreadsheet',
      PRESENTATION: 'application/vnd.google-apps.presentation',
    };
    for (const [kind, clause] of Object.entries(KIND_CLAUSES)) {
      const value = /'(.+)'/.exec(clause)?.[1] ?? '';
      expect(sample[kind].startsWith(value)).toBe(true);
      expect(kindOf(sample[kind])).toBe(kind);
    }
  });
});

describe('quoteQuery', () => {
  it('escapes quotes and backslashes so a name cannot end the query string', () => {
    expect(quoteQuery("Sam's shoot")).toBe("Sam\\'s shoot");
    expect(quoteQuery('a\\b')).toBe('a\\\\b');
    expect(quoteQuery("x' or name contains '")).toBe("x\\' or name contains \\'");
  });
});

describe('FILE_FIELDS', () => {
  it('asks Drive for what the manager reports, capabilities included', () => {
    expect(FILE_FIELDS).toContain('capabilities(canEdit,canRename,canShare,canTrash,canMoveItemWithinDrive,canCopy,canDownload)');
    expect(FILE_FIELDS).toContain('parents');
    expect(FILE_FIELDS).not.toContain(' ');
  });
});

describe('toDriveFile', () => {
  it('reports a video with its facts, what the account may do, and a download link', () => {
    const file = toDriveFile(
      {
        id: 'v1',
        name: 'clip.mp4',
        mimeType: 'video/mp4',
        description: 'Take 2',
        size: '1048576',
        md5Checksum: 'abc123',
        createdTime: '2026-12-01T10:00:00.000Z',
        modifiedTime: '2026-12-02T10:00:00.000Z',
        parents: ['folder1'],
        webViewLink: 'https://drive.google.com/file/d/v1/view',
        starred: true,
        trashed: false,
        shared: true,
        driveId: 'drive1',
        owners: [{ emailAddress: 'owner@duncit.com' }, {}],
        capabilities: {
          canEdit: true,
          canRename: true,
          canShare: false,
          canTrash: true,
          canMoveItemWithinDrive: true,
          canCopy: true,
          canDownload: true,
        },
        videoMediaMetadata: { durationMillis: '12500', width: 1080, height: 1920 },
      },
      links
    );
    expect(file).toEqual({
      id: 'v1',
      name: 'clip.mp4',
      mime_type: 'video/mp4',
      kind: 'VIDEO',
      description: 'Take 2',
      size_bytes: 1048576,
      created_at: '2026-12-01T10:00:00.000Z',
      modified_at: '2026-12-02T10:00:00.000Z',
      parent_ids: ['folder1'],
      web_view_link: 'https://drive.google.com/file/d/v1/view',
      download_url: 'https://server.test/reels/media/signed-v1',
      thumbnail_url: 'https://server.test/reels/thumbnail/signed-v1',
      md5_checksum: 'abc123',
      starred: true,
      trashed: false,
      shared: true,
      shared_drive_id: 'drive1',
      owners: ['owner@duncit.com'],
      can_edit: true,
      can_rename: true,
      can_share: false,
      can_trash: true,
      can_move: true,
      can_copy: true,
      can_download: true,
      duration_ms: 12500,
      width: 1080,
      height: 1920,
    });
  });

  it('reads a picture’s size from its image facts', () => {
    const file = toDriveFile({ id: 'i1', mimeType: 'image/png', imageMediaMetadata: { width: 640, height: 480 } }, links);
    expect(file).toMatchObject({ kind: 'IMAGE', width: 640, height: 480, duration_ms: 0 });
  });

  it('fills every gap with an empty value when Drive leaves facts out', () => {
    const file = toDriveFile({}, links);
    expect(file).toMatchObject({
      id: '',
      name: '',
      kind: 'OTHER',
      size_bytes: 0,
      parent_ids: [],
      owners: [],
      download_url: '',
      thumbnail_url: '',
      md5_checksum: '',
      starred: false,
      can_edit: false,
      can_download: false,
      width: 0,
      height: 0,
    });
  });

  it('has no download link for a folder or a Google Doc', () => {
    for (const mimeType of ['application/vnd.google-apps.folder', 'application/vnd.google-apps.document']) {
      expect(toDriveFile({ id: 'x1', mimeType, capabilities: { canDownload: true } }, links).download_url).toBe('');
    }
  });

  it('has no download link when the owner switched downloads off', () => {
    const file = toDriveFile({ id: 'p1', mimeType: 'application/pdf', capabilities: { canDownload: false } }, links);
    expect(file.download_url).toBe('');
  });

  it('offers a download when Drive does not say either way', () => {
    expect(toDriveFile({ id: 'p1', mimeType: 'application/pdf' }, links).download_url).toBe(
      'https://server.test/reels/media/signed-p1'
    );
  });

  it('offers a preview frame for pictures and videos only', () => {
    expect(toDriveFile({ id: 'i1', mimeType: 'image/jpeg' }, links).thumbnail_url).toBe('https://server.test/reels/thumbnail/signed-i1');
    for (const mimeType of ['audio/mpeg', 'application/pdf', 'application/vnd.google-apps.folder']) {
      expect(toDriveFile({ id: 'x1', mimeType }, links).thumbnail_url).toBe('');
    }
  });

  it('treats a size Drive cannot give as 0', () => {
    expect(toDriveFile({ id: 'a1', size: 'unknown' }, links).size_bytes).toBe(0);
  });
});
