export type NotificationChannel = 'in_app' | 'whatsapp_simulated';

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

export class SimulatedWhatsAppAdapter implements NotificationAdapter {
  readonly channel = 'whatsapp_simulated' as const;

  async send(message: NotificationMessage) {
    return {
      status: 'delivered' as const,
      providerId: `wa-sim-${message.tripId ?? 'general'}-${Date.now()}`,
    };
  }
}

export class InAppNotificationAdapter implements NotificationAdapter {
  readonly channel = 'in_app' as const;

  async send() {
    return { status: 'delivered' as const };
  }
}
