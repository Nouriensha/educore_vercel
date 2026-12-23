// config/razorpay.js

require('dotenv').config();

const Razorpay = require('razorpay');

const keyId = process.env.RAZORPAY_KEY_ID?.trim();
const keySecret = process.env.RAZORPAY_KEY_SECRET?.trim();

let razorpay = null;

if (!keyId || !keySecret) {
  console.warn('⚠️ Razorpay credentials are not configured. Payment services will be unavailable.');
} else {
  razorpay = new Razorpay({
    key_id: keyId,
    key_secret: keySecret,
  });
}

module.exports = razorpay;