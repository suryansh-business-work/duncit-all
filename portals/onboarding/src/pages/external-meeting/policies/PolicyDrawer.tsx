import { useCallback, useId } from 'react';
import { Box, Divider, Drawer, IconButton, Stack, Typography } from '@mui/material';
import CloseIcon from '@mui/icons-material/Close';
import { DuncitButton } from '@duncit/buttons';
import { RICH_TEXT_BODY_SX } from '@duncit/ui';
import { policiesInView, type BookingCopy, type PolicyReadMode, type SignupPolicy } from '@duncit/earn-meeting';
import { usePolicyReader } from '@duncit/earn-meeting/react';
import { PolicyNav } from './PolicyNav';

export interface PolicyDrawerProps {
  mode: PolicyReadMode;
  policies: readonly SignupPolicy[];
  copy: BookingCopy;
  /** Accept pressed: every policy shown, read to the end. */
  onAccept: (ids: string[]) => void;
  /** Deny pressed: every policy shown is taken out of the accepted set. */
  onDeny: (ids: string[]) => void;
  onClose: () => void;
}

/**
 * The policies, read in full before they are accepted. A side drawer over 60%
 * of a wide screen and all of a phone: one policy when its row was opened,
 * every signup policy one under another for Accept all. Accept stays off until
 * the text has been scrolled to the end; the side list follows the policy in
 * view and jumps to any other. MUI's modal traps focus, closes on Escape and
 * hands focus back to the opener.
 *
 * The HTML comes from the Legal portal's admin-only editor, the same trust
 * boundary mWeb's policy dialog and the earnwith drawer rely on.
 */
export function PolicyDrawer({ mode, policies, copy, onAccept, onDeny, onClose }: Readonly<PolicyDrawerProps>) {
  const titleId = useId();
  const shown = policiesInView(mode, policies);
  const ids = shown.map((policy) => policy.id);
  const all = mode.kind === 'all';
  const reader = usePolicyReader(all ? 'all' : mode.id);
  const title = all ? copy.policyDrawerAllTitle : (shown[0]?.title ?? '');
  const { boxRef } = reader;
  // The text takes focus as the drawer opens, so the keyboard scrolls it at once (WCAG 2.1.1);
  // MUI's focus trap leaves focus where it is when it is already inside the drawer.
  const textRef = useCallback(
    (node: HTMLDivElement | null) => {
      boxRef.current = node;
      node?.focus();
    },
    [boxRef],
  );

  return (
    <Drawer
      anchor="right"
      open
      onClose={onClose}
      slotProps={{
        paper: { role: 'dialog', 'aria-modal': true, 'aria-labelledby': titleId, sx: { width: { xs: '100%', md: '60%' } } },
      }}
    >
      <Stack direction="row" spacing={2} sx={{ alignItems: 'center', justifyContent: 'space-between', px: { xs: 2, sm: 4 }, py: 2 }}>
        <Typography id={titleId} variant="h6" component="h2" sx={{ fontWeight: 800 }}>
          {title}
        </Typography>
        <IconButton onClick={onClose} aria-label={copy.policyClose}>
          <CloseIcon />
        </IconButton>
      </Stack>
      <Divider />
      <Box sx={{ display: 'flex', flexDirection: { xs: 'column', md: 'row' }, flex: 1, minHeight: 0 }}>
        {all && shown.length > 1 ? <PolicyNav policies={shown} activeId={reader.activeId} label={copy.policyNavLabel} onJump={reader.scrollToSection} /> : null}
        <Box
          ref={textRef}
          onScroll={reader.onScroll}
          tabIndex={-1}
          data-testid="policy-drawer-text"
          sx={{ flex: 1, minHeight: 0, overflowY: 'auto', px: { xs: 2, sm: 4 }, py: 3 }}
        >
          {shown.map((policy) => (
            <Box
              component="section"
              key={policy.id}
              ref={reader.sectionRef(policy.id)}
              aria-labelledby={all ? `policy-${policy.id}` : undefined}
              aria-label={all ? undefined : policy.title}
              sx={{ pb: 5 }}
            >
              {all ? (
                <Typography id={`policy-${policy.id}`} variant="h5" component="h3" sx={{ fontWeight: 800, mb: 2 }}>
                  {policy.title}
                </Typography>
              ) : null}
              {policy.content ? (
                <Box sx={RICH_TEXT_BODY_SX} dangerouslySetInnerHTML={{ __html: policy.content }} />
              ) : (
                <Typography sx={{ color: 'text.secondary' }}>{copy.policyEmpty}</Typography>
              )}
            </Box>
          ))}
        </Box>
      </Box>
      <Divider />
      <Stack direction="row" spacing={2} useFlexGap sx={{ alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', px: { xs: 2, sm: 4 }, py: 2 }}>
        <Typography variant="body2" aria-live="polite" sx={{ color: 'text.secondary' }}>
          {reader.readToEnd ? copy.policyReadDone : copy.policyScrollHint}
        </Typography>
        <Stack direction="row" spacing={1.5}>
          <DuncitButton variant="outlined" onClick={() => onDeny(ids)}>
            {copy.policyDeny}
          </DuncitButton>
          <DuncitButton variant="contained" disabled={!reader.readToEnd} onClick={() => onAccept(ids)}>
            {all ? copy.policyAcceptAllClose : copy.policyAccept}
          </DuncitButton>
        </Stack>
      </Stack>
    </Drawer>
  );
}
