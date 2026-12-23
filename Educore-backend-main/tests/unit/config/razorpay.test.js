describe('Razorpay Config', () => {
  const originalEnv = process.env;

  beforeEach(() => {
    jest.resetModules();
    process.env = { ...originalEnv };
  });

  afterAll(() => {
    process.env = originalEnv;
  });

  it('should export null and not exit when credentials are missing', () => {
    delete process.env.RAZORPAY_KEY_ID;
    delete process.env.RAZORPAY_KEY_SECRET;

    const exitSpy = jest.spyOn(process, 'exit').mockImplementation(() => {});
    const warnSpy = jest.spyOn(console, 'warn').mockImplementation(() => {});

    jest.doMock('dotenv', () => ({ config: jest.fn() }));

    const razorpay = require('../../../src/config/razorpay');

    expect(razorpay).toBeNull();
    expect(exitSpy).not.toHaveBeenCalled();
    expect(warnSpy).toHaveBeenCalled();

    exitSpy.mockRestore();
    warnSpy.mockRestore();
  });

  it('should export a configured Razorpay instance when credentials are provided', () => {
    process.env.RAZORPAY_KEY_ID = 'rzp_test_key_id';
    process.env.RAZORPAY_KEY_SECRET = 'rzp_test_key_secret';

    jest.doMock('dotenv', () => ({ config: jest.fn() }));

    const razorpay = require('../../../src/config/razorpay');

    expect(razorpay).not.toBeNull();
    expect(razorpay).toHaveProperty('orders');
    expect(razorpay).toHaveProperty('payments');
  });
});

describe('Unconfigured Razorpay 503 Handling', () => {
  beforeEach(() => {
    jest.resetModules();
  });

  it('should return 503 from enrollmentService.enrollCourse for paid course when Razorpay is null', async () => {
    jest.doMock('../../../src/config/razorpay', () => null);
    jest.doMock('../../../src/models/course.model', () => ({
      findOne: jest.fn().mockReturnValue({
        select: jest.fn().mockReturnValue({
          lean: jest.fn().mockResolvedValue({
            _id: 'course123',
            title: 'Paid Course',
            isFree: false,
            price: 499,
            currency: 'INR'
          })
        })
      })
    }));
    jest.doMock('../../../src/models/enrollment.model', () => ({
      findOne: jest.fn().mockReturnValue({
        lean: jest.fn().mockResolvedValue(null)
      })
    }));

    const enrollmentService = require('../../../src/services/enrollment.service');

    await expect(
      enrollmentService.enrollCourse({ userId: 'user123', courseId: 'course123' })
    ).rejects.toMatchObject({
      statusCode: 503,
      message: 'Payment services are temporarily unavailable',
      code: 'PAYMENT_SERVICE_UNAVAILABLE'
    });
  });

  it('should return HTTP 503 from paymentController.razorpayWebhook when webhook secret is missing', async () => {
    jest.doMock('../../../src/config/razorpay', () => null);
    jest.doMock('../../../src/config/env', () => ({
      razorpay: { keyId: '', keySecret: '', webhookSecret: '' }
    }));

    const paymentController = require('../../../src/controllers/payment.controller');
    const payload = { event: 'payment.captured' };
    const req = {
      headers: { 'x-razorpay-signature': 'sig_123' },
      body: payload,
      rawBody: Buffer.from(JSON.stringify(payload))
    };
    const res = {
      status: jest.fn().mockReturnThis(),
      json: jest.fn()
    };
    const next = jest.fn();

    await paymentController.razorpayWebhook(req, res, next);

    expect(res.status).toHaveBeenCalledWith(503);
    expect(res.json).toHaveBeenCalledWith({
      success: false,
      message: 'Payment services are temporarily unavailable'
    });
  });

  it('should reject razorpayWebhook with 400 when req.rawBody is missing', async () => {
    jest.doMock('../../../src/config/razorpay', () => null);
    jest.doMock('../../../src/config/env', () => ({
      razorpay: { keyId: '', keySecret: '', webhookSecret: 'whsec_test' }
    }));

    const paymentController = require('../../../src/controllers/payment.controller');
    const req = {
      headers: { 'x-razorpay-signature': 'sig_123' },
      body: { event: 'payment.captured' }
    };
    const res = {
      status: jest.fn().mockReturnThis(),
      json: jest.fn()
    };
    const next = jest.fn();

    await paymentController.razorpayWebhook(req, res, next);

    expect(next).toHaveBeenCalledWith(expect.objectContaining({
      statusCode: 400,
      message: 'Missing raw webhook request body'
    }));
  });
});
