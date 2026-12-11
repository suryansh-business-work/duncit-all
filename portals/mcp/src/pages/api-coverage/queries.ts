import { gql } from '@apollo/client';
import type { McpCoverage, McpCoverageExemption, McpCoverageGap, McpCoverageModule } from '@duncit/gql-types';

/** The whole coverage report: the figures, every module, every operation kept out and every undescribed tool. */
export const MCP_COVERAGE = gql`
  query McpCoverage {
    mcpCoverage {
      operations
      tools
      curated_tools
      eligible
      covered
      coverage_pct
      documented
      documented_pct
      needing_confirmation
      unlisted
      by_class {
        exposure
        operations
      }
      modules {
        module
        category
        category_label
        operations
        tools
        documented
        exempt
      }
      exemptions {
        field
        kind
        module
        reason
        exposure
      }
      undocumented {
        name
        field
        kind
        module
        category
        category_label
        risk
      }
      unclassified {
        field
        kind
        module
        reason
        exposure
      }
    }
  }
`;

export type CoverageReport = Omit<McpCoverage, '__typename'>;
export type ModuleRow = Omit<McpCoverageModule, '__typename'>;
export type ExemptionRow = Omit<McpCoverageExemption, '__typename'>;
export type GapRow = Omit<McpCoverageGap, '__typename'>;

export interface McpCoverageData {
  mcpCoverage: CoverageReport;
}
