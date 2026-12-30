import { useSignupWelcomeStore } from '@/stores/signup-welcome.store';

describe('signup welcome store', () => {
  it('remembers a new account and the address it still has to verify, until cleared', () => {
    useSignupWelcomeStore.getState().joined('new@duncit.com');
    expect(useSignupWelcomeStore.getState()).toMatchObject({
      justJoined: true,
      verifyEmail: 'new@duncit.com',
    });
    useSignupWelcomeStore.getState().clear();
    expect(useSignupWelcomeStore.getState()).toMatchObject({
      justJoined: false,
      verifyEmail: null,
    });
  });
});
