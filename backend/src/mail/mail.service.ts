import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import * as nodemailer from 'nodemailer';

export type MailTemplate =
  | 'VERIFY_EMAIL'
  | 'RESET_PASSWORD'
  | 'BOOKING_CONFIRMED'
  | 'BOOKING_CANCELLED'
  | 'PROVIDER_STATUS_CHANGED'
  | 'GENERIC_NOTIFICATION';

@Injectable()
export class MailService {
  private readonly logger = new Logger(MailService.name);
  private transporter: nodemailer.Transporter | null = null;

  constructor(private readonly configService: ConfigService) {
    const host = this.configService.get<string>('SMTP_HOST');
    const port = Number(this.configService.get<string>('SMTP_PORT') || 587);
    const user = this.configService.get<string>('SMTP_USER');
    const pass = this.configService.get<string>('SMTP_PASS');

    if (host && user && pass) {
      this.transporter = nodemailer.createTransport({
        host,
        port,
        secure: port === 465,
        auth: { user, pass },
      });
    } else {
      this.logger.warn(
        'SMTP credentials not configured; MailService will log emails to console instead.',
      );
    }
  }

  // Contract signature used by Member 2 (ACC-02, ACC-07) and Member 7 (GEN-01-B)
  async send(
    to: string,
    template: MailTemplate | string,
    data: Record<string, any> = {},
  ): Promise<{ sent: boolean; previewUrl?: string | false }> {
    const { subject, html } = this.renderTemplate(template, data);
    const from =
      this.configService.get<string>('SMTP_FROM') ||
      this.configService.get<string>('MAIL_FROM') ||
      '"Travel Platform" <noreply@travelplatform.com>';

    if (!this.transporter) {
      this.logger.log(
        `[DEV MAIL] To: ${to} | Template: ${template} | Subject: ${subject} | Data: ${JSON.stringify(data)}`,
      );
      return { sent: true };
    }

    try {
      const info = await this.transporter.sendMail({ from, to, subject, html });
      const previewUrl = nodemailer.getTestMessageUrl(info);
      if (previewUrl) {
        this.logger.log(`Email sent to ${to}. Preview URL: ${previewUrl}`);
      }
      return { sent: true, previewUrl };
    } catch (error) {
      this.logger.error(`Failed to send email (${template}) to ${to}`, error);
      return { sent: false };
    }
  }

  private renderTemplate(
    template: string,
    data: Record<string, any>,
  ): { subject: string; html: string } {
    switch (template) {
      case 'VERIFY_EMAIL':
        return {
          subject: 'Verify your Travel Platform email',
          html: `<p>Hello ${this.escapeHtml(data.name ?? 'Traveler')},</p>
                 <p>Click the link below to verify your email address:</p>
                 <p><a href="${this.escapeHtml(data.verifyUrl)}">${this.escapeHtml(data.verifyUrl)}</a></p>`,
        };
      case 'RESET_PASSWORD':
        return {
          subject: 'Reset your Travel Platform password',
          html: `<p>Hello ${this.escapeHtml(data.name ?? 'Traveler')},</p>
                 <p>Use the link below to reset your password (expires soon):</p>
                 <p><a href="${this.escapeHtml(data.resetUrl)}">${this.escapeHtml(data.resetUrl)}</a></p>`,
        };
      case 'BOOKING_CONFIRMED':
        return {
          subject: `Booking Confirmed (${data.reference ?? ''})`,
          html: `<p>Your booking <strong>${this.escapeHtml(data.reference ?? '')}</strong> is confirmed!</p>
                 <p>${this.escapeHtml(data.summary ?? '')}</p>`,
        };
      case 'BOOKING_CANCELLED':
        return {
          subject: `Booking Cancelled (${data.reference ?? ''})`,
          html: `<p>Your booking <strong>${this.escapeHtml(data.reference ?? '')}</strong> has been cancelled.</p>
                 <p>Refund amount: ${this.escapeHtml(data.refundAmount ?? '0')}</p>`,
        };
      case 'PROVIDER_STATUS_CHANGED':
        return {
          subject: data.subject ?? 'Important Update Regarding Your Reservation',
          html: `<p>Hello ${this.escapeHtml(data.name ?? 'Traveler')},</p>
                 <p>${this.escapeHtml(data.message ?? 'There has been a status update to a provider associated with your booking.')}</p>`,
        };
      default:
        return {
          subject: data.subject ?? 'Travel Platform Notification',
          html: `<p>${this.escapeHtml(data.message ?? 'You have a new notification on Travel Platform.')}</p>`,
        };
    }
  }

  private escapeHtml(value: unknown): string {
    return String(value ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }
}