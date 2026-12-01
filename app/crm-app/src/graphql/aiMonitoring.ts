import { gql } from '@/generated/graphql';

/** The AI Monitoring notice beside upload fields (AI portal › AI Monitoring › Settings). */
export const CrmAppAiMonitoringDocument = gql(`
  query CrmAppAiMonitoring {
    aiMonitoringConfig {
      chip_enabled
      chip_label
      dialog_title
      dialog_intro
      dialog_points
      dialog_footnote
      dismiss_label
    }
  }
`);
