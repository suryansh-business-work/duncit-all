import path from 'node:path';

const OWN = path.resolve(__dirname, '../node_modules');

describe('member config plugins', () => {
  const saved = process.env.NODE_PATH;
  afterEach(() => {
    process.env.NODE_PATH = saved;
    jest.resetModules();
  });

  it.each(['withNdkVersion', 'withAndroidLargeScreens', 'withIosSceneLifecycle'])(
    'loads the member app %s plugin',
    (name) => {
      jest.isolateModules(() => {
        const plugin = jest.requireActual(`../plugins/${name}`);
        const member = jest.requireActual(
          path.resolve(__dirname, '../../mobile-app/plugins', name),
        );
        expect(typeof plugin).toBe('function');
        expect(plugin).toBe(member);
      });
    },
  );

  it("puts this app's node_modules first on Node's search path, once", () => {
    process.env.NODE_PATH = ['/somewhere', OWN].join(path.delimiter);
    jest.isolateModules(() => jest.requireActual('../plugins/fromMemberApp'));
    expect(process.env.NODE_PATH).toBe(['/somewhere', OWN].join(path.delimiter));

    process.env.NODE_PATH = '';
    jest.isolateModules(() => jest.requireActual('../plugins/fromMemberApp'));
    expect(process.env.NODE_PATH).toBe(OWN);

    process.env.NODE_PATH = '/elsewhere';
    jest.isolateModules(() => jest.requireActual('../plugins/fromMemberApp'));
    expect(process.env.NODE_PATH).toBe([OWN, '/elsewhere'].join(path.delimiter));
  });

  it('copes with no NODE_PATH at all', () => {
    delete process.env.NODE_PATH;
    jest.isolateModules(() => jest.requireActual('../plugins/fromMemberApp'));
    expect(process.env.NODE_PATH).toBe(OWN);
  });
});
