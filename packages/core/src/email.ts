import { Resend } from 'resend';
import { formatINR } from './format.js';

function getResend(): Resend | null {
  const key = process.env.RESEND_API_KEY;
  if (!key || key.startsWith('re_mock')) return null;
  return new Resend(key);
}

function getFromEmail(): string {
  return process.env.RESEND_FROM_EMAIL || 'KovaGG <orders@kovagg.in>';
}

export async function sendOrderCodeEmail(params: {
  to: string;
  orderId: string;
  productTitle: string;
  amountPaise: number;
  redeemCode: string;
  creatorName?: string | null;
  orderUrl: string;
}): Promise<{ sent: boolean; provider: string }> {
  const resend = getResend();
  if (!resend) {
    // Never log raw redeem codes to stdout
    console.info(`[email:mock] Dispatched order receipt for ${params.orderId} to ${params.to}`);
    return { sent: true, provider: 'mock' };
  }

  const creatorLine = params.creatorName
    ? `<p style="color:#8B93A7;font-size:13px;margin:0 0 16px;">Creator supported: <strong style="color:#F4F6FA;">${params.creatorName}</strong></p>`
    : '';

  const html = `
  <div style="background:#07080B;color:#F4F6FA;font-family:'Plus Jakarta Sans',Arial,sans-serif;padding:32px 20px;">
    <div style="max-width:520px;margin:0 auto;background:#0E1117;border:1px solid rgba(255,255,255,0.08);border-radius:16px;padding:28px;">
      <div style="font-size:12px;letter-spacing:0.08em;color:#FF4655;font-weight:700;margin-bottom:8px;">KOVAGG.IN · INSTANT DELIVERY</div>
      <h1 style="margin:0 0 8px;font-size:22px;color:#F4F6FA;">Your ${params.productTitle} is ready</h1>
      <p style="color:#8B93A7;font-size:14px;margin:0 0 20px;">Order <code style="color:#F4F6FA;">${params.orderId}</code> · Paid ${formatINR(params.amountPaise)}</p>
      ${creatorLine}
      <div style="background:#07080B;border:1px solid rgba(255,70,85,0.35);border-radius:12px;padding:18px;text-align:center;margin-bottom:20px;">
        <div style="font-size:11px;color:#8B93A7;margin-bottom:6px;">INDIA VALORANT REDEEM PIN</div>
        <div style="font-family:'JetBrains Mono',monospace;font-size:20px;font-weight:700;letter-spacing:0.08em;color:#F4F6FA;">${params.redeemCode}</div>
      </div>
      <div style="font-size:13px;color:#8B93A7;line-height:1.6;margin-bottom:20px;">
        <strong style="color:#F4F6FA;">How to redeem:</strong><br/>
        1. Open Valorant and click the VP icon in the top-right.<br/>
        2. Select <em>Prepaid Cards &amp; Codes</em>.<br/>
        3. Enter the PIN above and press Submit.
      </div>
      <a href="${params.orderUrl}" style="display:inline-block;background:#FF4655;color:#FFFFFF;text-decoration:none;font-weight:600;font-size:14px;padding:10px 18px;border-radius:8px;">Open Order Vault</a>
      <p style="margin:24px 0 0;font-size:11px;color:#555D70;">Independent digital gift-card retailer. Not affiliated with Riot Games.</p>
    </div>
  </div>`;

  const { error } = await resend.emails.send({
    from: getFromEmail(),
    to: params.to,
    subject: `Your ${params.productTitle} code — Order ${params.orderId}`,
    html,
  });

  if (error) {
    throw new Error(`Resend failed: ${error.message}`);
  }
  return { sent: true, provider: 'resend' };
}

export async function sendDiscordVerifyEmail(params: {
  to: string;
  code: string;
  discordUserId: string;
}): Promise<{ sent: boolean }> {
  const resend = getResend();
  if (!resend) {
    console.info(`[email:mock] Dispatched Discord link verification to ${params.to} for user ${params.discordUserId}`);
    return { sent: true };
  }

  const html = `
  <div style="background:#07080B;color:#F4F6FA;font-family:'Plus Jakarta Sans',Arial,sans-serif;padding:32px 20px;">
    <div style="max-width:480px;margin:0 auto;background:#0E1117;border:1px solid rgba(255,255,255,0.08);border-radius:16px;padding:28px;">
      <div style="font-size:12px;color:#FF4655;font-weight:700;margin-bottom:8px;">KOVAGG DISCORD LINK</div>
      <h1 style="margin:0 0 10px;font-size:20px;">Verify your Discord account</h1>
      <p style="color:#8B93A7;font-size:14px;margin:0 0 18px;">Run <code style="color:#F4F6FA;">/verify ${params.code}</code> in Discord to receive future VP codes via instant DM.</p>
      <div style="background:#07080B;border:1px solid rgba(255,255,255,0.1);border-radius:10px;padding:16px;text-align:center;font-family:monospace;font-size:24px;font-weight:700;letter-spacing:0.2em;color:#F4F6FA;">${params.code}</div>
    </div>
  </div>`;

  const { error } = await resend.emails.send({
    from: getFromEmail(),
    to: params.to,
    subject: `KovaGG Discord link code: ${params.code}`,
    html,
  });

  if (error) {
    throw new Error(`Resend failed: ${error.message}`);
  }
  return { sent: true };
}

export async function sendOrderRefundEmail(params: {
  to: string;
  orderId: string;
  productTitle: string;
  amountPaise: number;
  reason?: string | null;
}): Promise<void> {
  const resend = getResend();
  if (!resend) {
    console.info(`[email:mock] Dispatched refund notice for ${params.orderId} to ${params.to}`);
    return;
  }

  await resend.emails.send({
    from: getFromEmail(),
    to: params.to,
    subject: `Refund initiated — Order ${params.orderId}`,
    html: `<div style="background:#07080B;color:#F4F6FA;padding:28px;font-family:Arial,sans-serif;">
      <h2>Refund processed for ${params.productTitle}</h2>
      <p>Order <strong>${params.orderId}</strong> (${formatINR(params.amountPaise)}) has been refunded to your original payment method. ${params.reason ? `Reason: ${params.reason}` : ''}</p>
      <p style="color:#8B93A7;font-size:12px;">Independent digital gift-card retailer. Not affiliated with Riot Games.</p>
    </div>`,
  });
}
