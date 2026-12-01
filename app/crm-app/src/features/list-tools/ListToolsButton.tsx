import { useState } from 'react';

import type { SheetAction } from '@/components/ActionSheet';
import { IconButton } from '@/components/mobile/IconButton';
import { useTranslation } from '@/hooks/useTranslation';
import type { ListSource } from './listSource';
import { ListTools } from './ListTools';

interface Props<Row> {
  source: ListSource<Row>;
  actions?: readonly SheetAction[];
  onChanged?: () => void;
  testID: string;
}

/** The ⋮ beside a list's search or title that opens its tools. */
export function ListToolsButton<Row>({ source, actions, onChanged, testID }: Readonly<Props<Row>>) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  return (
    <>
      <IconButton
        icon={{ name: 'more-vert' }}
        label={t('crmApp.mobile.pageTools')}
        onPress={() => setOpen(true)}
        testID={`${testID}-open`}
      />
      <ListTools
        source={source}
        actions={actions}
        open={open}
        onClose={() => setOpen(false)}
        onChanged={onChanged}
        testID={testID}
      />
    </>
  );
}
