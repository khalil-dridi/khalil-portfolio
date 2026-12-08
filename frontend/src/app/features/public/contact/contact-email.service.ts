import { Injectable } from '@angular/core';
import emailjs, { EmailJSResponseStatus } from '@emailjs/browser';
import { CONTACT_EMAILJS_CONFIG } from './contact-email.config';

export interface ContactEmailParams {
  [key: string]: string;
  name: string;
  email: string;
  subject: string;
  message: string;
}

@Injectable({ providedIn: 'root' })
export class ContactEmailService {
  send(params: ContactEmailParams): Promise<EmailJSResponseStatus> {
    const { serviceId, templateId, publicKey, rateLimitId, rateLimitMs } = CONTACT_EMAILJS_CONFIG;
    return emailjs.send(serviceId, templateId, params, {
      publicKey,
      limitRate: { id: rateLimitId, throttle: rateLimitMs },
    });
  }
}
