const crypto = require('crypto');
const request = require('supertest');
const app = require('../../src/app');
const env = require('../../src/config/env');
const { connectDB, closeDB } = require('../setup/test-db');

describe('Razorpay Webhook Raw Body Integration Tests', () => {
  const originalWebhookSecret = env.razorpay.webhookSecret;
  const testWebhookSecret = 'whsec_test_raw_body_secret';

  beforeAll(async () => {
    await connectDB();
  });

  beforeEach(() => {
    env.razorpay.webhookSecret = testWebhookSecret;
  });

  afterAll(async () => {
    env.razorpay.webhookSecret = originalWebhookSecret;
    await closeDB();
  });

  test('accepts valid webhook signature computed over original raw bytes with non-compact formatting', async () => {
    // Whitespace/formatting differs from JSON.stringify(req.body), proving req.rawBody is used
    const rawPayload = '{\n  "event": "order.created",\n  "payload": {\n    "order": { "id": "order_123" }\n  }\n}';
    const signature = crypto
      .createHmac('sha256', testWebhookSecret)
      .update(Buffer.from(rawPayload, 'utf8'))
      .digest('hex');

    const res = await request(app)
      .post('/api/v1/payments/webhook/razorpay')
      .set('Content-Type', 'application/json')
      .set('x-razorpay-signature', signature)
      .send(rawPayload);

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.status).toBe('ignored');
  });

  test('rejects invalid webhook signature with 400', async () => {
    const rawPayload = JSON.stringify({ event: 'order.created' });

    const res = await request(app)
      .post('/api/v1/payments/webhook/razorpay')
      .set('Content-Type', 'application/json')
      .set('x-razorpay-signature', 'invalid_signature_hex')
      .send(rawPayload);

    expect(res.status).toBe(400);
    expect(res.body.success).toBe(false);
    expect(res.body.message).toBe('Invalid signature');
  });

  test('rejects webhook request when raw body is missing', async () => {
    const res = await request(app)
      .post('/api/v1/payments/webhook/razorpay')
      .set('Content-Type', 'application/json')
      .set('x-razorpay-signature', 'some_signature')
      .send();

    expect(res.status).toBe(400);
    expect(res.body.success).toBe(false);
    expect(res.body.message).toBe('Missing raw webhook request body');
  });

  test('preserves normal JSON API request parsing', async () => {
    const res = await request(app)
      .post('/api/v1/auth/login')
      .send({});

    // Validation fails because email/password are missing, proving express.json() parsed the JSON body
    expect(res.status).toBe(400);
    expect(res.body.success).toBe(false);
  });
});
