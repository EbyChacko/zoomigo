export type NotificationChannel = 'in_app';

export interface NotificationMessage {
  recipientUserId: number;
  tripId?: number;
  title: string;
  body: string;
}

export interface NotificationAdapter {
  readonly channel: NotificationChannel;
  send(
    message: NotificationMessage,
  ): Promise<{ status: 'delivered' | 'failed'; providerId?: string }>;
}

export class InAppNotificationAdapter implements NotificationAdapter {
  readonly channel = 'in_app' as const;

  async send() {
    return { status: 'delivered' as const };
  }
}
