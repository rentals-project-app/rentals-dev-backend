const jwt = require('jsonwebtoken');
const bcrypt = require('bcrypt');

const FORGOT_PASSWORD_SECRET = 'your_very_secure_forgot_password_secret_key_999';
const userPassword = 'hashed_password_example'; // Simulating a hashed password
const otp = '123456';
const userId = 1;

// 1. Simulate Token Generation
const sessionToken = jwt.sign(
  { id: userId, otp },
  FORGOT_PASSWORD_SECRET + userPassword,
  { expiresIn: '10m' }
);

console.log('Session Token:', sessionToken);

// 2. Simulate Verification
try {
  const decoded = jwt.decode(sessionToken);
  console.log('Decoded ID:', decoded.id);
  
  // In real app, we fetch user.password here. We use userPassword.
  const payload = jwt.verify(sessionToken, FORGOT_PASSWORD_SECRET + userPassword);
  
  console.log('Payload OTP:', payload.otp);
  
  if (String(payload.otp) === String(otp)) {
    console.log('SUCCESS: OTP Verified!');
  } else {
    console.log('FAILURE: OTP Mismatch');
  }

  // 3. Generate Reset Token
  const resetToken = jwt.sign(
    { id: userId },
    FORGOT_PASSWORD_SECRET + userPassword + '_reset',
    { expiresIn: '15m' }
  );
  console.log('Reset Token:', resetToken);

} catch (err) {
  console.log('FAILURE: Token verification failed', err.message);
}
