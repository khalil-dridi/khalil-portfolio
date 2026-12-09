import { ComponentFixture, TestBed } from '@angular/core/testing';
import { EmailJSResponseStatus } from '@emailjs/browser';
import { of } from 'rxjs';
import { ProfileService } from '../../profile/data-access/profile.service';
import { PublicProfile } from '../../profile/data-access/profile.models';
import { ContactEmailService } from './contact-email.service';
import { Contact } from './contact';
import { isolateTestLanguage } from '../../../../../test-support/test-language';

describe('Contact', () => {
  isolateTestLanguage('en');
  let fixture: ComponentFixture<Contact>;
  let profileApi: jasmine.SpyObj<ProfileService>;
  let emailApi: jasmine.SpyObj<ContactEmailService>;
  const profile: PublicProfile = {
    firstName: 'Khalil', lastName: 'Dridi', professionalTitle: 'Engineer', biography: null,
    email: ' khalil@example.test ', phone: null, location: 'Tunis', profileImageUrl: null,
    resumeUrl: null, cloudinaryCloudName: null, githubUrl: 'https://github.com/khalil',
    linkedinUrl: 'https://linkedin.com/in/khalil', availability: true,
  };

  beforeEach(async () => {
    profileApi = jasmine.createSpyObj<ProfileService>('ProfileService', ['getPublicProfile']);
    profileApi.getPublicProfile.and.returnValue(of(profile));
    emailApi = jasmine.createSpyObj<ContactEmailService>('ContactEmailService', ['send']);
    emailApi.send.and.returnValue(Promise.resolve(new EmailJSResponseStatus(200, 'OK')));
    await TestBed.configureTestingModule({
      imports: [Contact],
      providers: [
        { provide: ProfileService, useValue: profileApi },
        { provide: ContactEmailService, useValue: emailApi },
      ],
    }).compileComponents();
    fixture = TestBed.createComponent(Contact);
    fixture.detectChanges();
  });

  it('loads dynamic profile details and social links', () => {
    const text = fixture.nativeElement.textContent as string;
    expect(profileApi.getPublicProfile).toHaveBeenCalledTimes(1);
    expect(text).toContain('khalil@example.test');
    expect(fixture.nativeElement.querySelector('a[href="https://github.com/khalil"]')).not.toBeNull();
    expect(fixture.nativeElement.querySelector('a[href="https://linkedin.com/in/khalil"]')).not.toBeNull();
    expect(fixture.nativeElement.querySelector('.send-button')?.disabled).toBeFalse();
  });

  it('sends valid trimmed template parameters and resets only after success', async () => {
    const component = fixture.componentInstance;
    component.form.setValue({
      name: ' Ada Lovelace ', email: 'ada@example.test',
      subject: ' Collaboration ', message: ' I would like to discuss a backend opportunity. ',
    });

    submitForm();
    fixture.detectChanges();
    expect(component.submissionState()).toBe('loading');
    expect(fixture.nativeElement.querySelector('.send-button').disabled).toBeTrue();
    await fixture.whenStable();
    fixture.detectChanges();

    expect(emailApi.send).toHaveBeenCalledOnceWith({
      name: 'Ada Lovelace', email: 'ada@example.test',
      subject: 'Collaboration', message: 'I would like to discuss a backend opportunity.',
    });
    expect(component.submissionState()).toBe('success');
    expect(component.form.getRawValue()).toEqual({ name: '', email: '', subject: '', message: '' });
    expect(fixture.nativeElement.querySelector('[role="status"]')?.textContent).toContain('Your message has been sent');
  });

  it('preserves values and announces an EmailJS failure', async () => {
    emailApi.send.and.returnValue(Promise.reject(new Error('EmailJS unavailable')));
    const component = fixture.componentInstance;
    const values = { name: 'Ada', email: 'ada@example.test', subject: 'Hello', message: 'This message is long enough to send.' };
    component.form.setValue(values);

    submitForm();
    await fixture.whenStable();
    fixture.detectChanges();

    expect(component.submissionState()).toBe('error');
    expect(component.form.getRawValue()).toEqual(values);
    expect(fixture.nativeElement.querySelector('[role="alert"]')?.textContent).toContain('Your entries are preserved');
    expect(fixture.nativeElement.querySelector('.send-button').disabled).toBeFalse();
  });

  it('shows loading and prevents duplicate requests while sending', async () => {
    let finishSending!: (value: EmailJSResponseStatus) => void;
    emailApi.send.and.returnValue(new Promise((resolve) => { finishSending = resolve; }));
    const component = fixture.componentInstance;
    component.form.setValue({ name: 'Ada', email: 'ada@example.test', subject: 'Hello', message: 'This message is long enough to send.' });

    submitForm();
    fixture.detectChanges();
    expect(component.submissionState()).toBe('loading');
    expect(fixture.nativeElement.textContent).toContain('Sending your message');
    expect(fixture.nativeElement.querySelector('.send-button').disabled).toBeTrue();
    await component.sendMessage();
    expect(emailApi.send).toHaveBeenCalledTimes(1);

    finishSending(new EmailJSResponseStatus(200, 'OK'));
    await fixture.whenStable();
    fixture.detectChanges();
    expect(component.submissionState()).toBe('success');
  });

  it('keeps existing required, email, length, and message validation', () => {
    const component = fixture.componentInstance;
    submitForm();
    fixture.detectChanges();

    expect(component.form.invalid).toBeTrue();
    expect(component.fieldInvalid('name')).toBeTrue();
    expect(component.fieldInvalid('email')).toBeTrue();
    expect(component.fieldInvalid('subject')).toBeTrue();
    expect(component.fieldInvalid('message')).toBeTrue();
    expect(emailApi.send).not.toHaveBeenCalled();
    expect(fixture.nativeElement.textContent).toContain('Enter your name');

    component.form.setValue({ name: 'Ada', email: 'not-an-email', subject: 'Hello', message: 'Too short' });
    component.form.markAllAsTouched();
    fixture.detectChanges();
    expect(component.fieldInvalid('email')).toBeTrue();
    expect(component.fieldInvalid('message')).toBeTrue();
  });

  it('does not require the profile email to send a message', async () => {
    fixture.componentInstance.profile.set({ ...profile, email: null });
    fixture.componentInstance.form.setValue({ name: 'Ada', email: 'ada@example.test', subject: 'Hello', message: 'This message is long enough to send.' });
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('.send-button').disabled).toBeFalse();
    await fixture.componentInstance.sendMessage();
    expect(emailApi.send).toHaveBeenCalledTimes(1);
  });

  function submitForm(): void {
    fixture.nativeElement.querySelector('form').dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
  }
});
