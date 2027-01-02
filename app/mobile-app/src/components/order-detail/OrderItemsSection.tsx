import { useCallback, useEffect, useState } from 'react';
import { MaterialIcons } from '@expo/vector-icons';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { Text, YStack } from 'tamagui';
import { logs } from '@duncit/logs';
import {
  canReportItemIssue,
  openItemTicket,
  SUPPORT_FLAGS,
  type OrderItemTicketRef,
  type ReportableLine,
} from '@duncit/utils';

import { DuncitButton } from '@/components/DuncitButton';
import { MyOrderItemTicketsDocument } from '@/graphql/item-issue';
import { useFeatureFlag } from '@/hooks/useFeatureFlag';
import type { OrderDetail } from '@/hooks/useOrderDetail';
import { useThemeColors } from '@/hooks/useThemeColors';
import { useTranslation } from '@/hooks/useTranslation';
import type { RootStackParamList } from '@/navigation/types';
import { graphqlRequest } from '@/services/graphql.client';
import { ItemIssueSheet } from './ItemIssueSheet';
import { OrderItemsCard } from './OrderItemsCard';

/**
 * The order's items, each with "Report a problem" — or a way back to the ticket
 * still open for it. mWeb twin: order-detail-page/OrderItemsSection.
 */
export function OrderItemsSection({ order }: Readonly<{ order: OrderDetail }>) {
  const { t } = useTranslation();
  const { color: ink } = useThemeColors();
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const [tickets, setTickets] = useState<OrderItemTicketRef[]>([]);
  const [loadFailed, setLoadFailed] = useState(false);
  const [reporting, setReporting] = useState<ReportableLine | null>(null);
  const ticketOpenOn = useFeatureFlag(SUPPORT_FLAGS.TICKET_OPEN, true);
  const canReport = ticketOpenOn && canReportItemIssue(order);

  const load = useCallback(async () => {
    try {
      const data = await graphqlRequest(
        MyOrderItemTicketsDocument,
        { order_id: order.id },
        { auth: true },
      );
      setTickets(data.myOrderItemTickets);
      setLoadFailed(false);
    } catch (error) {
      logs.mobileApp.error('order-item-tickets', 'load', { error });
      setLoadFailed(true);
    }
  }, [order.id]);

  useEffect(() => {
    load();
  }, [load]);

  const openTicket = (ticketId: string) => navigation.navigate('TicketDetails', { ticketId });

  const lineAction = (line: ReportableLine) => {
    const ticket = openItemTicket(tickets, line);
    if (ticket) {
      return (
        <DuncitButton
          label={t('mweb.itemIssue.viewTicket', { vars: { ticketNo: ticket.ticket_no } })}
          variant="outline"
          size="sm"
          testID={`item-ticket-${line.product_id}`}
          onPress={() => openTicket(ticket.id)}
        />
      );
    }
    if (!canReport) return null;
    return (
      <DuncitButton
        label={t('mweb.itemIssue.report')}
        accessibilityLabel={t('mweb.itemIssue.reportItem', { vars: { name: line.name } })}
        variant="outline"
        size="sm"
        icon={<MaterialIcons name="report-problem" size={16} color={ink} />}
        testID={`item-report-${line.product_id}`}
        onPress={() => setReporting(line)}
      />
    );
  };

  return (
    <YStack gap={8}>
      {loadFailed ? (
        <Text testID="item-tickets-error" role="alert" fontSize={13} color="$warning">
          {t('mweb.itemIssue.loadFailed')}
        </Text>
      ) : null}
      <OrderItemsCard order={order} lineAction={lineAction} />
      {reporting ? (
        <ItemIssueSheet
          orderId={order.id}
          orderNo={order.order_no}
          line={reporting}
          onClose={() => setReporting(null)}
          onSent={(ticketId) => {
            setReporting(null);
            load();
            openTicket(ticketId);
          }}
        />
      ) : null}
    </YStack>
  );
}
