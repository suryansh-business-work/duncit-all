import { CREATE_POD_MONEY_STEP, CREATE_POD_WHERE_STEP } from '@duncit/utils';

import { WhatStep } from '../steps/WhatStep';
import { WhereWhenStep } from '../steps/WhereWhenStep';
import { MoneyStep } from '../steps/MoneyStep';
import { DetailsStep } from '../steps/DetailsStep';
import { AssignHostsField } from '../AssignHostsField';
import type { CreatePodStepperProps } from './types';
import type { CreatePodFormState } from './useCreatePodForm';
import type { useCreatePodScope } from './useCreatePodScope';

interface Props {
  props: Readonly<CreatePodStepperProps>;
  state: CreatePodFormState;
  scope: ReturnType<typeof useCreatePodScope>;
}

/** The step on screen, given what each step needs from the stepper. Its own
 * file so the stepper stays a shell (the 200-line ceiling). */
export function StepPage({ props, state, scope }: Readonly<Props>) {
  const { form, step, showProducts, hosts, setHosts } = state;
  const { clubAdmin, venues, finance, hostCategories } = props;
  const pinnedClub = clubAdmin?.club ?? null;
  switch (step) {
    case 0:
      return (
        <WhatStep
          form={form}
          hostCategories={hostCategories}
          categoryIcons={props.categoryIcons}
          clubs={props.clubs}
          pinnedClub={!!pinnedClub}
          venues={venues}
          pickedVenueId={props.pickedVenueId}
        />
      );
    case CREATE_POD_WHERE_STEP:
      return (
        <WhereWhenStep
          form={form}
          clubs={scope.clubsForLocation}
          cityClubs={scope.clubsInCity}
          locations={props.locations}
          venues={venues}
          clubVenueIds={scope.clubVenueIds}
          currencySymbol={finance.currency_symbol}
          pinnedVenueId={props.pinnedVenueId}
          pickedVenueId={props.pickedVenueId}
          venueNotice={scope.venueNotice}
          spots={scope.spots}
          offerMinGuests={scope.offerMinGuests}
          pinnedClub={pinnedClub}
        />
      );
    case CREATE_POD_MONEY_STEP:
      return (
        <MoneyStep
          form={form}
          venues={venues}
          sendsOffer={scope.sendsOffer}
          quote={scope.venueQuote}
          products={scope.availableProducts}
          showProducts={showProducts}
          finance={finance}
          pricing={scope.pricing}
          venueNotice={scope.venueNotice}
          forClubAdmin={!!clubAdmin}
        />
      );
    default:
      return (
        <DetailsStep
          form={form}
          hostCategories={hostCategories}
          clubs={props.clubs}
          venues={venues}
          currencySymbol={finance.currency_symbol}
          onEdit={state.flow.goTo}
          showTerms={!clubAdmin}
          payout={scope.venueQuote.payout}
          assignHosts={
            clubAdmin ? (
              <AssignHostsField hosts={hosts} onChange={setHosts} search={clubAdmin.searchHosts} />
            ) : null
          }
        />
      );
  }
}
