import { useState, type ReactNode } from 'react';
import { useNavigation, type NavigationProp } from '@react-navigation/native';
import { NEARBY_LEAD_KIND, type NearbyAnchorType } from '@duncit/utils';

import type { CallLead } from '@/features/calls/callLine';
import type { LeadKind } from '@/features/leads/leadKinds';
import type { StrategicContactRow } from '@/features/strategic/strategicTypes';
import type { AppStackParamList } from '@/navigation/types';
import { AiCallSheet } from '@/screens/call/AiCallSheet';
import { EmailComposeModal } from '../contacts/EmailComposeModal';
import { TabAlert } from '../TabAlert';
import { useOpenLead } from './StrategicLinks';

/** Whose contact it is. */
interface Owner {
  entity_type: NearbyAnchorType;
  name: string;
}

/** What was asked for a contact, and the owner's lead it is logged on. */
type ContactRequest = (leadId: string, owner: Owner, contact: StrategicContactRow) => void;

/** What an open contact sheet can ask for. */
export interface ContactRequests {
  onOpenLead: (leadId: string, type: NearbyAnchorType) => void;
  onCall: ContactRequest;
  onAiCall: ContactRequest;
  onEmail: ContactRequest;
}

interface Writing {
  kind: LeadKind;
  id: string;
  displayName: string;
  email: string;
}

/** `leadId` is the partner's own lead; the sheet offers none of this without one. */
const callOf = (leadId: string, owner: Owner, contact: StrategicContactRow) => ({
  kind: NEARBY_LEAD_KIND[owner.entity_type],
  leadId,
  to: contact.phone,
  leadName: owner.name,
  contactName: contact.name || owner.name,
});

interface Props {
  /** Closes the contact sheet. */
  onClose: () => void;
  /** The contact sheet while one is open. */
  children: (requests: ContactRequests) => ReactNode;
}

/**
 * A partner's contacts with the CRM's own call, AI call and email, each logged
 * on the partner's lead. The contact sheet closes before the next one opens: a
 * phone shows one sheet at a time.
 */
export function PartnerContact({ onClose, children }: Readonly<Props>) {
  const navigation = useNavigation<NavigationProp<AppStackParamList>>();
  const openLead = useOpenLead();
  const [aiCall, setAiCall] = useState<CallLead | null>(null);
  const [writing, setWriting] = useState<Writing | null>(null);
  const [result, setResult] = useState<{ message: string; ok: boolean } | null>(null);

  const onCall: ContactRequest = (id, owner, contact) => {
    onClose();
    const { leadId, ...line } = callOf(id, owner, contact);
    navigation.navigate('Call', { ...line, id: leadId });
  };
  const onAiCall: ContactRequest = (id, owner, contact) => {
    onClose();
    setAiCall(callOf(id, owner, contact));
  };
  const onEmail: ContactRequest = (id, owner, contact) => {
    onClose();
    setResult(null);
    const { kind, contactName } = callOf(id, owner, contact);
    setWriting({ kind, id, displayName: contactName, email: contact.email });
  };

  const onOpenLead: ContactRequests['onOpenLead'] = (leadId, type) => {
    onClose();
    openLead(leadId, type);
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
      {children({ onOpenLead, onCall, onAiCall, onEmail })}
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
