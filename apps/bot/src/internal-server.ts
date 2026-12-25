import http from 'node:http';
import { Client } from 'discord.js';
import { BotEventPayload } from '@kovagg/core';
import { dispatchOrderDm, dispatchRefundDm, postOpsEvent } from './dm-delivery.js';

export function startInternalEventServer(client: Client): http.Server {
  const port = Number(process.env.BOT_INTERNAL_PORT || '4010');
  const expectedSecret = process.env.BOT_INTERNAL_SECRET || 'dev_bot_internal_secret_change_in_prod';

  const server = http.createServer(async (req, res) => {
    if (req.method === 'GET' && req.url === '/health') {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ ok: true, discordReady: client.isReady() }));
      return;
    }

    if (req.method !== 'POST' || req.url !== '/internal/events') {
      res.writeHead(404);
      res.end();
      return;
    }

    if (req.headers['x-kovagg-bot-secret'] !== expectedSecret) {
      res.writeHead(401, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ error: 'Unauthorized' }));
      return;
    }

    const chunks: Buffer[] = [];
    for await (const chunk of req) {
      chunks.push(Buffer.from(chunk));
    }

    let event: BotEventPayload;
    try {
      event = JSON.parse(Buffer.concat(chunks).toString('utf8')) as BotEventPayload;
    } catch {
      res.writeHead(400, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ error: 'Invalid JSON' }));
      return;
    }

    try {
      if (event.type === 'order.delivered') {
        const dmStatus = await dispatchOrderDm(client, {
          buyerDiscordId: event.buyerDiscordId,
          orderId: event.orderId,
          productTitle: event.productTitle,
          amountPaise: event.amountPaise,
          creatorName: event.creatorName,
          redeemCode: event.redeemCode,
        });
        await postOpsEvent(client, event);
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ ok: true, dmStatus }));
        return;
      }

      if (event.type === 'order.refunded') {
        await dispatchRefundDm(client, event);
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ ok: true }));
        return;
      }

      await postOpsEvent(client, event);
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ ok: true }));
    } catch (err) {
      console.error('[bot:internal] Failed processing event:', err);
      res.writeHead(500, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ error: 'Event dispatch error' }));
    }
  });

  server.listen(port, '127.0.0.1', () => {
    console.log(`[bot:internal] Listening on http://127.0.0.1:${port}`);
  });

  return server;
}
