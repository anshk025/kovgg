import {
  PurchaseCodeInput,
  PurchaseCodeResult,
  SupplierBalance,
  SupplierCatalogItem,
  SupplierError,
  SupplierProvider,
} from './types.js';

/**
 * Production stub for Caspo B2B digital voucher API.
 * Configure CASPO_API_KEY and CASPO_BASE_URL in .env once onboarding is complete.
 */
export class CaspoProvider implements SupplierProvider {
  public readonly name = 'caspo';

  private assertConfigured(): { apiKey: string; baseUrl: string } {
    const apiKey = process.env.CASPO_API_KEY;
    const baseUrl = process.env.CASPO_BASE_URL;
    if (!apiKey || !baseUrl) {
      throw new SupplierError('Caspo provider credentials (CASPO_API_KEY, CASPO_BASE_URL) not configured', {
        retryable: false,
        code: 'CASPO_NOT_CONFIGURED',
      });
    }
    return { apiKey, baseUrl: baseUrl.replace(/\/$/, '') };
  }

  async getBalance(): Promise<SupplierBalance> {
    const { apiKey, baseUrl } = this.assertConfigured();
    const res = await fetch(`${baseUrl}/v1/wallet/balance`, {
      headers: { Authorization: `Bearer ${apiKey}` },
    });
    if (!res.ok) {
      throw new SupplierError(`Caspo balance error (${res.status})`, { retryable: res.status >= 500 });
    }
    const data = (await res.json()) as { balance_paise: number; currency?: string };
    return {
      currency: data.currency ?? 'INR',
      balancePaise: data.balance_paise,
      provider: this.name,
    };
  }

  async getCatalog(): Promise<SupplierCatalogItem[]> {
    const { apiKey, baseUrl } = this.assertConfigured();
    const res = await fetch(`${baseUrl}/v1/catalog?region=IN`, {
      headers: { Authorization: `Bearer ${apiKey}` },
    });
    if (!res.ok) {
      throw new SupplierError(`Caspo catalog error (${res.status})`, { retryable: res.status >= 500 });
    }
    return (await res.json()) as SupplierCatalogItem[];
  }

  async purchaseCode(input: PurchaseCodeInput): Promise<PurchaseCodeResult> {
    const { apiKey, baseUrl } = this.assertConfigured();
    const res = await fetch(`${baseUrl}/v1/orders`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
        'Idempotency-Key': input.idempotencyKey,
      },
      body: JSON.stringify({ sku: input.sku, quantity: 1 }),
    });
    if (!res.ok) {
      throw new SupplierError(`Caspo purchase failed (${res.status})`, {
        retryable: res.status === 429 || res.status >= 500,
      });
    }
    const data = (await res.json()) as { voucher_code: string; order_ref: string; cost_paise?: number };
    return {
      code: data.voucher_code,
      supplierOrderRef: data.order_ref,
      costPaise: data.cost_paise,
    };
  }
}
