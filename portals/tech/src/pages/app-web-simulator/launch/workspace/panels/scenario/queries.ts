import { gql, type TypedDocumentNode } from '@apollo/client';
import type { QuerySimulatorScenariosTableArgs, SimulatorScenario } from '@duncit/gql-types';

export type RunnableScenario = Pick<SimulatorScenario, 'id' | 'name' | 'record'>;

/** Scenarios of one application in one environment that may be run. */
export const SIMULATOR_RUNNABLE_SCENARIOS: TypedDocumentNode<
  { simulatorScenariosTable: { rows: RunnableScenario[] } },
  QuerySimulatorScenariosTableArgs
> = gql`
  query TechSimulatorRunnableScenarios($query: TableQueryInput) {
    simulatorScenariosTable(query: $query) {
      rows {
        id
        name
        record
      }
    }
  }
`;
