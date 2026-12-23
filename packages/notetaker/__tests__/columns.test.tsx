import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { formatDateTime } from '@duncit/app-settings';
import { meetingColumns } from '../src/console/columns';
import { en } from './testkit';
import { row } from './fixtures';

const columns = meetingColumns(en);
const valueOf = (field: string, of = row()) => columns.find((column) => column.field === field)?.valueGetter?.(of);

describe('meetingColumns', () => {
  it('reads a recorded meeting: when it started, how long, how many, about what', () => {
    expect(valueOf('scheduled_at')).toBe(formatDateTime('2026-12-22T09:01:00.000Z'));
    expect(valueOf('duration_seconds')).toBe('31m');
    expect(valueOf('participants')).toBe(3);
    expect(valueOf('link.label')).toBe('Cafe Aroma');
    expect(valueOf('status')).toBe(en('notetaker.status.COMPLETED'));
    expect(valueOf('notes_status')).toBe(en('notetaker.notesStatus.READY'));
  });

  it('reads a meeting not yet started by when it is due, and dashes for the rest', () => {
    const upcoming = row({ started_at: null, duration_seconds: null, participants: null, link: null });
    expect(valueOf('scheduled_at', upcoming)).toBe(formatDateTime('2026-12-22T09:00:00.000Z'));
    expect(valueOf('duration_seconds', upcoming)).toBe('—');
    expect(valueOf('participants', upcoming)).toBe('—');
    expect(valueOf('link.label', upcoming)).toBe('—');
    expect(valueOf('scheduled_at', row({ started_at: null, scheduled_at: null }))).toBe('—');
  });

  it('filters by every status in words, and shows each as a chip', () => {
    const status = columns.find((column) => column.field === 'status');
    expect(status?.options).toHaveLength(9);
    expect(status?.options?.[3]).toEqual({ value: 'WAITING_ADMISSION', label: en('notetaker.status.WAITING_ADMISSION') });
    render(<>{status?.cellRenderer?.(row({ status: 'RECORDING' }))}</>);
    expect(screen.getByText(en('notetaker.status.RECORDING'))).toBeInTheDocument();
    const notes = columns.find((column) => column.field === 'notes_status');
    expect(notes?.options?.map((option) => option.value)).toEqual(['NONE', 'GENERATING', 'READY', 'FAILED']);
  });
});
