import { DOCUMENT } from '@angular/common';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { of, throwError } from 'rxjs';
import { ProfileService } from '../../profile/data-access/profile.service';
import { PublicProfile } from '../../profile/data-access/profile.models';
import { Contact } from './contact';

describe('Contact', () => {
  let fixture: ComponentFixture<Contact>;
  let api: jasmine.SpyObj<ProfileService>;
  const location = { href: '' };
  const profile: PublicProfile = {
    firstName: 'Khalil', lastName: 'Dridi', professionalTitle: 'Engineer', biography: null,
    email: ' khalil@example.test ', phone: null, location: 'Tunis', profileImageUrl: null,
    resumeUrl: null, cloudinaryCloudName: null, githubUrl: 'https://github.com/khalil',
    linkedinUrl: 'https://linkedin.com/in/khalil', availability: true,
  };

  beforeEach(async () => {
    location.href = '';
    api = jasmine.createSpyObj<ProfileService>('ProfileService', ['getPublicProfile']);
    api.getPublicProfile.and.returnValue(of(profile));
    await TestBed.configureTestingModule({
      imports: [Contact],
      providers: [
        { provide: ProfileService, useValue: api },
        { provide: DOCUMENT, useValue: documentWithView({ location }) },
      ],
    }).compileComponents();
    fixture = TestBed.createComponent(Contact);
    fixture.detectChanges();
  });

  it('loads public contact details and social links', () => {
    const text = fixture.nativeElement.textContent as string;
    expect(text).toContain('khalil@example.test');
    expect(fixture.nativeElement.querySelector('a[href="https://github.com/khalil"]')).not.toBeNull();
    expect(fixture.nativeElement.querySelector('a[href="https://linkedin.com/in/khalil"]')).not.toBeNull();
    expect(fixture.nativeElement.querySelector('.send-button')?.disabled).toBeFalse();
  });

  it('marks invalid fields and does not launch mail when the form is incomplete', () => {
    const component = fixture.componentInstance;
    fixture.nativeElement.querySelector('form').dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    fixture.detectChanges();

    expect(component.form.invalid).toBeTrue();
    expect(component.fieldInvalid('name')).toBeTrue();
    expect(component.fieldInvalid('email')).toBeTrue();
    expect(component.fieldInvalid('subject')).toBeTrue();
    expect(component.fieldInvalid('message')).toBeTrue();
    expect(fixture.nativeElement.textContent).toContain('Enter your name');
    expect(location.href).toBe('');
    expect(component.emailLaunched()).toBeFalse();
  });

  it('rejects an invalid email and a message that is too short', () => {
    const component = fixture.componentInstance;
    component.form.setValue({ name: 'Ada', email: 'not-an-email', subject: 'Hello', message: 'too short' });
    component.form.markAllAsTouched();
    fixture.detectChanges();
    expect(component.fieldInvalid('email')).toBeTrue();
    expect(component.fieldInvalid('message')).toBeTrue();
    component.sendMessage();
    expect(location.href).toBe('');
  });

  it('opens a mailto link with the trimmed message body', () => {
    const component = fixture.componentInstance;
    component.form.setValue({
      name: ' Ada Lovelace ',
      email: 'ada@example.test',
      subject: ' Collaboration ',
      message: ' I would like to discuss a backend opportunity. ',
    });
    fixture.nativeElement.querySelector('form').dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    fixture.detectChanges();

    expect(component.emailLaunched()).toBeTrue();
    expect(location.href).toContain('mailto:khalil%40example.test');
    expect(location.href).toContain('subject=Collaboration');
    expect(decodeURIComponent(location.href)).toContain('Ada Lovelace');
    expect(fixture.nativeElement.textContent).toContain('Your email app should open');
  });

  it('does not launch mail when the window is unavailable', () => {
    TestBed.resetTestingModule();
    api.getPublicProfile.and.returnValue(of(profile));
    TestBed.configureTestingModule({
      imports: [Contact],
      providers: [
        { provide: ProfileService, useValue: api },
        { provide: DOCUMENT, useValue: documentWithView(null) },
      ],
    });
    const isolated = TestBed.createComponent(Contact);
    isolated.detectChanges();
    isolated.componentInstance.form.setValue({
      name: 'Ada', email: 'ada@example.test', subject: 'Hello',
      message: 'This message is long enough to send.',
    });
    isolated.componentInstance.sendMessage();
    expect(isolated.componentInstance.emailLaunched()).toBeFalse();
  });

  it('blocks send when the public profile has no recipient email', () => {
    TestBed.resetTestingModule();
    api.getPublicProfile.and.returnValue(of({ ...profile, email: '  ' }));
    TestBed.configureTestingModule({
      imports: [Contact],
      providers: [
        { provide: ProfileService, useValue: api },
        { provide: DOCUMENT, useValue: documentWithView({ location }) },
      ],
    });
    const isolated = TestBed.createComponent(Contact);
    isolated.detectChanges();
    isolated.componentInstance.form.setValue({
      name: 'Ada', email: 'ada@example.test', subject: 'Hello',
      message: 'This message is long enough to send.',
    });
    isolated.componentInstance.sendMessage();
    expect(isolated.componentInstance.profileError()).toBeTrue();
    expect(isolated.componentInstance.emailLaunched()).toBeFalse();
    expect(location.href).toBe('');
  });

  it('shows a configuration notice when the public profile request fails', () => {
    TestBed.resetTestingModule();
    api.getPublicProfile.and.returnValue(throwError(() => new Error('offline')));
    TestBed.configureTestingModule({
      imports: [Contact],
      providers: [
        { provide: ProfileService, useValue: api },
        { provide: DOCUMENT, useValue: documentWithView({ location }) },
      ],
    });
    const isolated = TestBed.createComponent(Contact);
    isolated.detectChanges();
    expect(isolated.componentInstance.loading()).toBeFalse();
    expect(isolated.componentInstance.profileError()).toBeTrue();
    expect(isolated.nativeElement.textContent).toContain('Email contact is not configured');
    expect(isolated.nativeElement.querySelector('.send-button')?.disabled).toBeTrue();
  });

  function documentWithView(defaultView: { location?: { href: string } } | null) {
    return new Proxy(document, {
      get(target, property) {
        if (property === 'defaultView') return defaultView;
        const value = Reflect.get(target, property, target);
        return typeof value === 'function' ? value.bind(target) : value;
      },
    });
  }
});
