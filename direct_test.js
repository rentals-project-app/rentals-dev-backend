
const nodemailer = require("nodemailer");

async function directTest() {
  console.log('Running Direct Gmail Test...');
  const transporter = nodemailer.createTransport({
    host: 'smtp.gmail.com',
    port: 587,
    secure: false,
    auth: {
      user: "phearunhoeung5@gmail.com",
      pass: "zzzghpozjgnzhvgv"
    }
  });

  try {
    const info = await transporter.sendMail({
      from: '"Test" <phearunhoeung5@gmail.com>',
      to: "phearunhoeung5@gmail.com",
      subject: "Direct Test OTP",
      text: "OTP: 123456"
    });
    console.log("SUCCESS! Message ID:", info.messageId);
  } catch (err) {
    console.error("FAILURE:", err.message);
  }
}

directTest();
