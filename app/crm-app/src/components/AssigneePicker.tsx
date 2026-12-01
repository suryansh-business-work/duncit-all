import { useState } from 'react';
import { MaterialIcons } from '@expo/vector-icons';
import { Label, Text, XStack, YStack, useTheme } from 'tamagui';

import { SearchBar } from '@/components/mobile/SearchBar';
import { StateView } from '@/components/StateView';
import { MOBILE, RADII } from '@/constants/design';
import { staffLabel, useStaffSearch, type StaffUser } from '@/hooks/useStaffSearch';
import { useTranslation } from '@/hooks/useTranslation';
import { TabSheet } from '@/screens/lead/tabs/TabSheet';

interface Props {
  label: string;
  /** Who it is assigned to; '' when unassigned or a legacy typed name. */
  userId: string;
  /** The assignee's stored name, or a legacy name typed by hand. */
  name: string;
  /** Null = unassigned (a legacy name goes too). */
  onChange: (user: StaffUser | null) => void;
  testID: string;
}

function PersonRow({
  title,
  subtitle,
  selected,
  onPress,
  testID,
}: Readonly<{
  title: string;
  subtitle?: string | null;
  selected: boolean;
  onPress: () => void;
  testID: string;
}>) {
  const theme = useTheme();
  return (
    <XStack
      accessible
      role="radio"
      aria-checked={selected}
      aria-label={[title, subtitle].filter(Boolean).join(', ')}
      onPress={onPress}
      minHeight={MOBILE.touch}
      alignItems="center"
      gap="$3"
      pressStyle={{ backgroundColor: '$soft' }}
      testID={testID}
    >
      <MaterialIcons
        name={selected ? 'radio-button-checked' : 'radio-button-unchecked'}
        size={MOBILE.iconSm}
        color={selected ? theme.primary?.val : theme.muted?.val}
      />
      <YStack flex={1}>
        <Text fontWeight="600">{title}</Text>
        {subtitle ? (
          <Text color="$muted" fontSize="$2">
            {subtitle}
          </Text>
        ) : null}
      </YStack>
    </XStack>
  );
}

/**
 * Assigned To, as the portal's AssigneeField: the CRM team searched on the
 * server by name or email, the current assignee always pickable, and a legacy
 * name typed by hand shown until someone is picked.
 */
export function AssigneePicker({ label, userId, name, onChange, testID }: Readonly<Props>) {
  const { t } = useTranslation();
  const theme = useTheme();
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState('');
  const { users, loading, error } = useStaffSearch(search, {
    skip: !open,
    fallbackError: t('crm.assignee.loadError'),
  });
  // The assignee may not be in this page of results; keep them pickable.
  const assigned: StaffUser | null = userId
    ? (users.find((user) => user.id === userId) ?? { id: userId, name })
    : null;
  const shown =
    assigned && !search.trim() && !users.some((user) => user.id === assigned.id)
      ? [assigned, ...users]
      : users;
  const current = assigned ? staffLabel(assigned) : name || t('crmApp.editor.unassigned');
  const legacy = !userId && name ? t('crm.assignee.legacy', { vars: { name } }) : null;

  const pick = (user: StaffUser | null) => {
    onChange(user);
    setOpen(false);
    setSearch('');
  };

  return (
    <YStack gap="$1">
      <Label fontWeight="600">{label}</Label>
      <XStack
        role="button"
        aria-label={`${label}: ${current}`}
        aria-expanded={open}
        onPress={() => setOpen(true)}
        minHeight={MOBILE.touch}
        alignItems="center"
        gap="$2"
        borderWidth={1}
        borderColor="$inputBorder"
        borderRadius={RADII.sm}
        paddingHorizontal="$3"
        testID={testID}
      >
        <MaterialIcons name="person-outline" size={MOBILE.iconSm} color={theme.muted?.val} />
        <Text flex={1} color={assigned || name ? '$color' : '$muted'}>
          {current}
        </Text>
        <MaterialIcons name="arrow-drop-down" size={MOBILE.icon} color={theme.muted?.val} />
      </XStack>
      <Text color="$muted" fontSize="$2" testID={`${testID}-hint`}>
        {legacy ?? t('crm.assignee.hint')}
      </Text>
      <TabSheet
        open={open}
        title={t('crmApp.editor.pickAssignee')}
        onClose={() => setOpen(false)}
        testID={`${testID}-sheet`}
      >
        <SearchBar
          value={search}
          onChange={setSearch}
          placeholder={t('crm.assignee.placeholder')}
          testID={`${testID}-search`}
        />
        <YStack role="radiogroup" aria-label={label}>
          <PersonRow
            title={t('crmApp.editor.unassigned')}
            selected={!userId && !name}
            onPress={() => pick(null)}
            testID={`${testID}-none`}
          />
          {shown.map((user) => (
            <PersonRow
              key={user.id}
              title={staffLabel(user)}
              subtitle={user.name ? user.email : null}
              selected={user.id === userId}
              onPress={() => pick(user)}
              testID={`${testID}-${user.id}`}
            />
          ))}
        </YStack>
        {error ? (
          <Text color="$danger" role="alert" testID={`${testID}-error`}>
            {t('crm.assignee.loadError')}
          </Text>
        ) : null}
        {!error && shown.length === 0 ? (
          <StateView
            inline
            loading={loading}
            empty={t('crm.assignee.noMatches')}
            emptyIcon="person-search"
          />
        ) : null}
      </TabSheet>
    </YStack>
  );
}
