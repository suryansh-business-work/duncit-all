import { Box } from '@mui/material';
import { BrandStudioHost, BrandWizardRoute } from '@duncit/brand-studio';
import { urlConfigs } from '../../config/url-configs';
import BrandWizardFrame from './BrandWizardFrame';

/**
 * Setting a brand up (/ecomm-brand/new, /ecomm-brand/:brandId/edit): the shared
 * wizard in the member app's own drawing. Native twin: BrandWizardScreen.
 */
export default function BrandWizardStudioPage() {
  return (
    <BrandStudioHost apiOrigin={urlConfigs.apiBaseUrl}>
      <Box sx={{ maxWidth: 1080, mx: 'auto', width: '100%' }} data-testid="brand-studio-wizard">
        <BrandWizardRoute Frame={BrandWizardFrame} />
      </Box>
    </BrandStudioHost>
  );
}
