import { hostContactLinks } from '../hostContact';

describe('hostContactLinks', () => {
  it('lists email, phone and WhatsApp in the console’s reading order', () => {
    expect(
      hostContactLinks({
        phone: '+91 98765 43210',
        whatsapp: '+91 98765-43210',
        email: 'asha@duncit.com',
      }),
    ).toEqual([
      { key: 'email', value: 'asha@duncit.com', url: 'mailto:asha@duncit.com', icon: 'email' },
      { key: 'phone', value: '+91 98765 43210', url: 'tel:+91 98765 43210', icon: 'call' },
      {
        key: 'whatsapp',
        value: '+91 98765-43210',
        url: 'https://wa.me/919876543210',
        icon: 'chat',
      },
    ]);
  });

  it('leaves out the channels the host has not added', () => {
    expect(hostContactLinks({ phone: '9876543210', email: null }).map((link) => link.key)).toEqual([
      'phone',
    ]);
  });

  it('drops a WhatsApp number with no digits in it', () => {
    expect(hostContactLinks({ whatsapp: '—' })).toEqual([]);
  });

  it('gives nothing for a host with no contact at all', () => {
    expect(hostContactLinks({})).toEqual([]);
  });
});
