const twilio = require('twilio');
require('dotenv').config();

const client = twilio(
  process.env.TWILIO_ACCOUNT_SID,
  process.env.TWILIO_AUTH_TOKEN
);

async function sendWhatsAppAlert(message) {
  await client.messages.create({
    body: message,
    from: process.env.WHATSAPP_FROM,
    to: process.env.WHATSAPP_TO
  });
  console.log('WhatsApp alert sent!');
}

module.exports = { sendWhatsAppAlert }; 
