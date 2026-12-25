import {
  PurchaseCodeInput,
  PurchaseCodeResult,
  SupplierBalance,
  SupplierCatalogItem,
  SupplierError,
  SupplierProvider,
} from './types.js';

/**
 * Production stub for Bamboo Card B2B API.
 * Configure BAMBOO_CLIENT_ID and BAMBOO_CLIENT_SECRET in .env when live.
 */
export class BambooProvider implements SupplierProvider {
  public readonly name = 'bamboo';

  private assertConfigured(): { clientId: string; clientSecret: string } {
    const clientId = process.env.BAMBOO_CLIENT_ID;
    const clientSecret = process.env.BAMBOO_CLIENT_SECRET;
    if (!clientId || !clientSecret) {
      throw new SupplierError(
        'Bamboo provider credentials (BAMBOO_CLIENT_ID, BAMBOO_CLIENT_SECRET) not configured',
        { retryable: false, code: 'BAMBOO_NOT_CONFIGURED' }
      );
    }
    return { clientId, clientSecret };
  }

  private get authHeader(): string {
    const { clientId, clientSecret } = this.assertConfigured();
    return `Basic ${Buffer.from(`${clientId}:${clientSecret}`).toString('base64')}`;
  }

  async getBalance(): Promise<SupplierBalance> {
    const res = await fetch('https://api.bamboocardportal.com/api/integration/v1.0/accounts', {
      headers: { Authorization: this.authHeader },
    });
    if (!res.ok) {
      throw new SupplierError(`Bamboo balance error (${res.status})`, { retryable: res.status >= 500 });
    }
    const data = (await res.json()) as Array<{ balance: number; currency: string }>;
    const first = data[0] ?? { balance: 0, currency: 'INR' };
    return {
      currency: first.currency,
      balancePaise: Math.round(first.balance * 100),
      provider: this.name,
    };
  }

  async getCatalog(): Promise<SupplierCatalogItem[]> {
    const res = await fetch(
      'https://api.bamboocardportal.com/api/integration/v2.0/catalog?CountryCode=IN',
      { headers: { Authorization: this.authHeader } }
    );
    if (!res.ok) {
      throw new SupplierError(`Bamboo catalog error (${res.status})`, { retryable: res.status >= 500 });
    }
    return (await res.json()) as SupplierCatalogItem[];
  }

  async purchaseCode(input: PurchaseCodeInput): Promise<PurchaseCodeResult> {
    const res = await fetch('https://api.bamboocardportal.com/api/integration/v1.0/orders/checkout', {
      method: 'POST',
      headers: {
        Authorization: this.authHeader,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        RequestId: input.idempotencyKey,
        Products: [{ ProductId: Number(input.sku), Quantity: 1 }],
      }),
    });
    if (!res.ok) {
      throw new SupplierError(`Bamboo checkout failed (${res.status})`, {
        retryable: res.status === 429 || res.status >= 500,
      });
    }
    const data = (await res.json()) as {
      orderId: string;
      items?: Array<{ cards?: Array<{ cardCode?: string }> }>;
    };
    const code = data.items?.[0]?.cards?.[0]?.cardCode;
    if (!code) {
      throw new SupplierError('Bamboo returned no cardCode', { retryable: true });
    }
    return {
      code,
      supplierOrderRef: `BMB-${data.orderId}`,
    };
  }
}
