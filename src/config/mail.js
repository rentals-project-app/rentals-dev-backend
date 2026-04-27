const nodemailer = require("nodemailer");

let transporter;

const initTransporter = async () => {
  try {
    transporter = nodemailer.createTransport({
      service: 'gmail',
      auth: {
        user: process.env.MAIL_USER,
        pass: process.env.MAIL_PASS,
      }
    });
    // Verify connection
    await transporter.verify();
    const maskedEmail = process.env.MAIL_USER ? process.env.MAIL_USER.replace(/^(.{2}).*@/, '$1***@') : '***';
    console.log(`Email service configured: Gmail (${maskedEmail})`);
  } catch (err) {
    console.warn("Gmail SMTP failed, falling back to Ethereal test email:", err.message);
    try {
      const testAccount = await nodemailer.createTestAccount();
      transporter = nodemailer.createTransport({
        host: testAccount.smtp.host,
        port: testAccount.smtp.port,
        secure: testAccount.smtp.secure,
        auth: {
          user: testAccount.user,
          pass: testAccount.pass,
        },
      });
      console.log("Ethereal test email ready:", testAccount.user);
    } catch (ethErr) {
      console.error("Failed to create Ethereal test account:", ethErr.message);
    }
  }
};

// Initialize it once
initTransporter();

const sendResetOTP = async (email, otp) => {
  try {
    if (!transporter) {
      await initTransporter();
      if (!transporter) throw new Error("Transporter not initialized");
    }

    const info = await transporter.sendMail({
      from: process.env.MAIL_FROM || '"Rentals" <noreply@rentals.dev>',
      to: email,
      subject: "Your Password Reset OTP",
      html: `
        <div style="font-family: sans-serif; max-width: 600px; margin: 0 auto; padding: 20px; border: 1px solid #e1e4e8; border-radius: 10px;">
          <h2 style="color: #2563eb; text-align: center;">Reset Your Password</h2>
          <p>Hello,</p>
          <p>You requested a password reset for your account. Please use the following One-Time Password (OTP) to proceed. This code will expire in 10 minutes.</p>
          <div style="text-align: center; margin: 30px 0; background-color: #f8fafc; padding: 20px; border-radius: 10px; border: 1px dashed #cbd5e1;">
            <p style="font-size: 32px; font-weight: 900; color: #0f172a; margin: 0; letter-spacing: 8px;">${otp}</p>
          </div>
          <p>If you didn't request this, you can safely ignore this email.</p>
          <hr style="border: none; border-top: 1px solid #e1e4e8; margin: 20px 0;" />
          <p style="font-size: 12px; color: #6a737d; text-align: center;">&copy; 2024 Rentals Management System. Secure & Reliable.</p>
        </div>
      `,
    });
    console.log("OTP Email sent:", info.messageId);
    const previewUrl = nodemailer.getTestMessageUrl(info);
    if (previewUrl) {
      console.log("Preview URL:", previewUrl);
    }
    return { success: true, otp };
  } catch (error) {
    console.error("Error sending OTP email:", error.message);
    return { success: false };
  }
};

module.exports = { sendResetOTP };
