require('dotenv').config();
const { sendResetOTP } = require('./src/config/mail');

async function testGmail() {
    console.log('Testing Gmail SMTP configuration...');
    // IMPORTANT: Make sure you updated MAIL_USER in your .env with your actual gmail address!
    const testEmail = process.env.MAIL_USER;
    
    if (!testEmail || testEmail === 'your_email@gmail.com') {
        console.error('ERROR: Please update MAIL_USER in your .env file with your actual Gmail address first.');
        return;
    }

    const result = await sendResetOTP(testEmail, '123456');
    if (result.success) {
        console.log(`SUCCESS: Email sent successfully to ${testEmail}!`);
        console.log('Check your inbox (and spam folder) for the 6-digit OTP code.');
    } else {
        console.log('FAILURE: Failed to send email. Check your SMTP credentials and App Password.');
    }
}

testGmail();


