import type { ReactNode } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { act, renderHook } from '@testing-library/react';
import type { MockedResponse } from '@apollo/client/testing';
import { MockedProvider } from '@apollo/client/testing/react';
import { MemoryRouter, Route, Routes } from 'react-router';
import { useRunActions } from '../../../src/pages/payroll/run/useRunActions';
import { deleteRunMock, payrollRunRecord, recomputeRunMock } from '../../mocks';

function hook(mocks: MockedResponse[], onLinesChanged: () => void) {
  const wrapper = ({ children }: { children: ReactNode }) => (
    <MockedProvider mocks={mocks} mockLinkDefaultOptions={{ delay: 0 }}>
      <MemoryRouter initialEntries={['/payroll/run1']}>
        <Routes>
          <Route path="/payroll/run1" element={children} />
          <Route path="/payroll" element={<div>RUNS</div>} />
        </Routes>
      </MemoryRouter>
    </MockedProvider>
  );
  return renderHook(() => useRunActions(payrollRunRecord(), onLinesChanged), { wrapper }).result;
}

describe('useRunActions when the server answers without the run', () => {
  it('does not count a recompute as done, so the salaries are not reloaded', async () => {
    const onLinesChanged = vi.fn();
    const result = hook([recomputeRunMock({ id: 'run1', expected_revision: 7 }, () => ({ data: null }))], onLinesChanged);
    let done: boolean | undefined;
    await act(async () => {
      done = await result.current.recompute();
    });
    expect(done).toBe(false);
    expect(onLinesChanged).not.toHaveBeenCalled();
    expect(result.current.busy).toBe(false);
  });

  it('does not count a delete as done, so the page stays on the run', async () => {
    const result = hook([deleteRunMock('run1', () => ({ data: null }))], vi.fn());
    let done: boolean | undefined;
    await act(async () => {
      done = await result.current.remove();
    });
    expect(done).toBe(false);
    expect(result.current.busy).toBe(false);
  });
});
