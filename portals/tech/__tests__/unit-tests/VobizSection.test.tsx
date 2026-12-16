/** Environment › Vobiz: the credentials, applications, numbers and agents tabs, picked from the URL. */
import { describe, expect, it, vi } from 'vitest';
import { fireEvent, screen } from '@testing-library/react';
import { renderWithProviders } from '../testkit';

vi.mock('../../src/pages/environment/EnvVariablesTab', () => ({ default: ({ category }: { category: string }) => <div>keys of {category}</div> }));
vi.mock('../../src/pages/environment/vobiz/apps', () => ({ default: () => <div>applications panel</div> }));
vi.mock('../../src/pages/environment/vobiz/numbers', () => ({ default: () => <div>numbers panel</div> }));
vi.mock('../../src/pages/environment/vobiz/agents', () => ({ default: () => <div>agents panel</div> }));

import VobizSection from '../../src/pages/environment/VobizSection';

describe('Vobiz section', () => {
  it('opens on the credentials and moves to the applications and the numbers', () => {
    renderWithProviders(<VobizSection />);
    expect(screen.getByText('keys of VOBIZ')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('tab', { name: 'Applications' }));
    expect(screen.getByText('applications panel')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('tab', { name: 'Numbers' }));
    expect(screen.getByText('numbers panel')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('tab', { name: 'Agents' }));
    expect(screen.getByText('agents panel')).toBeInTheDocument();
  });

  it('opens the tab named in the URL', () => {
    renderWithProviders(<VobizSection />, { initialEntries: ['/?selectedtab_vobiz=numbers'] });
    expect(screen.getByRole('tab', { name: 'Numbers' })).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByText('numbers panel')).toBeInTheDocument();
  });
});
