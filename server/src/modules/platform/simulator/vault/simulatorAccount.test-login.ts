import { GraphQLError } from 'graphql';
import type { SimulatorActor } from '../access/simulatorAccess.service';
import { SimulatorApplicationModel } from '../registry/simulatorApplication.model';
import { SimulatorDeviceModel } from '../registry/simulatorDevice.model';
import { simulatorSessionService } from '../sessions/simulatorSession.service';
import { badInput, conflict } from '../simulator.errors';
import { simulatorAccountService } from './simulatorAccount.service';
import type { AccountPub } from './simulatorAccount.pub';

const hasEnded = (error: unknown): boolean => error instanceof GraphQLError && error.extensions.reason === 'SESSION_ENDED';

/** Tries an account for real: a browser, the application's own sign-in screen, and away again. */
export async function testAccountSignIn(id: string, actor: SimulatorActor): Promise<AccountPub> {
  const account = await simulatorAccountService.get(id, actor);
  if (account.auth_type === 'GUEST' || account.auth_type === 'HUMAN_ASSISTED') throw badInput('This account is signed in by a person, so it cannot be tested.', 'auth_type');
  const [application, device] = await Promise.all([
    SimulatorApplicationModel.findOne({ key: account.application_key, environment: account.environment }),
    SimulatorDeviceModel.findOne({ archived: false, browser: 'CHROMIUM' }).sort({ is_system: -1, width: 1 }),
  ]);
  if (!application || !device) throw conflict('There is no application or device to test this account with.', 'NOT_READY');
  const session = await simulatorSessionService.launch(
    { application_id: String(application._id), device_id: String(device._id), account_id: id, mode: 'MANUAL', confirm_production: true },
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
