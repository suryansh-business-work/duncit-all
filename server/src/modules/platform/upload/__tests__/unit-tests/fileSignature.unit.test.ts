import { detectFamily, isSocialMime, verifyFile } from '../../fileSignature';

const bytes = (...values: number[]) => Buffer.from(values);
const pad = (head: Buffer) => Buffer.concat([head, Buffer.alloc(32, 1)]);
const iso = (brand: string) => pad(Buffer.concat([bytes(0, 0, 0, 24), Buffer.from(`ftyp${brand}`)]));
const riff = (kind: string) => pad(Buffer.concat([Buffer.from('RIFF'), bytes(1, 2, 3, 4), Buffer.from(kind)]));

describe('detectFamily', () => {
  it.each([
    ['jpeg', pad(bytes(0xff, 0xd8, 0xff, 0xe0))],
    ['png', pad(bytes(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a))],
    ['gif', pad(Buffer.from('GIF89a'))],
    ['bmp', pad(Buffer.from('BM'))],
    ['webp', riff('WEBP')],
    ['wav', riff('WAVE')],
    ['avi', riff('AVI ')],
    ['avif', iso('avif')],
    ['heif', iso('heic')],
    ['mp4', iso('isom')],
    ['mp4', iso('qt  ')],
    ['matroska', pad(bytes(0x1a, 0x45, 0xdf, 0xa3))],
    ['mp3', pad(Buffer.from('ID3'))],
    ['mp3', pad(bytes(0xff, 0xfb, 0x90))],
    ['aac', pad(bytes(0xff, 0xf1, 0x50))],
    ['ogg', pad(Buffer.from('OggS'))],
    ['flac', pad(Buffer.from('fLaC'))],
    ['pdf', pad(Buffer.from('%PDF-1.7'))],
    ['zip', pad(Buffer.from('PK\x03\x04'))],
    ['zip', pad(Buffer.from('PK\x05\x06'))],
    ['ole', pad(bytes(0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1))],
    ['text', Buffer.from('name,city\nRiya,Delhi — नमस्ते\n')],
  ])('reads %s from its first bytes', (family, head) => {
    expect(detectFamily(head)).toBe(family);
  });

  it.each([
    ['a Windows program', Buffer.from('MZ\x90\x00')],
    ['a Linux program', bytes(0x7f, 0x45, 0x4c, 0x46, 2)],
    ['a macOS program', bytes(0xcf, 0xfa, 0xed, 0xfe, 0)],
    ['a Java class', bytes(0xca, 0xfe, 0xba, 0xbe, 0)],
    ['a shell script', Buffer.from('#!/usr/bin/env node\n')],
    ['PHP', Buffer.from('<?php echo 1;')],
    ['XML', Buffer.from('  <?xml version="1.0"?><svg/>')],
    ['HTML', Buffer.from('<HTML><body>')],
    ['a script tag', Buffer.from('<script>alert(1)</script>')],
    ['unknown RIFF', riff('XXXX')],
    ['unknown bytes', bytes(0x00, 0x01, 0x02, 0x03, 0x04, 0x05, 0x06, 0x07)],
    ['nothing', Buffer.alloc(0)],
  ])('names no family for %s', (_what, head) => {
    expect(detectFamily(head)).toBeNull();
  });
});

describe('verifyFile', () => {
  const png = pad(bytes(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a));

  it('accepts a name and a type that match the content', () => {
    expect(verifyFile(png, 'a.PNG', 'image/png; charset=binary')).toEqual({ fileName: 'a.PNG', mimeType: 'image/png' });
    expect(verifyFile(pad(bytes(0xff, 0xd8, 0xff)), 'a.jpeg', 'image/jpg')).toEqual({ fileName: 'a.jpeg', mimeType: 'image/jpeg' });
    expect(verifyFile(iso('qt  '), 'a.mov', 'video/quicktime').mimeType).toBe('video/quicktime');
    expect(verifyFile(pad(Buffer.from('PK\x03\x04')), 'a.docx').mimeType).toContain('wordprocessingml');
  });

  it('ignores a generic type and one it does not know', () => {
    expect(verifyFile(png, 'a.png', 'application/octet-stream').mimeType).toBe('image/png');
    expect(verifyFile(png, 'a.png', 'x/unheard-of').mimeType).toBe('image/png');
  });

  it('names a nameless file from its content, preferring the type it was sent as', () => {
    expect(verifyFile(png, 'logo').fileName).toBe('logo.png');
    expect(verifyFile(iso('isom'), 'song', 'audio/mp4').fileName).toBe('song.m4a');
  });

  it('refuses a mismatch by name, by type, and what it cannot place', () => {
    expect(() => verifyFile(png, 'a.pdf')).toThrow('file: The content is PNG, but the name ends in .pdf.');
    expect(() => verifyFile(png, 'a.png', 'application/pdf')).toThrow('file: The content is PNG, not application/pdf.');
    expect(() => verifyFile(Buffer.from('MZ..'), 'a.png')).toThrow(expect.objectContaining({ extensions: { code: 'BAD_USER_INPUT', field: 'file' } }));
  });
});

it('knows what social publishing takes', () => {
  expect(['image/jpeg', 'image/png', 'video/mp4'].every(isSocialMime)).toBe(true);
  expect(['application/pdf', 'image/heic', 'audio/mpeg'].some(isSocialMime)).toBe(false);
});
