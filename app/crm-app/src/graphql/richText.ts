import { gql } from '@/generated/graphql';

/** "Improve with AI" in the rich-text editor — the portal editor's own mutation. */
export const CrmAppImproveRichTextDocument = gql(`
  mutation CrmAppImproveRichText($input: AiRichTextImproveInput!) {
    aiImproveRichText(input: $input)
  }
`);
