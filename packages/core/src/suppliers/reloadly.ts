import {
  PurchaseCodeInput,
  PurchaseCodeResult,
  SupplierBalance,
  SupplierCatalogItem,
  SupplierError,
  SupplierProvider,
} from './types.js';

interface ReloadlyTokenCache {
  token: string;
  expiresAt: number;
}

export class ReloadlyProvider implements SupplierProvider {
  public readonly name = 'reloadly';
  private tokenCache: ReloadlyTokenCache | null = null;

  private get baseUrl(): string {
    const isSandbox = process.env.RELOADLY_SANDBOX !== 'false';
    return isSandbox
      ? 'https://giftcards-sandbox.reloadly.com'
      : 'https://giftcards.reloadly.com';
  }

  private async getAccessToken(): Promise<string> {
    if (this.tokenCache && Date.now() < this.tokenCache.expiresAt - 60_000) {
      return this.tokenCache.token;
    }

    const clientId = process.env.RELOADLY_CLIENT_ID;
    const clientSecret = process.env.RELOADLY_CLIENT_SECRET;
    if (!clientId || !clientSecret) {
      throw new SupplierError('Reloadly credentials not configured', {
        retryable: false,
        code: 'RELOADLY_CONFIG_MISSING',
      });
    }

    const res = await fetch('https://auth.reloadly.com/oauth/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        client_id: clientId,
        client_secret: clientSecret,
        grant_type: 'client_credentials',
        audience: this.baseUrl,
      }),
    });

    if (!res.ok) {
      throw new SupplierError(`Reloadly auth failed (${res.status})`, {
        retryable: res.status >= 500,
        code: 'RELOADLY_AUTH_ERROR',
      });
    }

    const data = (await res.json()) as { access_token: string; expires_in: number };
    this.tokenCache = {
      token: data.access_token,
      expiresAt: Date.now() + data.expires_in * 1000,
    };
    return this.tokenCache.token;
  }

  private async apiFetch<T>(path: string, init?: RequestInit): Promise<T> {
    const token = await this.getAccessToken();
    const res = await fetch(`${this.baseUrl}${path}`, {
      ...init,
      headers: {
        Authorization: `Bearer ${token}`,
        Accept: 'application/com.reloadly.giftcards-v1+json',
        'Content-Type': 'application/json',
        ...(init?.headers ?? {}),
      },
    });

    if (!res.ok) {
      const text = await res.text().catch(() => '');
      throw new SupplierError(`Reloadly API error ${res.status}: ${text.slice(0, 200)}`, {
        retryable: res.status === 429 || res.status >= 500,
        code: `RELOADLY_HTTP_${res.status}`,
      });
    }

    return (await res.json()) as T;
  }

  async getBalance(): Promise<SupplierBalance> {
    const data = await this.apiFetch<{ balance: number; currencyCode: string }>('/accounts/balance');
    return {
      currency: data.currencyCode || 'INR',
      balancePaise: Math.round(data.balance * 100),
      provider: this.name,
    };
  }

  async getCatalog(): Promise<SupplierCatalogItem[]> {
    const data = await this.apiFetch<{
      content: Array<{
        productId: number;
        productName: string;
        country: { isoName: string };
        fixedRecipientDenominations?: number[];
        senderFee?: number;
      }>;
    }>('/products?countryCode=IN&productName=Valorant');

    return (data.content ?? []).map((item) => ({
      supplierSku: String(item.productId),
      title: item.productName,
      region: item.country?.isoName ?? 'IN',
      costPaise: Math.round((item.fixedRecipientDenominations?.[0] ?? 0) * 100),
      inStock: true,
    }));
  }

  async purchaseCode(input: PurchaseCodeInput): Promise<PurchaseCodeResult> {
    // Parse numeric Reloadly productId & unitPrice if encoded as `RELOADLY:<productId>:<unitPrice>`
    // or fall back to direct productId string
    const parts = input.sku.split(':');
    const productId = Number(parts.length >= 2 ? parts[1] : input.sku);
    const unitPrice = parts.length >= 3 ? Number(parts[2]) : undefined;

    if (!Number.isFinite(productId)) {
      throw new SupplierError(
        `Reloadly requires numeric productId (received ${input.sku})`,
        { retryable: false, code: 'RELOADLY_INVALID_SKU' }
      );
    }

    const order = await this.apiFetch<{ transactionId: number; amount?: number }>('/orders', {
      method: 'POST',
      body: JSON.stringify({
        productId,
        quantity: 1,
        ...(unitPrice ? { unitPrice } : {}),
        customIdentifier: input.idempotencyKey,
        senderName: 'KovaGG',
      }),
    });

    const cards = await this.apiFetch<Array<{ cardNumber?: string; pinCode?: string }>>(
      `/orders/transactions/${order.transactionId}/cards`
    );

    const card = cards[0];
    const redeemCode = card?.pinCode || card?.cardNumber;
    if (!redeemCode) {
      throw new SupplierError('Reloadly returned order without PIN/card code', {
        retryable: true,
        code: 'RELOADLY_EMPTY_CARD',
      });
    }

    return {
      code: redeemCode,
      supplierOrderRef: `RL-${order.transactionId}`,
      costPaise: order.amount ? Math.round(order.amount * 100) : undefined,
    };
  }
}
