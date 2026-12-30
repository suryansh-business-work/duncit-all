import { Children, Fragment, type ReactElement, type ReactNode } from 'react';
import { YStack } from 'tamagui';
import { radii } from '@duncit/auth-tokens';

/** The hairline between two rows starts under the text, clear of the row's icon. */
const SEPARATOR_INSET = 56;

/**
 * The sign-in screens' inputs: one rounded card, its rows joined by hairlines.
 * Every auth box sits in one of these, so login, signup and the code steps read
 * as one set of controls. The outline is the form-field outline (3:1).
 */
export function AuthFieldCard({ children }: Readonly<{ children: ReactNode }>) {
  const rows = Children.toArray(children) as ReactElement[];
  return (
    <YStack
      testID="auth-field-card"
      borderRadius={radii.lg}
      borderWidth={1}
      borderColor="$inputBorder"
      backgroundColor="$surface"
      overflow="hidden"
    >
      {rows.map((row, index) => (
        <Fragment key={row.key}>
          {index > 0 ? (
            <YStack height={1} marginLeft={SEPARATOR_INSET} backgroundColor="$borderColor" />
          ) : null}
          {row}
        </Fragment>
      ))}
    </YStack>
  );
}
