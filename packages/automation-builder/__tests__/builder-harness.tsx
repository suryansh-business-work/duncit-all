import { screen } from '@testing-library/react';
import { Route } from 'react-router';
import AutomationBuilder, { type AutomationBuilderProps } from '../src/builder/AutomationBuilder';
import { AUTOMATION_FLOW, AUTOMATION_OPTIONS } from '../src/queries';
import { renderWithProviders } from './testkit';
import { answerQuery } from './hooks-mock';
import { OPTIONS, flow } from './automation-fixtures';

/** Mounts the builder for flow F1 behind its route, with the list route it goes back to. */
export const mount = (props: Partial<AutomationBuilderProps> = {}) =>
  renderWithProviders(<div />, {
    initialEntries: ['/bots/F1'],
    routes: (
      <>
        <Route path="/bots/F1" element={<AutomationBuilder channel="WHATSAPP" flowId="F1" basePath="/bots" {...props} />} />
        <Route path="/bots" element={<div data-testid="list-route" />} />
      </>
    ),
  });

/** Answers the flow and options queries with a readable flow. */
export const load = (over: Parameters<typeof flow>[0] = {}) => {
  answerQuery(AUTOMATION_FLOW, { data: { automationFlow: flow(over) } });
  answerQuery(AUTOMATION_OPTIONS, { data: { automationOptions: OPTIONS } });
};

export const nameField = () => screen.getByTestId('automation-flow-name-field') as HTMLInputElement;
