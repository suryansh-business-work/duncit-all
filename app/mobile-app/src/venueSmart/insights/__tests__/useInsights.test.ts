import { InsightsScreen } from '../InsightsScreen';
import { INSIGHTS_SCREENS } from '../routes';

describe('insights routes', () => {
  it('registers Reports on the stack', () => {
    expect(INSIGHTS_SCREENS.VenueSmartInsights).toBe(InsightsScreen);
  });
});
