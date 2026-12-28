import { rewordText } from '../../rewording';

describe('rewordText', () => {
  it('changes a passage whatever white space the editor left in it', () => {
    expect(rewordText('<p>No  one\nunder&nbsp;16 may join.</p>', [['No one under 16', 'No one under 18']])).toBe(
      '<p>No one under 18 may join.</p>'
    );
  });

  it('applies every passage in order and keeps the new words as written', () => {
    expect(rewordText('a (b) c', [['(b)', '$& b'], ['c', 'd']])).toBe('a $& b d');
  });

  it('refuses the whole change when a passage is missing or appears twice', () => {
    expect(rewordText('one two', [['one', '1'], ['three', '3']])).toBeNull();
    expect(rewordText('one one', [['one', '1']])).toBeNull();
  });
});
