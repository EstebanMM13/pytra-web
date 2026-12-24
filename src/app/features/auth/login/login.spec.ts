import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { provideTranslateService } from '@ngx-translate/core';
import { of, throwError } from 'rxjs';
import { AuthService } from '../../../core/services/auth.service';
import { NativeOAuthService } from '../../../core/services/native-oauth.service';
import { DemoTourService } from '../../../shared/tour/demo-tour.service';
import { Login } from './login';

describe('Login', () => {
  const tour = { start: vi.fn() };
  const auth = { demoLogin: vi.fn(), login: vi.fn() };

  function setup() {
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        provideTranslateService(),
        { provide: AuthService, useValue: auth },
        { provide: NativeOAuthService, useValue: {} },
        { provide: DemoTourService, useValue: tour },
      ],
    });
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    return { login: TestBed.createComponent(Login).componentInstance, navigate };
  }

  beforeEach(() => vi.clearAllMocks());

  it('starts the guided tour on getting into the demo', () => {
    auth.demoLogin.mockReturnValue(of({}));
    const { login, navigate } = setup();
    login.tryDemo();
    expect(tour.start).toHaveBeenCalled();
    expect(navigate).toHaveBeenCalledWith(['/dashboard']);
  });

  it('has no tour for a real account nor a demo that could not start', () => {
    auth.demoLogin.mockReturnValue(throwError(() => ({ status: 404 })));
    auth.login.mockReturnValue(of({}));
    const { login } = setup();
    login.tryDemo();
    login.form.setValue({ identifier: 'ana', password: 'secret' });
    login.submit();
    expect(tour.start).not.toHaveBeenCalled();
  });
});
