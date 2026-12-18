import { useState } from 'react';
import { useNavigation, type NavigationProp } from '@react-navigation/native';

import type { CallLead } from '@/features/calls/callLine';
import type { LeadKind } from '@/features/leads/leadKinds';
import {
  STRATEGIC_LEAD_KIND,
  type StrategicContactRow,
  type StrategicEntity,
} from '@/features/strategic/strategicTypes';
import type { AppStackParamList } from '@/navigation/types';
import { AiCallSheet } from '@/screens/call/AiCallSheet';
import { EmailComposeModal } from '../contacts/EmailComposeModal';
import { TabAlert } from '../TabAlert';
import { ContactSheet, type ContactRequest } from './ContactSheet';
import { useOpenLead } from './StrategicLinks';

interface Writing {
  kind: LeadKind;
  id: string;
  displayName: string;
  email: string;
}

/** `leadId` is the partner's own lead; the sheet offers none of this without one. */
const callOf = (leadId: string, entity: StrategicEntity, contact: StrategicContactRow) => ({
  kind: STRATEGIC_LEAD_KIND[entity.entity_type],
  leadId,
  to: contact.phone,
  leadName: entity.name,
  contactName: contact.name || entity.name,
});

interface Props {
  /** Whose contacts to open; null keeps the sheet closed. */
  entityId: string | null;
  onClose: () => void;
}

/**
 * A partner's contacts with the CRM's own call, AI call and email, each logged
 * on the partner's lead. The contact sheet closes before the next one opens: a
 * phone shows one sheet at a time.
 */
export function PartnerContact({ entityId, onClose }: Readonly<Props>) {
  const navigation = useNavigation<NavigationProp<AppStackParamList>>();
  const openLead = useOpenLead();
  const [aiCall, setAiCall] = useState<CallLead | null>(null);
  const [writing, setWriting] = useState<Writing | null>(null);
  const [result, setResult] = useState<{ message: string; ok: boolean } | null>(null);

  const call: ContactRequest = (id, entity, contact) => {
    onClose();
    const { leadId, ...line } = callOf(id, entity, contact);
    navigation.navigate('Call', { ...line, id: leadId });
  };
  const callWithAi: ContactRequest = (id, entity, contact) => {
    onClose();
    setAiCall(callOf(id, entity, contact));
  };
  const write: ContactRequest = (id, entity, contact) => {
    onClose();
    setResult(null);
    const { kind, contactName } = callOf(id, entity, contact);
    setWriting({ kind, id, displayName: contactName, email: contact.email });
  };

  return (
    <>
      {result ? (
        <TabAlert
          tone={result.ok ? 'success' : 'danger'}
          onClose={() => setResult(null)}
          testID="strategic-email-result"
        >
          {result.message}
        </TabAlert>
      ) : null}
      {entityId ? (
        <ContactSheet
          key={entityId}
          entityId={entityId}
          onClose={onClose}
          onOpenLead={(leadId, type) => {
            onClose();
            openLead(leadId, type);
          }}
          onCall={call}
          onAiCall={callWithAi}
          onEmail={write}
        />
      ) : null}
      <AiCallSheet lead={aiCall} onClose={() => setAiCall(null)} />
      {writing ? (
        <EmailComposeModal
          kind={writing.kind}
          id={writing.id}
          target={writing}
          onClose={() => setWriting(null)}
          onResult={(message, ok) => setResult({ message, ok })}
        />
      ) : null}
    </>
  );
}
