import { BambooProvider } from './bamboo.js';
import { CaspoProvider } from './caspo.js';
import { MockSandboxProvider } from './mock-sandbox.js';
import { ReloadlyProvider } from './reloadly.js';
import {
  PurchaseCodeInput,
  PurchaseCodeResult,
  SupplierError,
  SupplierProvider,
} from './types.js';

export * from './types.js';
export { MockSandboxProvider } from './mock-sandbox.js';
export { ReloadlyProvider } from './reloadly.js';
export { CaspoProvider } from './caspo.js';
export { BambooProvider } from './bamboo.js';

export function getSupplierProvider(nameOverride?: string): SupplierProvider {
  const target = (nameOverride || process.env.SUPPLIER_PROVIDER || 'mock').toLowerCase();
  switch (target) {
    case 'reloadly':
      return new ReloadlyProvider();
    case 'caspo':
      return new CaspoProvider();
    case 'bamboo':
      return new BambooProvider();
    case 'mock':
    default:
      return new MockSandboxProvider();
  }
}

/**
 * Retries transient 5xx/timeout errors up to `maxRetries` (default 2 -> 3 total attempts)
 * using the exact same idempotencyKey and exponential backoff.
 */
export async function purchaseWithRetry(
  provider: SupplierProvider,
  input: PurchaseCodeInput,
  maxRetries = 2
): Promise<PurchaseCodeResult> {
  let lastError: unknown;
  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    try {
      return await provider.purchaseCode(input);
    } catch (err) {
      lastError = err;
      const retryable = err instanceof SupplierError ? err.retryable : true;
      if (!retryable || attempt === maxRetries) {
        throw err;
      }
      const backoffMs = 300 * Math.pow(3, attempt); // 300ms, 900ms
      await new Promise((r) => setTimeout(r, backoffMs));
    }
  }
  throw lastError;
}
