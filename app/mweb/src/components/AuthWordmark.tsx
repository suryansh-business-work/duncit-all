import { useState } from 'react';
import { gql } from '@apollo/client';
import { useQuery } from '@apollo/client/react';
import { Box } from '@mui/material';
import { alpha } from '@mui/material/styles';

const AUTH_WORDMARK = gql`
  query AuthWordmark {
    branding {
      app_name
      website_header_logo_url
    }
  }
`;

/** What the mark is called until Branding answers. */
const FALLBACK_NAME = 'Duncit';
/** The official wordmark, drawn until Branding has one and when it cannot load. */
const BUNDLED = '/duncit-wordmark.png';
/** The artwork's box: the bundled file and Branding's are both 1936 x 849. */
const ART_RATIO = 1936 / 849;
/** The box's width for each point of `size` (136 wide at the 40 heading). */
const WIDTH_PER_SIZE = 3.4;
/** The artwork carries this share of clear space above and below its letters. */
const CLEAR_SPACE = 0.13;

interface Props {
  /** The heading size the mark sits with, in px. */
  size: number;
}

interface Data {
  branding: { app_name: string | null; website_header_logo_url: string | null } | null;
}

/**
 * The wordmark of the sign-in screens, with a soft shadow so it sits on a photo
 * instead of on a tile. The picture is Branding's. Native twin:
 * app/mobile-app's components/AuthWordmark.
 */
export default function AuthWordmark({ size }: Readonly<Props>) {
  const { data } = useQuery<Data>(AUTH_WORDMARK, { fetchPolicy: 'cache-first' });
  const [failed, setFailed] = useState('');
  const url = data?.branding?.website_header_logo_url ?? '';
  const remote = url === failed ? '' : url;
  const width = Math.round(size * WIDTH_PER_SIZE);
  const height = Math.round(width / ART_RATIO);
  const pull = `${-Math.round(height * CLEAR_SPACE)}px`;

  return (
    <Box
      component="img"
      data-testid="auth-wordmark"
      src={remote || BUNDLED}
      alt={data?.branding?.app_name || FALLBACK_NAME}
      width={width}
      height={height}
      onError={() => setFailed(remote)}
      sx={{
        display: 'block',
        objectFit: 'contain',
        // A picture of another shape still starts where the heading does.
        objectPosition: 'left center',
        my: pull,
        filter: (theme) => `drop-shadow(0 2px 14px ${alpha(theme.palette.common.black, 0.45)})`,
      }}
    />
  );
}
