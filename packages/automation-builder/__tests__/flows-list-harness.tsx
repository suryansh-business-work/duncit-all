import { screen } from '@testing-library/react';
import { Route } from 'react-router';
import AutomationFlowsList, { type AutomationFlowsListProps } from '../src/flows-list/AutomationFlowsList';
import { renderWithProviders } from './testkit';
import { flow } from './automation-fixtures';

export const FLOWS = [
  flow({ id: 'F1', name: 'Welcome flow', description: 'Greets new people', status: 'ACTIVE' }),
  flow({ id: 'F2', name: 'Win-back', description: '', status: 'PAUSED', trigger: 'MANUAL' }),
  flow({ id: 'F3', name: 'Legacy', description: '', trigger: 'SOMETHING_OLD' }),
];

export const mount = (props: Partial<AutomationFlowsListProps> = {}) =>
  renderWithProviders(<div />, {
    initialEntries: ['/bots'],
    routes: (
      <>
        <Route path="/bots" element={<AutomationFlowsList channel="WHATSAPP" basePath="/bots" {...props} />} />
        <Route path="/bots/:flowId" element={<div data-testid="builder-route" />} />
      </>
    ),
  });

export const rows = () => screen.findAllByTestId('table-row');
