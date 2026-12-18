import { Platform } from 'react-native';

import { asDeviceRole, pairingDevice } from '../deviceInfo';

describe('pairingDevice', () => {
  it('names an Android phone by its brand and model', () => {
    expect(pairingDevice('android', { Brand: 'google', Model: 'Pixel 8' })).toEqual({
      platform: 'ANDROID',
      model: 'google Pixel 8',
    });
  });

  it('keeps the model within the 80 characters the server stores', () => {
    const model = pairingDevice('android', { Brand: 'x', Model: 'y'.repeat(120) }).model;
    expect(model).toHaveLength(80);
  });

  it('sends no model when Android does not say one', () => {
    expect(pairingDevice('android', { Brand: '  ', Model: 42 })).toEqual({
      platform: 'ANDROID',
      model: null,
    });
  });

  it('tells an iPad from an iPhone', () => {
    expect(pairingDevice('ios', { interfaceIdiom: 'pad' })).toEqual({
      platform: 'IOS',
      model: 'iPad',
    });
    expect(pairingDevice('ios', { interfaceIdiom: 'phone' })).toEqual({
      platform: 'IOS',
      model: 'iPhone',
    });
  });

  it('marks the web and anything else without a model', () => {
    expect(pairingDevice('web', {})).toEqual({ platform: 'WEB', model: null });
    expect(pairingDevice('windows', {})).toEqual({ platform: 'OTHER', model: null });
  });

  it('reads this phone by default', () => {
    expect(pairingDevice().platform).toBe(Platform.OS === 'ios' ? 'IOS' : 'ANDROID');
  });
});

describe('asDeviceRole', () => {
  it('knows the shared jobs and refuses others', () => {
    expect(asDeviceRole('KITCHEN')).toBe('KITCHEN');
    expect(asDeviceRole('CHEF')).toBeNull();
  });
});
