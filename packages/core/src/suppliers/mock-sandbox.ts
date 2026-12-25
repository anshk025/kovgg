import crypto from 'node:crypto';
import {
  PurchaseCodeInput,
  PurchaseCodeResult,
  SupplierBalance,
  SupplierCatalogItem,
  SupplierError,
  SupplierProvider,
} from './types.js';

const MOCK_CATALOG: SupplierCatalogItem[] = [
  {
    supplierSku: 'RELOADLY-VAL-IN-475',
    title: '475 Valorant Points (IN)',
    region: 'IN',
    costPaise: 40500,
    inStock: true,
  },
  {
    supplierSku: 'RELOADLY-VAL-IN-1000',
    title: '1,000 Valorant Points (IN)',
    region: 'IN',
    costPaise: 81000,
    inStock: true,
  },
  {
    supplierSku: 'RELOADLY-VAL-IN-2050',
    title: '2,050 Valorant Points (IN)',
    region: 'IN',
    costPaise: 162000,
    inStock: true,
  },
  {
    supplierSku: 'RELOADLY-VAL-IN-2575',
    title: '2,575 Valorant Points (IN)',
    region: 'IN',
    costPaise: 202500,
    inStock: true,
  },
  {
    supplierSku: 'RELOADLY-VAL-IN-5350',
    title: '5,350 Valorant Points (IN)',
    region: 'IN',
    costPaise: 404000,
    inStock: true,
  },
];

// Global singleton state for local sandbox testing so float & idempotency persist across requests
const globalMockState = globalThis as unknown as {
  __kovaggMockSupplier?: {
    balancePaise: number;
    issuedByKey: Map<string, PurchaseCodeResult>;
    transientAttemptsByKey: Map<string, number>;
  };
};

function getState() {
  if (!globalMockState.__kovaggMockSupplier) {
    globalMockState.__kovaggMockSupplier = {
      balancePaise: 15_000_000, // ₹1,50,000 sandbox float
      issuedByKey: new Map(),
      transientAttemptsByKey: new Map(),
    };
  }
  return globalMockState.__kovaggMockSupplier;
}

export class MockSandboxProvider implements SupplierProvider {
  public readonly name = 'mock-sandbox';

  public static setMockBalance(balancePaise: number): void {
    getState().balancePaise = balancePaise;
  }

  public static reset(): void {
    globalMockState.__kovaggMockSupplier = {
      balancePaise: 15_000_000,
      issuedByKey: new Map(),
      transientAttemptsByKey: new Map(),
    };
  }

  async getBalance(): Promise<SupplierBalance> {
    return {
      currency: 'INR',
      balancePaise: getState().balancePaise,
      provider: this.name,
    };
  }

  async getCatalog(): Promise<SupplierCatalogItem[]> {
    return MOCK_CATALOG;
  }

  async purchaseCode(input: PurchaseCodeInput): Promise<PurchaseCodeResult> {
    const state = getState();
    const existing = state.issuedByKey.get(input.idempotencyKey);
    if (existing) {
      return existing;
    }

    // Deterministic test hooks for failure/retry testing
    if (input.idempotencyKey.includes('__force_fail__')) {
      throw new SupplierError('Simulated supplier 503 outage', {
        retryable: true,
        code: 'MOCK_TRANSIENT_503',
      });
    }
    if (input.idempotencyKey.includes('__flaky_once__')) {
      const tries = (state.transientAttemptsByKey.get(input.idempotencyKey) ?? 0) + 1;
      state.transientAttemptsByKey.set(input.idempotencyKey, tries);
      if (tries === 1) {
        throw new SupplierError('Simulated transient supplier timeout', {
          retryable: true,
          code: 'MOCK_TIMEOUT',
        });
      }
    }

    const item = MOCK_CATALOG.find((c) => c.supplierSku === input.sku);
    if (!item) {
      throw new SupplierError(`Unknown supplier SKU: ${input.sku}`, {
        retryable: false,
        code: 'SKU_NOT_FOUND',
      });
    }
    if (state.balancePaise < item.costPaise) {
      throw new SupplierError('Insufficient supplier wallet float', {
        retryable: false,
        code: 'INSUFFICIENT_FLOAT',
      });
    }

    // Simulate realistic 180ms B2B API latency
    await new Promise((r) => setTimeout(r, 180));

    state.balancePaise -= item.costPaise;
    const hex = crypto
      .createHash('sha256')
      .update(`${input.idempotencyKey}:${input.sku}`)
      .digest('hex')
      .toUpperCase();
    const code = `RA-IN-${hex.slice(0, 4)}-${hex.slice(4, 8)}-${hex.slice(8, 12)}`;
    const result: PurchaseCodeResult = {
      code,
      supplierOrderRef: `MOCK-${hex.slice(12, 22)}`,
      costPaise: item.costPaise,
    };
    state.issuedByKey.set(input.idempotencyKey, result);
    return result;
  }
}
