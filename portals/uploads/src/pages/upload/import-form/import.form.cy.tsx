import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import ImportForm from './import.form';
import { IMPORT_LIMITS, isHttpsUrl, makeImportSchema, toImportInput } from './import.types';

/** Reads the key and its vars back, so a message names the rule it came from. */
const t = (key: string, options?: { vars?: Record<string, string | number> }) =>
  options?.vars ? `${key}(${JSON.stringify(options.vars)})` : key;
const schema = makeImportSchema(t);
const errorsOf = (input: { url: string; file_name: string }) => {
  const result = schema.safeParse(input);
  return result.success ? {} : Object.fromEntries(result.error.issues.map((issue) => [issue.path.join('.'), issue.message]));
};

describe('isHttpsUrl', () => {
  it.each(['https://example.com/a.jpg', 'https://cdn.example.org/path/to/video.mp4?x=1'])('accepts %s', (url) => {
    expect(isHttpsUrl(url)).toBe(true);
  });

  it.each(['http://example.com/a.jpg', 'javascript:alert(1)', 'ftp://example.com/a', 'example.com/a.jpg', ''])('refuses %j', (url) => {
    expect(isHttpsUrl(url)).toBe(false);
  });
});

describe('makeImportSchema', () => {
  it('accepts an https link with or without a name', () => {
    expect(errorsOf({ url: 'https://example.com/a.jpg', file_name: '' })).toEqual({});
    expect(errorsOf({ url: ' https://example.com/a.jpg ', file_name: ' banner.jpg ' })).toEqual({});
  });

  it('asks for a link, then for an https one', () => {
    expect(errorsOf({ url: '', file_name: '' })).toEqual({ url: 'uploads.import.urlRequired' });
    expect(errorsOf({ url: 'http://example.com/a.jpg', file_name: '' })).toEqual({ url: 'uploads.import.urlInvalid' });
  });

  it('holds the link and the name to their limits', () => {
    const longUrl = `https://example.com/${'a'.repeat(IMPORT_LIMITS.urlMax)}`;
    expect(errorsOf({ url: longUrl, file_name: '' }).url).toBe(`uploads.import.urlTooLong(${JSON.stringify({ max: IMPORT_LIMITS.urlMax })})`);
    expect(errorsOf({ url: 'https://example.com/a', file_name: 'n'.repeat(IMPORT_LIMITS.fileNameMax + 1) })).toEqual({
      file_name: `uploads.import.fileNameTooLong(${JSON.stringify({ max: IMPORT_LIMITS.fileNameMax })})`,
    });
  });

  it('sends a blank name as null so the server names the file from the link', () => {
    expect(toImportInput({ url: 'https://example.com/a.jpg', file_name: '' }, 'banners')).toEqual({
      url: 'https://example.com/a.jpg',
      folder: 'banners',
      file_name: null,
    });
    expect(toImportInput({ url: 'https://example.com/a.jpg', file_name: 'b.jpg' }, 'banners').file_name).toBe('b.jpg');
  });
});

describe('ImportForm', () => {
  it('shows the rule and does not submit an http link', async () => {
    const onSubmit = vi.fn();
    render(<ImportForm importing={false} errorMessage={null} onSubmit={onSubmit} />);
    fireEvent.change(screen.getByRole('textbox', { name: /File URL/ }), { target: { value: 'http://example.com/a.jpg' } });
    fireEvent.click(screen.getByRole('button', { name: 'Import' }));
    expect(await screen.findByText('Enter a full https link, for example https://example.com/photo.jpg.')).toBeInTheDocument();
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it('submits the trimmed values', async () => {
    const onSubmit = vi.fn();
    render(<ImportForm importing={false} errorMessage={null} onSubmit={onSubmit} />);
    fireEvent.change(screen.getByRole('textbox', { name: /File URL/ }), { target: { value: ' https://example.com/a.jpg ' } });
    fireEvent.change(screen.getByRole('textbox', { name: /File name/ }), { target: { value: 'hero.jpg' } });
    fireEvent.click(screen.getByRole('button', { name: 'Import' }));
    await waitFor(() => expect(onSubmit).toHaveBeenCalled());
    expect(onSubmit.mock.calls[0][0]).toEqual({ url: 'https://example.com/a.jpg', file_name: 'hero.jpg' });
  });

  it('shows the server refusal and locks the button while importing', () => {
    render(<ImportForm importing errorMessage="Only UPLOADS managers may import" onSubmit={vi.fn()} />);
    expect(screen.getByText('Only UPLOADS managers may import')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Importing…' })).toBeDisabled();
  });
});
