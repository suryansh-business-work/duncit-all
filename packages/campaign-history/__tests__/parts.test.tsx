import type { ComponentType } from 'react';
import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import type { SvgIconProps } from '@mui/material';
import { CAMPAIGN_CHANNELS, CAMPAIGN_EVENT_KINDS, CAMPAIGN_SKIP_REASONS, type CampaignChannel, type CampaignRecipientStatus, type CampaignSkipReason, type CampaignState } from '@duncit/utils';
import { ChannelIcon, EventIcon, OutcomeChip, RecipientStatusChip, StateChip, useCampaignWords, useSkipReasonText } from '../src';
import { at, mount, recipient } from './fixtures';

const drawn = (ui: React.ReactElement): string => {
  const { container, unmount } = render(ui);
  const svg = container.querySelector('svg');
  expect(svg).toHaveAttribute('aria-hidden', 'true');
  const mark = svg?.getAttribute('data-testid') ?? '';
  unmount();
  return mark;
};

describe('the icons', () => {
  it('every channel has a mark of its own, and a new one gets the loudhailer', () => {
    const marks = CAMPAIGN_CHANNELS.map((channel) => drawn(<ChannelIcon channel={channel} />));
    expect(new Set(marks).size).toBe(CAMPAIGN_CHANNELS.length);
    expect(marks).not.toContain('CampaignOutlinedIcon');
    expect(drawn(<ChannelIcon channel={'TELEGRAM' as CampaignChannel} />)).toBe('CampaignOutlinedIcon');
  });

  it('every step of the story has one, and a new one gets the clock', () => {
    const marks = ['SENT', ...CAMPAIGN_EVENT_KINDS].map((kind) => drawn(<EventIcon kind={kind} />));
    expect(new Set(marks).size).toBe(marks.length);
    expect(marks).not.toContain('ScheduleOutlinedIcon');
    expect(drawn(<EventIcon kind="SHARED" />)).toBe('ScheduleOutlinedIcon');
  });

  it('take whatever a Material icon does', () => {
    const Icon = ChannelIcon as ComponentType<{ channel: CampaignChannel } & SvgIconProps>;
    const { container } = render(<Icon channel="EMAIL" fontSize="small" />);
    expect(container.querySelector('svg')).toHaveClass('MuiSvgIcon-fontSizeSmall');
  });
});

describe('the chips', () => {
  const colour = (text: string) => screen.getByText(text).closest('.MuiChip-root')?.className.match(/MuiChip-color(\w+)/)?.[1];

  it('say where a campaign is, and where one person of it is', () => {
    render(
      <>
        <StateChip state="LIVE" />
        <StateChip state="PARTIAL" variant="outlined" />
        <RecipientStatusChip status="SKIPPED" />
        <RecipientStatusChip status="FAILED" />
      </>,
    );
    expect(colour('Live')).toBe('Success');
    expect(colour('Partly sent')).toBe('Warning');
    expect(colour('Left out')).toBe('Warning');
    expect(colour('Failed')).toBe('Error');
    expect(screen.getByText('Partly sent').closest('.MuiChip-root')).toHaveClass('MuiChip-outlined');
  });

  it('a code this build does not know is Unknown, not blank', () => {
    render(
      <>
        <StateChip state={'ARCHIVED' as CampaignState} />
        <RecipientStatusChip status={'BOUNCED' as CampaignRecipientStatus} />
      </>,
    );
    expect(screen.getAllByText('Unknown')).toHaveLength(2);
  });

  it('say the furthest somebody got, and nothing when they did nothing', () => {
    const { container, rerender } = render(<OutcomeChip recipient={recipient({ opened_at: at(3), clicked_at: at(4) })} channel="EMAIL" />);
    expect(screen.getByText('Clicked a link')).toBeInTheDocument();
    rerender(<OutcomeChip recipient={recipient({ opened_at: at(3) })} channel="WHATSAPP" />);
    expect(screen.getByText('Read')).toBeInTheDocument();
    rerender(<OutcomeChip recipient={recipient()} channel="EMAIL" />);
    expect(container).toBeEmptyDOMElement();
  });
});

describe('the words a console asks for', () => {
  function Reasons() {
    const reason = useSkipReasonText();
    return (
      <>
        {CAMPAIGN_SKIP_REASONS.map((code) => (
          <p key={code}>{reason(code)}</p>
        ))}
        <output>{JSON.stringify([reason(null), reason(undefined), reason('TOO_TALL' as CampaignSkipReason)])}</output>
      </>
    );
  }

  it('a sentence for every reason to leave somebody out, and nothing for none', () => {
    const { container } = render(<Reasons />);
    const sentences = [...container.querySelectorAll('p')].map((one) => one.textContent);
    expect(sentences).toContain('Asked not to get marketing messages');
    expect(sentences.every((text) => text && !text.includes('campaignHistory'))).toBe(true);
    expect(screen.getByRole('status')).toHaveTextContent('["","",""]');
  });

  function Money({ currency }: Readonly<{ currency?: string }>) {
    return <p>{useCampaignWords(currency).money(1234.5)}</p>;
  }

  it('money in the symbol it came with, or the default one', () => {
    const { unmount } = mount(<Money currency="$" />);
    expect(screen.getByText('$1,234.50')).toBeInTheDocument();
    unmount();
    mount(<Money />);
    expect(screen.getByText('₹1,234.50')).toBeInTheDocument();
  });
});
