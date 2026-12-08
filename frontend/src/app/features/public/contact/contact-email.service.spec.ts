import emailjs, { EmailJSResponseStatus } from '@emailjs/browser';
import { TestBed } from '@angular/core/testing';
import { CONTACT_EMAILJS_CONFIG } from './contact-email.config';
import { ContactEmailParams, ContactEmailService } from './contact-email.service';

describe('ContactEmailService', () => {
  let service: ContactEmailService;
  const params: ContactEmailParams = {
    name: 'Ada Lovelace',
    email: 'ada@example.test',
    subject: 'Portfolio inquiry',
    message: 'I would like to discuss a project opportunity.',
  };

  beforeEach(() => {
    TestBed.configureTestingModule({});
    service = TestBed.inject(ContactEmailService);
  });

  it('sends the configured template parameters with the public key and SDK throttle', async () => {
    const response = new EmailJSResponseStatus(200, 'OK');
    const send = spyOn(emailjs, 'send').and.returnValue(Promise.resolve(response));

    await expectAsync(service.send(params)).toBeResolvedTo(response);

    expect(send).toHaveBeenCalledOnceWith(
      CONTACT_EMAILJS_CONFIG.serviceId,
      CONTACT_EMAILJS_CONFIG.templateId,
      params,
      {
        publicKey: CONTACT_EMAILJS_CONFIG.publicKey,
        limitRate: { id: CONTACT_EMAILJS_CONFIG.rateLimitId, throttle: 10_000 },
      },
    );
  });

  it('passes SDK failures back to the caller', async () => {
    const failure = new Error('EmailJS unavailable');
    spyOn(emailjs, 'send').and.returnValue(Promise.reject(failure));

    await expectAsync(service.send(params)).toBeRejectedWith(failure);
  });
});
