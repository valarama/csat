const nodemailer = require('nodemailer');

const transporter = nodemailer.createTransport({
  host: 'smtp.office365.com',
  port: 587,
  secure: false,
  auth: {
    user: 'noreply@mastechdigital.com',
    pass: 'M@$te(h@$MTP$$',
  },
  tls: {
    rejectUnauthorized: false,
  },
});

console.log('Testing SMTP connection...');
transporter.verify((error, success) => {
  if (error) {
    console.error('❌ SMTP Error:', error.message);
    process.exit(1);
  } else {
    console.log('✅ SMTP Connection successful!');
    process.exit(0);
  }
});
