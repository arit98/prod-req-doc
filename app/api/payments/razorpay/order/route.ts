import Razorpay from 'razorpay';
import { getSessionUser } from '@/lib/auth/session';
import { unauthorized, json, badRequest, serverError } from '@/lib/http';

function getRazorpay() {
  const keyId = process.env.RAZORPAY_KEY_ID;
  const keySecret = process.env.RAZORPAY_KEY_SECRET;
  if (!keyId || !keySecret) {
    throw new Error('Razorpay credentials not configured');
  }
  return new Razorpay({ key_id: keyId, key_secret: keySecret });
}

export async function POST(request: Request) {
  const user = await getSessionUser();
  if (!user) return unauthorized();

  try {
    const body = await request.json();
    const { amount, currency = 'INR', receipt, notes } = body;

    if (!amount || typeof amount !== 'number' || amount <= 0) {
      return badRequest('Valid amount (in paise) is required.');
    }

    const razorpay = getRazorpay();
    const order = await razorpay.orders.create({
      amount,
      currency,
      receipt,
      notes: {
        user_id: user.id,
        ...(notes ?? {}),
      },
    });

    return json({ order });
  } catch (err) {
    console.error('[razorpay/create-order] failed:', err);
    if (err instanceof Error && err.message.includes('credentials not configured')) {
      return serverError('Payment provider not configured');
    }
    return badRequest('Could not create payment order.');
  }
}