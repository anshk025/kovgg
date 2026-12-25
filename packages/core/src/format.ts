export function formatINR(paise: number): string {
  const rupees = Math.round(paise / 100);
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0,
  }).format(rupees);
}

export function formatVP(vpAmount: number): string {
  return `${new Intl.NumberFormat('en-IN').format(vpAmount)} VP`;
}

export function maskRedeemCode(code: string): string {
  if (code.length <= 8) return '****-****';
  return `${code.slice(0, 4)}-****-****-${code.slice(-4)}`;
}
