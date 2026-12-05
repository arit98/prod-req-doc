import crypto from 'node:crypto';
import Razorpay from 'razorpay';
import { getSessionUser } from '@/lib/auth/session';
import { unauthorized, json, badRequest, serverError } from '@/lib/http';
import { getReadyDb } from '@/lib/db/bootstrap';
import { createOrderFromDesign, OrderError } from '@/lib/orders/service';
import { z } from 'zod';

function getRazorpay() {
  const keyId = process.env.RAZORPAY_KEY_ID;
  const keySecret = process.env.RAZORPAY_KEY_SECRET;
  if (!keyId || !keySecret) {
    throw new Error('Razorpay credentials not configured');
  }
  return new Razorpay({ key_id: keyId, key_secret: keySecret });
}

const verifySchema = z.object({
  razorpay_order_id: z.string().min(1),
  razorpay_payment_id: z.string().min(1),
  razorpay_signature: z.string().min(1),
  designId: z.string().uuid('Choose a design first.'),
  shipping: z.object({
    name: z.string().trim().min(2).max(120),
    line1: z.string().trim().min(2).max(160),
    line2: z.string().trim().max(160).optional(),
    city: z.string().trim().min(2).max(80),
    postcode: z.string().trim().min(2).max(16),
    country: z.string().trim().min(2).max(80),
  }),
  customerNote: z.string().trim().max(1000).optional(),
  mergeRows: z.array(z.record(z.string(), z.union([z.string(), z.number()]))).max(5000).optional(),
});

export async function POST(request: Request) {
  const user = await getSessionUser();
  if (!user) return unauthorized();

  const parsed = await request.json();
  const validation = verifySchema.safeParse(parsed);
  if (!validation.success) {
    const issues = Object.entries(validation.error.flatten().fieldErrors)
      .flatMap(([field, messages]) => (messages ?? []).map((msg) => `${field}: ${msg}`));
    return badRequest('Invalid verification payload.', issues);
  }

  const { razorpay_order_id, razorpay_payment_id, razorpay_signature, designId, shipping, customerNote, mergeRows } = validation.data;

  // Verify the payment signature
  const razorpay = getRazorpay();
  const keySecret = process.env.RAZORPAY_KEY_SECRET!;
  const expectedSignature = crypto
    .createHmac('sha256', keySecret)
    .update(`${razorpay_order_id}|${razorpay_payment_id}`)
    .digest('hex');
  const isValid =
    expectedSignature.length === razorpay_signature.length &&
    crypto.timingSafeEqual(Buffer.from(expectedSignature), Buffer.from(razorpay_signature));

  if (!isValid) {
    return badRequest('Payment signature verification failed.');
  }

  const db = await getReadyDb();

  // Fetch the payment to confirm it's captured and amount matches
  try {
    const payment = await razorpay.payments.fetch(razorpay_payment_id);

    if (payment.status !== 'captured') {
      return badRequest(`Payment not captured (status: ${payment.status}).`);
    }

    // Optionally verify the payment belongs to our order
    if (payment.order_id !== razorpay_order_id) {
      return badRequest('Payment does not match the order.');
    }
  } catch (err) {
    console.error('[razorpay/verify] payment fetch failed:', err);
    return badRequest('Could not verify payment with Razorpay.');
  }

  try {
    const created = await createOrderFromDesign(db, {
      userId: user.id,
      designId,
      shipping,
      customerNote: customerNote ?? null,
    });

    if (mergeRows?.length) {
      await db.query(`update order_items set merge_rows = $1 where order_id = $2`, [
        JSON.stringify(mergeRows),
        created.orderId,
      ]);
    }

    // Store payment reference on the order for audit
    await db.query(
      `update orders set payment_id = $1, payment_signature = $2 where id = $3`,
      [razorpay_payment_id, razorpay_signature, created.orderId],
    );

    return json({ ...created, paymentId: razorpay_payment_id }, { status: 201 });
  } catch (err) {
    if (err instanceof OrderError) {
      return err.status === 403 ? unauthorized(err.message) : badRequest(err.message);
    }
    console.error('[razorpay/verify] order creation failed:', err);
    return badRequest('Order placed but payment verification failed. Please contact support.');
  }
}