/** mWeb's binding of the shared statement dialog: its own copy and download icon. */
import { MockedProvider } from '@apollo/client/testing/react';
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { fallbackT } from '../../../i18n/fallback';
import { StatementForm } from '../statement';

describe('StatementForm', () => {
  it('draws a download icon on the Download button, and Close closes it', () => {
    const onClose = vi.fn();
    render(
      <MockedProvider mocks={[]}>
        <StatementForm onClose={onClose} />
      </MockedProvider>
    );
    const submit = screen.getByTestId('statement-submit');
    expect(submit).toHaveTextContent(fallbackT('withdraw.statement.download'));
    expect(submit).toContainElement(screen.getByTestId('FileDownloadOutlinedIcon'));

    fireEvent.click(screen.getByTestId('statement-close'));
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});
