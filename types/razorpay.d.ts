/**
 * Minimal Razorpay type declarations for sandbox integration.
 * Source: https://razorpay.com/docs/payments/server-side/orders/
 */
declare namespace Razorpay {
  interface OrderCreateOptions {
    amount: number; // in paise (smallest currency unit)
    currency: string;
    receipt?: string;
    partial_payment?: boolean;
    notes?: Record<string, string>;
  }

  interface Order {
    id: string;
    entity: 'order';
    amount: number;
    amount_paid: number;
    amount_due: number;
    currency: string;
    receipt: string | null;
    offer_id: string | null;
    status: 'created' | 'attempted' | 'paid';
    attempts: number;
    notes: Record<string, string>;
    created_at: number;
  }

  interface Payment {
    id: string;
    entity: 'payment';
    amount: number;
    currency: string;
    status: 'captured' | 'failed' | 'authorized' | 'refunded';
    order_id: string;
    invoice_id: string | null;
    international: boolean;
    method: string;
    amount_refunded: number;
    refund_status: string | null;
    captured: boolean;
    description: string;
    card_id: string | null;
    bank: string | null;
    wallet: string | null;
    vpa: string | null;
    email: string;
    contact: string;
    notes: Record<string, string>;
    fee: number;
    tax: number;
    error_code: string | null;
    error_description: string | null;
    error_source: string | null;
    error_step: string | null;
    error_reason: string | null;
    acquirer_data: Record<string, unknown>;
    created_at: number;
  }

  interface PaymentVerifyOptions {
    order_id: string;
    payment_id: string;
    signature: string;
  }
}

interface RazorpayOptions {
  key_id: string;
  key_secret: string;
  headers?: Record<string, string>;
}

declare class Razorpay {
  constructor(options: RazorpayOptions);
  orders: {
    create(options: Razorpay.OrderCreateOptions): Promise<Razorpay.Order>;
    fetch(orderId: string): Promise<Razorpay.Order>;
  };
  payments: {
    fetch(paymentId: string): Promise<Razorpay.Payment>;
  };
  utility: {
    verifyPaymentSignature(options: Razorpay.PaymentVerifyOptions): boolean;
  };
}

declare module 'razorpay' {
  export = Razorpay;
}

// Client-side Razorpay Checkout types (loaded via script tag)
interface RazorpayCheckoutOptions {
  key: string;
  amount: number; // in paise
  currency: string;
  name: string;
  description?: string;
  image?: string;
  order_id?: string;
  prefill?: {
    name?: string;
    email?: string;
    contact?: string;
  };
  notes?: Record<string, string>;
  theme?: {
    color?: string;
  };
  modal?: {
    ondismiss?: () => void;
    escape?: boolean;
  };
  callback_url?: string;
  redirect?: boolean;
}

interface RazorpayCheckoutResponse {
  razorpay_payment_id: string;
  razorpay_order_id: string;
  razorpay_signature: string;
}

interface RazorpayCheckoutInstance {
  open(): void;
  close(): void;
  on(event: 'payment.success', handler: (response: RazorpayCheckoutResponse) => void): void;
  on(event: 'payment.error', handler: (error: { code: number; description: string; source: string; step: string; reason: string; metadata: { order_id: string; payment_id: string } }) => void): void;
}

interface Window {
  Razorpay: new (options: RazorpayCheckoutOptions) => RazorpayCheckoutInstance;
}