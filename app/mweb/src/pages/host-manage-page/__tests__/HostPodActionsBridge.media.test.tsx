import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { describe, expect, it, vi } from 'vitest';
import type { ReactElement } from 'react';
import HostPodActionsBridge from '../HostPodActionsBridge';

const h = vi.hoisted(() => ({ field: vi.fn() }));

vi.mock('@duncit/host-pod-actions', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  HostPodActionsProvider: ({
    renderMediaField,
  }: {
    renderMediaField: (props: Record<string, unknown>) => ReactElement;
  }) => renderMediaField({ value: '', onChange: () => undefined, label: 'Media', cropKey: 'RATIO_16_9' }),
}));
vi.mock('../../create-pod-page/create-pod/fields/MediaUrlsField', () => ({
  default: (props: { label: string; cropKey?: string }) => {
    h.field(props);
    return <p>{props.label}</p>;
  },
}));

describe('HostPodActionsBridge media field', () => {
  it("hands the pod cover's crop on to the picker", () => {
    render(
      <MemoryRouter>
        <HostPodActionsBridge>child</HostPodActionsBridge>
      </MemoryRouter>,
    );
    expect(screen.getByText('Media')).toBeInTheDocument();
    expect(h.field).toHaveBeenCalledWith(expect.objectContaining({ cropKey: 'RATIO_16_9' }));
  });
});
