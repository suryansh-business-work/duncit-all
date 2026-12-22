import { Linking } from 'react-native';
import { Text, XStack, YStack } from 'tamagui';
import { useNavigation, type NavigationProp } from '@react-navigation/native';
import { fireAndForget, logs } from '@duncit/logs';

import { ListRow } from '@/components/mobile/ListRow';
import { ListSection } from '@/components/mobile/ListSection';
import { recordTarget } from '@/features/global-search/recordTarget';
import type { AppPage } from '@/features/global-search/pages';
import type { SearchGroup } from '@/features/global-search/useGlobalSearch';
import { useTranslation } from '@/hooks/useTranslation';
import { openNavTarget } from '@/navigation/navTarget';
import type { AppStackParamList } from '@/navigation/types';

interface Props {
  pages: readonly AppPage[];
  groups: readonly SearchGroup[];
}

/** The pages of the CRM menu that fit, then the records the server found, one section per kind of record. */
export function SearchResults({ pages, groups }: Readonly<Props>) {
  const { t } = useTranslation();
  const navigation = useNavigation<NavigationProp<AppStackParamList>>();
  const open = (hit: SearchGroup['hits'][number]) => {
    const target = recordTarget(hit);
    if (target.type === 'lead')
      navigation.navigate('LeadDetail', { kind: target.kind, id: target.id });
    else if (target.type === 'emailTemplate')
      navigation.navigate('EmailTemplateEditor', { id: target.id });
    else if (target.type === 'screen') navigation.navigate(target.screen);
    else
      fireAndForget(
        Linking.openURL(target.url),
        logs.crmApp,
        'crm-app/global-search',
        'open-record',
      );
  };
  return (
    <YStack gap="$3">
      {pages.length > 0 ? (
        <ListSection title={t('shell.globalSearch.pagesHere')} testID="search-pages">
          {pages.map((page) => (
            <ListRow
              key={page.key}
              title={page.label}
              subtitle={page.section}
              icon="description"
              onPress={() => openNavTarget(navigation, page.target)}
              testID={`search-page-${page.key}`}
            />
          ))}
        </ListSection>
      ) : null}
      {groups.map((group) => (
        <ListSection
          key={group.provider}
          title={t(`shell.globalSearch.entity.${group.entity_key}`, {
            defaultValue: group.entity_label,
          })}
          footer={
            group.total > group.hits.length
              ? t('shell.globalSearch.moreFound', {
                  vars: { shown: group.hits.length, total: group.total },
                })
              : undefined
          }
          testID={`search-group-${group.provider}`}
        >
          {group.hits.map((hit) => (
            <ListRow
              key={`${group.provider}:${hit.id}`}
              title={hit.title}
              subtitle={hit.subtitle ?? undefined}
              icon="person-search"
              trailing={
                group.portal === 'crm' ? undefined : (
                  <XStack>
                    <Text color="$muted" fontSize="$2">
                      {group.portal_name}
                    </Text>
                  </XStack>
                )
              }
              onPress={() => open(hit)}
              testID={`search-hit-${group.provider}:${hit.id}`}
            />
          ))}
        </ListSection>
      ))}
    </YStack>
  );
}
