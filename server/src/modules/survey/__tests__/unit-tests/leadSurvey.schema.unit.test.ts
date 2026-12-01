import type { EnumTypeDefinitionNode } from 'graphql';
import { leadSurveyTypeDefs } from '../../leadSurvey.schema';
import { LEAD_SURVEY_ENTITIES } from '../../leadSurveyEntry.model';

describe('LeadSurveyEntity', () => {
  it('offers the API every lead kind the survey log stores, ecomm leads included', () => {
    const node = leadSurveyTypeDefs.definitions.find(
      (definition): definition is EnumTypeDefinitionNode =>
        definition.kind === 'EnumTypeDefinition' && definition.name.value === 'LeadSurveyEntity',
    );
    const values = (node?.values ?? []).map((value) => value.name.value);
    expect([...values].sort((a, b) => a.localeCompare(b))).toEqual(
      [...LEAD_SURVEY_ENTITIES].sort((a, b) => a.localeCompare(b)),
    );
  });
});
