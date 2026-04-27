const nodemailer = require('nodemailer');
require('dotenv').config();

async function debugMail() {
    console.log('Debugging SMTP...');
    console.log('User:', process.env.MAIL_USER);
    console.log('Pass:', process.env.MAIL_PASS);

    const transporter = nodemailer.createTransport({
        service: 'gmail',
        auth: {
            user: process.env.MAIL_USER,
            pass: process.env.MAIL_PASS
        }
    });

    try {
        await transporter.verify();
        console.log('Verify Success!');
        
        const info = await transporter.sendMail({
            from: process.env.MAIL_USER,
            to: process.env.MAIL_USER,
            subject: 'Test Debug',
            text: 'It works!'
        });
        console.log('Info:', info.messageId);
    } catch (err) {
        console.error('Error:', err.message);
    }
}

debugMail();
