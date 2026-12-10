import { HttpErrorResponse } from '@angular/common/http';
import { ChangeDetectorRef, Component, ElementRef, OnDestroy, ViewChild, inject } from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router } from '@angular/router';
import { AuthService } from './auth.service';
import { LoginDto } from './models/login.dto';
import { ApiResponse } from '../../shared/models/response.type';
import { LoginResponseDto } from './models/login.response.dto';
import { Codigos } from '../../shared/enum/codigos.enum';
import { ToastService } from '../../core/toast.service';
import { transformInputToUpperCase } from '../../shared/functions/input.functions';

@Component({
  selector: 'app-login',
  imports: [ReactiveFormsModule],
  templateUrl: './login.component.html',
  styleUrl: './login.component.css',
  host: {
    '(window:blur)': 'hideCredential()',
  },
})
export class LoginComponent implements OnDestroy {

  transformToUpperCase = transformInputToUpperCase

  readonly toastService = inject(ToastService);
  private readonly changeDetectorRef = inject(ChangeDetectorRef);

  @ViewChild('credentialInput') private credentialInput?: ElementRef<HTMLInputElement>;
  
  loginForm: FormGroup;

  showCredential = false;
  formError = '';
  error = '';

  constructor(private readonly authService: AuthService, private readonly router: Router) {
    
    /**
     * Inicialización del formulario de login
     */
    this.loginForm = new FormGroup({
      username: new FormControl('', [Validators.required]),
      credential: new FormControl('', [Validators.required])
    });
  }

  toggleCredentialVisibility(): void {
    this.showCredential = !this.showCredential;
  }

  hideCredential(): void {
    this.showCredential = false;
    this.applyCredentialMaskToDom();
    this.changeDetectorRef.detectChanges();
    this.applyCredentialMaskToDom();
  }

  ngOnDestroy(): void {
    this.showCredential = false;
    this.applyCredentialMaskToDom();
  }

  submit(): void {
    this.formError = '';
    this.hideCredential();

    if (!this.isCredentialMaskedInDom()) {
      return;
    }

    if(this.loginForm.invalid) return; 
    
    const loginDto : LoginDto = {
      username: this.loginForm.value.username,
      password: this.loginForm.value.credential
    };

    this.authService.login(loginDto).subscribe({
      next: (response: ApiResponse<LoginResponseDto>) => {
        if(response.codigo === Codigos.EXITO){
          this.authService.setToken(response.body!.token);
          this.toastService.success('Inicio de sesión exitoso');

          void this.router.navigateByUrl('/dashboard');
        }else{
          this.error = response.msg;
          this.toastService.error(response.msg);
        }
      },
      error: (error: HttpErrorResponse) => {
        if ((error?.url ?? '').includes('/csrf')) {
          this.toastService.error('No se pudo iniciar sesión');
        }
      }
    })
  }

  private applyCredentialMaskToDom(): void {
    const input = this.credentialInput?.nativeElement;
    if (input) {
      input.type = 'password';
    }
  }

  private isCredentialMaskedInDom(): boolean {
    return this.credentialInput?.nativeElement.type === 'password';
  }
}
