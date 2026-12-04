describe('envEntry.schema drift guard', () => {
  afterEach(() => jest.dontMock('../../envEntry.model'));

  it('loads when the SDL enum and ENV_CATEGORIES agree', () => {
    jest.isolateModules(() => {
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      expect(() => require('../../envEntry.schema')).not.toThrow();
    });
  });

  it('refuses to load when a category exists in code but not in the SDL, naming both lists', () => {
    jest.isolateModules(() => {
      const actual = jest.requireActual('../../envEntry.model');
      jest.doMock('../../envEntry.model', () => ({ ...actual, ENV_CATEGORIES: [...actual.ENV_CATEGORIES, 'BRAND_NEW'] }));
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      expect(() => require('../../envEntry.schema')).toThrow(/EnvCategory drift: the SDL enum lists \[.*\] but ENV_CATEGORIES is \[.*BRAND_NEW\]/);
    });
  });

  it('reads an EnvCategory enum with no values as an empty list, which is drift too', () => {
    jest.isolateModules(() => {
      const doc = { definitions: [{ kind: 'ScalarTypeDefinition', name: { value: 'X' } }, { kind: 'EnumTypeDefinition', name: { value: 'EnvCategory' } }] };
      jest.doMock('graphql-tag', () => ({ __esModule: true, default: () => doc }));
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      expect(() => require('../../envEntry.schema')).toThrow(/EnvCategory drift: the SDL enum lists \[\] but ENV_CATEGORIES is \[EMAIL,/);
    });
    jest.dontMock('graphql-tag');
  });
});
