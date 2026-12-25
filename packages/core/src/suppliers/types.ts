export interface SupplierBalance {
  currency: string;
  balancePaise: number;
  provider: string;
}

export interface SupplierCatalogItem {
  supplierSku: string;
  title: string;
  region: string;
  costPaise: number;
  inStock: boolean;
}

export interface PurchaseCodeInput {
  sku: string;
  idempotencyKey: string;
}

export interface PurchaseCodeResult {
  code: string;
  supplierOrderRef: string;
  costPaise?: number;
}

export class SupplierError extends Error {
  public readonly retryable: boolean;
  public readonly code: string;

  constructor(message: string, options: { retryable: boolean; code?: string }) {
    super(message);
    this.name = 'SupplierError';
    this.retryable = options.retryable;
    this.code = options.code ?? (options.retryable ? 'SUPPLIER_TRANSIENT' : 'SUPPLIER_FATAL');
  }
}

export interface SupplierProvider {
  readonly name: string;
  getBalance(): Promise<SupplierBalance>;
  getCatalog(): Promise<SupplierCatalogItem[]>;
  purchaseCode(input: PurchaseCodeInput): Promise<PurchaseCodeResult>;
}
