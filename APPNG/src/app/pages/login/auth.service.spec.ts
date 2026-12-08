import { provideHttpClient } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { AuthService } from './auth.service';

describe('AuthService', () => {
  let auth: AuthService;

  beforeEach(() => {
    sessionStorage.clear();
    TestBed.configureTestingModule({
      providers: [provideRouter([]), provideHttpClient()],
    });
    auth = TestBed.inject(AuthService);
  });

  afterEach(() => sessionStorage.clear());

  it('tracks session state from the stored token', () => {
    expect(auth.signedIn()).toBe(false);
    expect(auth.hasSession()).toBe(false);
    auth.setToken('token-demo');
    expect(auth.hasSession()).toBe(true);
  });

  it('clears the session on signOut', () => {
    auth.setToken('token-demo');
    auth.signOut();
    expect(auth.hasSession()).toBe(false);
    expect(auth.signedIn()).toBe(false);
  });
});
