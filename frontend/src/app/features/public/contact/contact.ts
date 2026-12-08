import { Component, DestroyRef, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ProfileService } from '../../profile/data-access/profile.service';
import { PublicProfile } from '../../profile/data-access/profile.models';
import { ContactEmailService } from './contact-email.service';
import { TranslatePipe } from '../../../core/i18n/translate.pipe';

type SubmissionState = 'initial' | 'loading' | 'success' | 'error';

@Component({
  selector: 'app-contact',
  imports: [ReactiveFormsModule, TranslatePipe],
  templateUrl: './contact.html',
})
export class Contact {
  private readonly fb = inject(FormBuilder);
  private readonly profileService = inject(ProfileService);
  private readonly contactEmail = inject(ContactEmailService);
  private readonly destroyRef = inject(DestroyRef);

  readonly profile = signal<PublicProfile | null>(null);
  readonly loading = signal(true);
  readonly profileError = signal(false);
  readonly submissionState = signal<SubmissionState>('initial');
  readonly form = this.fb.nonNullable.group({
    name: ['', [Validators.required, Validators.maxLength(120)]],
    email: ['', [Validators.required, Validators.email, Validators.maxLength(254)]],
    subject: ['', [Validators.required, Validators.maxLength(180)]],
    message: ['', [Validators.required, Validators.minLength(20), Validators.maxLength(5000)]],
  });

  constructor() {
    this.profileService.getPublicProfile().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (profile) => { this.profile.set(profile); this.loading.set(false); },
      error: () => { this.profileError.set(true); this.loading.set(false); },
    });
  }

  async sendMessage(): Promise<void> {
    if (this.submissionState() === 'loading') return;
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }

    const { name, email, subject, message } = this.form.getRawValue();
    this.submissionState.set('loading');
    try {
      await this.contactEmail.send({
        name: name.trim(),
        email: email.trim(),
        subject: subject.trim(),
        message: message.trim(),
      });
      this.form.reset();
      this.submissionState.set('success');
    } catch {
      this.submissionState.set('error');
    }
  }

  fieldInvalid(name: 'name' | 'email' | 'subject' | 'message'): boolean {
    const control = this.form.controls[name];
    return control.invalid && (control.touched || control.dirty);
  }
}
