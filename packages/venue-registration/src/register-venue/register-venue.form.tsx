import type { ReactNode } from 'react';
import { Alert, Box, Card, CardContent, Stack, Typography } from '@mui/material';
import SectionRail from '../sections/SectionRail';
import VenueDetailsSection from '../sections/VenueDetailsSection';
import DocumentsSection from '../sections/DocumentsSection';
import OwnerSection from '../sections/OwnerSection';
import PayoutMethodSection from '../sections/PayoutMethodSection';
import ReviewSection from '../sections/ReviewSection';
import { PANEL_RISE_SX } from '../sections/panelRise';
import { APPROVED_EDIT_SECTIONS, type EditableSectionKey } from '@duncit/forms/schemas';
import { useRegisterVenueForm } from './useRegisterVenueForm';
import SaveBar from './register-venue.save-bar';
import {
  categoryLimitOf,
  foodLimitsOf,
  taxDocTypesOf,
  type RegisterVenueMode,
  type VenueRegistrationConfig,
} from './register-venue.types';
import { createLogger, fireAndForget } from '@duncit/logs';
import { FLOATING_BAR_BOTTOM, floatingSurfaceSx } from '@duncit/ui/floating-bar';

const logger = createLogger('portal');

interface Props {
  venue: any;
  locations: any[];
  account: { name: string; email: string };
  config: VenueRegistrationConfig;
  mode: RegisterVenueMode;
  onPersisted: () => Promise<unknown>;
  onSubmitted: (venueId: string) => void;
  /** One line on how to fill the form, drawn under the section tabs. */
  intro?: ReactNode;
}

export default function RegisterVenueForm({
  venue,
  locations,
  account,
  config,
  mode,
  onPersisted,
  onSubmitted,
  intro,
}: Readonly<Props>) {
  const { form, active, setActive, error, saved, busy, venueId, sectionState, saveSection, saveApprovedSection, submitAll } =
    useRegisterVenueForm({
      venue,
      locations,
      account,
      mode,
      taxDocTypes: taxDocTypesOf(config),
      foodLimits: foodLimitsOf(config),
      categoryLimit: categoryLimitOf(config),
      onPersisted,
    });

  const viewOnly = mode === 'view';
  const showRegisterBar = mode === 'register';
  // Payout is locked post-approval.
  const showApprovedBar = mode === 'edit-approved' && APPROVED_EDIT_SECTIONS.has(active);

  return (
    <Box sx={{ display: { md: 'flex' }, alignItems: 'flex-start', gap: 3 }}>
      <SectionRail active={active} sectionState={sectionState} onSelect={setActive} mode={mode} />
      {/* On a phone the open section sits on the page itself; the side-rail layout keeps its panel. */}
      <Card
        variant="outlined"
        sx={{ flex: 1, minWidth: 0, borderWidth: { xs: 0, md: 1 }, bgcolor: { xs: 'transparent', md: 'background.paper' } }}
      >
        <CardContent sx={{ p: { xs: 0, md: 3 }, '&:last-child': { pb: { xs: 0, md: 3 } } }}>
          {intro && (
            <Typography variant="body2" sx={{ color: 'text.secondary', mb: 2 }} data-testid="register-venue-intro">
              {intro}
            </Typography>
          )}
          <fieldset
            disabled={viewOnly}
            aria-disabled={viewOnly}
            style={{
              border: 0,
              padding: 0,
              margin: 0,
              minInlineSize: 'auto',
              // The native disabled fieldset covers real inputs; pointer-events
              // also neutralises MUI's div-based Select/Chip controls.
              pointerEvents: viewOnly ? 'none' : undefined,
            }}
          >
            {/* Each section arrives as its own entry. */}
            <Box key={active} sx={PANEL_RISE_SX}>
              {active === 'details' && (
                <VenueDetailsSection
                  form={form}
                  mode={mode}
                  categoryLimit={categoryLimitOf(config)}
                  venueId={venueId ?? undefined}
                  videoLimit={config.venue_video_limit}
                />
              )}
              {active === 'documents' && (
                <DocumentsSection
                  form={form}
                  config={config}
                  mode={mode}
                  lockedDocCount={venue?.documents?.length ?? 0}
                />
              )}
              {active === 'owner' && <OwnerSection form={form} accountEmail={account.email} />}
              {active === 'payout' && <PayoutMethodSection form={form} disabled={mode === 'edit-approved'} />}
              {active === 'review' && (
                <Card elevation={0} sx={{ p: { xs: 2, md: 0 } }} data-testid="register-venue-review-card">
                  <ReviewSection form={form} />
                </Card>
              )}
            </Box>
          </fieldset>
          {error && (
            <Alert severity="error" sx={{ mt: 2 }} data-testid="register-venue-error">
              {error}
            </Alert>
          )}
          {saved && !error && (
            <Alert severity="success" sx={{ mt: 2 }} data-testid="register-venue-saved">
              {saved}
            </Alert>
          )}
          {(showRegisterBar || showApprovedBar) && (
            <Stack
              direction="row"
              spacing={1}
              sx={[floatingSurfaceSx, { mt: 3, position: 'sticky', bottom: FLOATING_BAR_BOTTOM, zIndex: 2, p: 1, mx: { xs: 0, md: -0.75 } }]}>
              <SaveBar
                mode={mode}
                active={active as EditableSectionKey | 'review'}
                busy={busy}
                onSave={() => fireAndForget(saveSection(active as EditableSectionKey), logger, 'register-venue', 'saveSection')}
                onSaveApproved={() => fireAndForget(saveApprovedSection(active as EditableSectionKey), logger, 'register-venue', 'saveApprovedSection')}
                onSubmit={() => {
                  submitAll()
                    .then((id) => {
                      if (id) onSubmitted(id);
                    })
                    .catch(() => undefined);
                }}
              />
            </Stack>
          )}
        </CardContent>
      </Card>
    </Box>
  );
}
