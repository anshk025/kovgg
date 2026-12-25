import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import http from 'node:http';
import { prisma } from '@kovagg/db';
import {
  decryptCode,
  fulfillPaidOrder,
  generateOrderViewToken,
  manualDeliverOrder,
  MockSandboxProvider,
  refundOrder,
  verifyOrderViewToken,
  verifyRazorpayWebhookSignature,
} from '../index.js';

async function run() {
  console.log('=== KovaGG End-to-End Fulfillment & Security Test ===');

  MockSandboxProvider.reset();

  // Start a mock Bot internal HTTP bridge to capture DM & Ops events
  const capturedEvents: Array<Record<string, unknown>> = [];
  const botSecret = 'e2e_test_bot_secret';
  process.env.BOT_INTERNAL_SECRET = botSecret;
  process.env.BOT_INTERNAL_URL = 'http://127.0.0.1:4019';

  const mockBotServer = http.createServer(async (req, res) => {
    if (req.method !== 'POST' || req.url !== '/internal/events') {
      res.writeHead(404);
      res.end();
      return;
    }
    assert.equal(req.headers['x-kovagg-bot-secret'], botSecret, 'Bot internal secret must match');
    const chunks: Buffer[] = [];
    for await (const c of req) chunks.push(Buffer.from(c));
    const event = JSON.parse(Buffer.concat(chunks).toString('utf8')) as Record<string, unknown>;
    capturedEvents.push(event);

    res.writeHead(200, { 'Content-Type': 'application/json' });
    if (event.type === 'order.delivered') {
      const dmStatus = event.buyerDiscordId ? 'sent' : 'skipped';
      res.end(JSON.stringify({ ok: true, dmStatus }));
      return;
    }
    res.end(JSON.stringify({ ok: true }));
  });

  await new Promise<void>((resolve) => mockBotServer.listen(4019, '127.0.0.1', resolve));

  try {
    // 1. Ensure seed data (product + creator) exists
    const product = await prisma.product.upsert({
      where: { sku: 'VAL-IN-1000' },
      update: { inStock: true, retailPaise: 87000, costPaise: 81000 },
      create: {
        sku: 'VAL-IN-1000',
        supplierSku: 'RELOADLY-VAL-IN-1000',
        title: '1,000 Valorant Points',
        vpAmount: 1000,
        region: 'IN',
        retailPaise: 87000,
        costPaise: 81000,
        inStock: true,
        sortOrder: 2,
      },
    });

    const creator = await prisma.creator.upsert({
      where: { slug: 'harsh' },
      update: { isActive: true, commissionBps: 200 },
      create: {
        slug: 'harsh',
        displayName: 'Harsh',
        email: 'harsh@kovagg.in',
        upiOrBankRef: 'harsh@okaxis',
        commissionBps: 200,
        isActive: true,
      },
    });

    const buyerEmail = `e2e_${Date.now()}@kovagg.in`;
    const discordUserId = '998877665544332211';

    await prisma.discordLink.upsert({
      where: { discordUserId },
      update: { email: buyerEmail, verified: true, verifyCodeHash: null },
      create: { discordUserId, email: buyerEmail, verified: true },
    });

    // 2. Create pending order attributed to creator `harsh`
    const orderId = `kov_e2e_${crypto.randomBytes(4).toString('hex')}`;
    const idempotencyKey = `idem_e2e_${crypto.randomBytes(4).toString('hex')}`;
    const pgOrderId = `order_e2e_${crypto.randomBytes(4).toString('hex')}`;
    const pgPaymentId = `pay_e2e_${crypto.randomBytes(4).toString('hex')}`;
    const { token: viewToken, tokenHash: viewTokenHash } = generateOrderViewToken(orderId);

    await prisma.order.create({
      data: {
        id: orderId,
        idempotencyKey,
        buyerEmail,
        buyerDiscordId: null, // Should auto-resolve from verified DiscordLink!
        productId: product.id,
        creatorId: creator.id,
        amountPaise: product.retailPaise,
        pgOrderId,
        status: 'pending',
        viewTokenHash,
      },
    });

    // 3. Simulate signed Razorpay `payment.captured` webhook + verify signature
    const webhookSecret = process.env.RAZORPAY_WEBHOOK_SECRET || 'dev_razorpay_webhook_secret';
    const rawWebhookPayload = JSON.stringify({
      entity: 'event',
      event: 'payment.captured',
      payload: {
        payment: {
          entity: {
            id: pgPaymentId,
            order_id: pgOrderId,
            amount: product.retailPaise,
            status: 'captured',
          },
        },
      },
    });
    const validSig = crypto
      .createHmac('sha256', webhookSecret)
      .update(rawWebhookPayload)
      .digest('hex');

    assert.equal(
      verifyRazorpayWebhookSignature(rawWebhookPayload, validSig, webhookSecret),
      true,
      'Valid Razorpay HMAC-SHA256 signature must verify'
    );
    assert.equal(
      verifyRazorpayWebhookSignature(rawWebhookPayload, 'tampered_sig', webhookSecret),
      false,
      'Tampered signature must fail verification'
    );

    // 4. Fire concurrent webhook deliveries (original + duplicate replay) to prove idempotency lock
    const [first, second, third] = await Promise.all([
      fulfillPaidOrder({ pgOrderId, pgPaymentId }),
      fulfillPaidOrder({ pgOrderId, pgPaymentId }),
      fulfillPaidOrder({ pgOrderId, pgPaymentId }),
    ]);

    const outcomes = [first.status, second.status, third.status];
    assert.equal(
      outcomes.filter((s) => s === 'delivered').length,
      1,
      `Exactly 1 concurrent webhook must deliver, got ${outcomes.join(', ')}`
    );
    assert.equal(
      outcomes.filter((s) => s === 'already_processed').length,
      2,
      'Duplicate replays must return already_processed without double-calling supplier'
    );

    // 5. Inspect persisted order: AES-256-GCM encryption, creator attribution, Discord DM dispatch
    const saved = await prisma.order.findUniqueOrThrow({ where: { id: orderId } });
    assert.equal(saved.status, 'delivered');
    assert.ok(saved.encryptedCode?.startsWith('v1:'), 'Code must be AES-256-GCM encrypted at rest');
    assert.ok(!saved.encryptedCode?.includes('RA-IN-'), 'Plaintext code must never be stored in DB');
    const decrypted = decryptCode(saved.encryptedCode!);
    assert.ok(decrypted.startsWith('RA-IN-'), `Decrypted code invalid: ${decrypted}`);
    assert.equal(saved.creatorCutPaise, 1740, '2% of 87000 paise = 1740 paise');
    assert.equal(saved.buyerDiscordId, discordUserId, 'Verified DiscordLink email must resolve ID');
    assert.equal(saved.discordDmStatus, 'sent', 'Bot bridge should report Discord DM sent');
    assert.equal(verifyOrderViewToken(orderId, viewToken, saved.viewTokenHash), true);
    assert.equal(verifyOrderViewToken(orderId, 'wrong.token', saved.viewTokenHash), false);

    // Check supplier balance was debited ONCE (15,000,000 - 81,000 = 14,919,000)
    const balanceAfterOne = await new MockSandboxProvider().getBalance();
    assert.equal(
      balanceAfterOne.balancePaise,
      14_919_000,
      'Supplier float must be debited only once despite 3 concurrent webhooks'
    );

    // Check Discord event captured
    const deliveredEvents = capturedEvents.filter((e) => e.type === 'order.delivered');
    assert.equal(deliveredEvents.length, 1);
    assert.equal(deliveredEvents[0].buyerDiscordId, discordUserId);
    assert.equal(deliveredEvents[0].redeemCode, decrypted);

    // 6. Test transient supplier retry (`__flaky_once__` fails attempt 1, succeeds attempt 2)
    const flakyId = `kov_flaky_${crypto.randomBytes(4).toString('hex')}`;
    await prisma.order.create({
      data: {
        id: flakyId,
        idempotencyKey: `idem___flaky_once___${crypto.randomBytes(3).toString('hex')}`,
        buyerEmail,
        productId: product.id,
        amountPaise: product.retailPaise,
        pgOrderId: `order_flaky_${crypto.randomBytes(4).toString('hex')}`,
        status: 'pending',
        viewTokenHash: generateOrderViewToken(flakyId).tokenHash,
      },
    });
    const flakyOutcome = await fulfillPaidOrder({
      orderId: flakyId,
      pgPaymentId: `pay_flaky_${crypto.randomBytes(4).toString('hex')}`,
    });
    assert.equal(flakyOutcome.status, 'delivered', 'Transient supplier error should auto-recover via retry');

    // 7. Test permanent supplier outage -> manual_review -> manualDeliverOrder -> refundOrder
    const failId = `kov_fail_${crypto.randomBytes(4).toString('hex')}`;
    await prisma.order.create({
      data: {
        id: failId,
        idempotencyKey: `idem___force_fail___${crypto.randomBytes(3).toString('hex')}`,
        buyerEmail,
        productId: product.id,
        amountPaise: product.retailPaise,
        pgOrderId: `order_fail_${crypto.randomBytes(4).toString('hex')}`,
        status: 'pending',
        viewTokenHash: generateOrderViewToken(failId).tokenHash,
      },
    });
    const failOutcome = await fulfillPaidOrder({
      orderId: failId,
      pgPaymentId: `pay_fail_${crypto.randomBytes(4).toString('hex')}`,
    });
    assert.equal(failOutcome.status, 'manual_review', 'Exhausted retries must transition to manual_review');
    assert.ok(
      capturedEvents.some((e) => e.type === 'order.manual_review' && e.orderId === failId),
      'manual_review event must ping Discord ops bridge'
    );

    const manualRes = await manualDeliverOrder({
      orderId: failId,
      rawCode: 'RA-IN-MANUAL-9999-8888',
    });
    assert.equal(manualRes.status, 'delivered');
    const manualSaved = await prisma.order.findUniqueOrThrow({ where: { id: failId } });
    assert.equal(decryptCode(manualSaved.encryptedCode!), 'RA-IN-MANUAL-9999-8888');

    // Test refund on a separate order
    const refundOrderId = `kov_rfnd_${crypto.randomBytes(4).toString('hex')}`;
    await prisma.order.create({
      data: {
        id: refundOrderId,
        idempotencyKey: `idem_rfnd_${crypto.randomBytes(4).toString('hex')}`,
        buyerEmail,
        productId: product.id,
        amountPaise: product.retailPaise,
        pgOrderId: `order_rfnd_${crypto.randomBytes(4).toString('hex')}`,
        pgPaymentId: `pay_mock_rfnd_${crypto.randomBytes(4).toString('hex')}`,
        status: 'manual_review',
        viewTokenHash: generateOrderViewToken(refundOrderId).tokenHash,
      },
    });
    const rfndRes = await refundOrder({ orderId: refundOrderId, reason: 'E2E refund check' });
    assert.equal(rfndRes.ok, true);
    const rfndSaved = await prisma.order.findUniqueOrThrow({ where: { id: refundOrderId } });
    assert.equal(rfndSaved.status, 'refunded');

    console.log('ALL E2E ASSERTIONS PASSED!');
  } finally {
    mockBotServer.close();
    await prisma.$disconnect();
  }
}

run().catch((err) => {
  console.error('E2E test failed:', err);
  process.exit(1);
});
