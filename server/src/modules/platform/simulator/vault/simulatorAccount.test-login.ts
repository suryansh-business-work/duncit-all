import { GraphQLError } from 'graphql';
import type { SimulatorActor } from '../access/simulatorAccess.service';
import { SimulatorApplicationModel } from '../registry/simulatorApplication.model';
import { simulatorApplicationService } from '../registry/simulatorApplication.service';
import { SimulatorDeviceModel } from '../registry/simulatorDevice.model';
import { simulatorSessionService } from '../sessions/simulatorSession.service';
import { badInput, conflict } from '../simulator.errors';
import { ALL_APPLICATIONS } from './simulatorAccount.place';
import { simulatorAccountService } from './simulatorAccount.service';
import type { AccountPub } from './simulatorAccount.pub';

const hasEnded = (error: unknown): boolean => error instanceof GraphQLError && error.extensions.reason === 'SESSION_ENDED';

/** Where an account is tried: its own application, or for a shared one the first this actor may open that signs in its way. */
async function applicationIdFor(account: AccountPub, actor: SimulatorActor): Promise<string | undefined> {
  const { application_key, environment, auth_type } = account;
  if (application_key !== ALL_APPLICATIONS) {
    const own = await SimulatorApplicationModel.findOne({ key: application_key, environment }).select('_id').lean();
    return own ? String(own._id) : undefined;
  }
  const open = await simulatorApplicationService.launchable(actor, environment);
  return open.find(({ auth_types }) => auth_types.includes(auth_type))?.id;
}

/** Tries an account for real: a browser, the application's own sign-in screen, and away again. */
export async function testAccountSignIn(id: string, actor: SimulatorActor): Promise<AccountPub> {
  const account = await simulatorAccountService.get(id, actor);
  if (account.auth_type === 'GUEST' || account.auth_type === 'HUMAN_ASSISTED') throw badInput('This account is signed in by a person, so it cannot be tested.', 'auth_type');
  const [applicationId, device] = await Promise.all([
    applicationIdFor(account, actor),
    SimulatorDeviceModel.findOne({ archived: false, browser: 'CHROMIUM' }).sort({ is_system: -1, width: 1 }),
  ]);
  if (!applicationId || !device) throw conflict('There is no application or device to test this account with.', 'NOT_READY');
  const session = await simulatorSessionService.launch(
    { application_id: applicationId, device_id: String(device._id), account_id: id, mode: 'MANUAL', confirm_production: true },
    actor
  );
  // A launch whose sign-in broke has closed itself already (simulatorSession.service).
  try {
    await simulatorSessionService.close(session.id, actor);
  } catch (error) {
    if (!hasEnded(error)) throw error;
  }
  return simulatorAccountService.get(id, actor);
}
