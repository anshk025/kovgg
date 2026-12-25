import { DiscordDmStatus } from '@kovagg/db';

export type BotEventPayload =
  | {
      type: 'order.delivered';
      orderId: string;
      buyerDiscordId: string | null;
      productTitle: string;
      amountPaise: number;
      creatorName: string | null;
      redeemCode: string;
      latencyMs: number;
    }
  | {
      type: 'order.manual_review';
      orderId: string;
      productTitle: string;
      amountPaise: number;
      reason: string;
      pgPaymentId: string | null;
    }
  | {
      type: 'order.refunded';
      orderId: string;
      buyerDiscordId: string | null;
      productTitle: string;
      amountPaise: number;
      reason: string;
    }
  | {
      type: 'health.low_float';
      provider: string;
      balancePaise: number;
      thresholdPaise: number;
    };

export interface BotNotifyResult {
  reached: boolean;
  dmStatus?: DiscordDmStatus;
}

export async function notifyDiscordBot(event: BotEventPayload): Promise<BotNotifyResult> {
  const url = process.env.BOT_INTERNAL_URL || 'http://127.0.0.1:4010';
  const secret = process.env.BOT_INTERNAL_SECRET || 'dev_bot_internal_secret_change_in_prod';

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 4000);
    const res = await fetch(`${url.replace(/\/$/, '')}/internal/events`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-kovagg-bot-secret': secret,
      },
      body: JSON.stringify(event),
      signal: controller.signal,
    });
    clearTimeout(timer);

    if (!res.ok) {
      return { reached: false };
    }
    const data = (await res.json()) as { dmStatus?: DiscordDmStatus };
    return { reached: true, dmStatus: data.dmStatus };
  } catch {
    // Bot service may be offline in web-only dev mode; do not fail fulfillment
    return { reached: false };
  }
}
