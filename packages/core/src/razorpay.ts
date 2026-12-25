import crypto from 'node:crypto';

export interface RazorpayOrderResponse {
  id: string;
  amount: number;
  currency: string;
  receipt: string;
  status: string;
  mode: 'live' | 'mock';
}

export function isRazorpayMockMode(): boolean {
  const keyId = process.env.RAZORPAY_KEY_ID || '';
  const keySecret = process.env.RAZORPAY_KEY_SECRET || '';
  return !keyId || !keySecret || keyId.startsWith('rzp_test_mock');
}

export async function createRazorpayOrder(params: {
  amountPaise: number;
  receipt: string;
  notes?: Record<string, string>;
}): Promise<RazorpayOrderResponse> {
  if (isRazorpayMockMode()) {
    return {
      id: `order_mock_${crypto.randomBytes(8).toString('hex')}`,
      amount: params.amountPaise,
      currency: 'INR',
      receipt: params.receipt,
      status: 'created',
      mode: 'mock',
    };
  }

  const auth = Buffer.from(
    `${process.env.RAZORPAY_KEY_ID}:${process.env.RAZORPAY_KEY_SECRET}`
  ).toString('base64');

  const res = await fetch('https://api.razorpay.com/v1/orders', {
    method: 'POST',
    headers: {
      Authorization: `Basic ${auth}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      amount: params.amountPaise,
      currency: 'INR',
      receipt: params.receipt,
      notes: params.notes ?? {},
    }),
  });

  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    throw new Error(`Razorpay order creation failed (${res.status}): ${errText}`);
  }

  const data = (await res.json()) as {
    id: string;
    amount: number;
    currency: string;
    receipt: string;
    status: string;
  };
  return { ...data, mode: 'live' };
}

export async function refundRazorpayPayment(params: {
  pgPaymentId: string;
  amountPaise: number;
  notes?: Record<string, string>;
}): Promise<{ id: string; status: string; mode: 'live' | 'mock' }> {
  if (isRazorpayMockMode() || params.pgPaymentId.startsWith('pay_mock_')) {
    return {
      id: `rfnd_mock_${crypto.randomBytes(6).toString('hex')}`,
      status: 'processed',
      mode: 'mock',
    };
  }

  const auth = Buffer.from(
    `${process.env.RAZORPAY_KEY_ID}:${process.env.RAZORPAY_KEY_SECRET}`
  ).toString('base64');

  const res = await fetch(`https://api.razorpay.com/v1/payments/${params.pgPaymentId}/refund`, {
    method: 'POST',
    headers: {
      Authorization: `Basic ${auth}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      amount: params.amountPaise,
      speed: 'optimum',
      notes: params.notes ?? {},
    }),
  });

  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    throw new Error(`Razorpay refund failed (${res.status}): ${errText}`);
  }

  const data = (await res.json()) as { id: string; status: string };
  return { ...data, mode: 'live' };
}
