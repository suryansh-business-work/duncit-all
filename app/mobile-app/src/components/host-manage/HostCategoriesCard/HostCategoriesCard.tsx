import { useEffect, useState } from 'react';
import { MaterialIcons } from '@expo/vector-icons';
import { Text, XStack, YStack } from 'tamagui';

import { HostSectionHeader } from '@/components/host-manage/HostSectionHeader';
import { RowGroup } from '@/components/host-manage/RowGroup';
import { MyHostCategoriesDocument } from '@/graphql/host-request';
import { useThemeColors } from '@/hooks/useThemeColors';
import { useTranslation } from '@/hooks/useTranslation';
import { graphqlRequest } from '@/services/graphql.client';

interface HostCategory {
  super_category_name: string;
  category_name: string;
  sub_category_name: string;
}

function CategoryRow({ category }: Readonly<{ category: HostCategory }>) {
  const { primary, success } = useThemeColors();
  // The most specific name leads; the path it sits under follows.
  const [title, ...parents] = [
    category.sub_category_name,
    category.category_name,
    category.super_category_name,
  ].filter(Boolean);
  return (
    <XStack
      testID="host-category-row"
      alignItems="center"
      gap={12}
      paddingHorizontal={16}
      paddingVertical={12}
    >
      <MaterialIcons name="category" size={22} color={primary} />
      <YStack flex={1}>
        <Text fontSize={15} fontWeight="600" color="$color">
          {title}
        </Text>
        {parents.length > 0 ? (
          <Text fontSize={13} color="$muted">
            {parents.reverse().join(' · ')}
          </Text>
        ) : null}
      </YStack>
      <MaterialIcons name="check-circle" size={22} color={success} />
    </XStack>
  );
}

/**
 * Host Studio: the categories this host is approved to operate in, one ticked
 * row each. Renders null when the host holds none (or the query fails).
 * mWeb twin: host-apply-page/HostCategoriesCard.
 */
export function HostCategoriesCard() {
  const { t } = useTranslation();
  const [categories, setCategories] = useState<HostCategory[]>([]);

  useEffect(() => {
    let alive = true;
    graphqlRequest(MyHostCategoriesDocument, undefined, { auth: true })
      .then((res) => alive && setCategories(res.myHost?.host_categories ?? []))
      .catch(() => alive && setCategories([]));
    return () => {
      alive = false;
    };
  }, []);

  if (categories.length === 0) return null;

  return (
    <YStack testID="host-categories-card" gap={12}>
      <HostSectionHeader
        testID="host-categories-card-title"
        title={t('mweb.hostManage.yourHostingCategories')}
      />
      <RowGroup rise>
        {categories.map((category) => (
          <CategoryRow
            key={[
              category.super_category_name,
              category.category_name,
              category.sub_category_name,
            ].join('|')}
            category={category}
          />
        ))}
      </RowGroup>
    </YStack>
  );
}
