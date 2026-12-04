import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { appConfig } from '@/config/app-config';
import WhatsAppGroupsPage from '@/pages/tools/whatsapp/WhatsAppGroupsPage';

// The panel itself is tested in @duncit/whatsapp-groups; here it only has to be mounted.
vi.mock('@duncit/whatsapp-groups', () => ({ WhatsappGroupsPanel: () => <div data-testid="wa-groups-panel" /> }));

describe('CRM › Tools › WhatsApp Groups', () => {
  it('is in the sidebar right after the Lead Generator', () => {
    const tools = appConfig.nav.find((item) => item.labelKey === 'shell.nav.tools');
    const routes = tools?.children?.map((child) => ('to' in child ? child.to : ''));
    expect(routes?.indexOf('/tools/whatsapp-groups')).toBe((routes?.indexOf('/tools/whatsapp') ?? -2) + 1);
  });

  it('names itself and mounts the shared groups panel', () => {
    render(<WhatsAppGroupsPage />);
    expect(screen.getByRole('heading', { level: 1, name: 'WhatsApp Groups' })).toBeInTheDocument();
    expect(screen.getByTestId('wa-groups-panel')).toBeInTheDocument();
  });
});
