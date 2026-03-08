const cron = require('node-cron');
const { getExpiringConsents } = require('./db');
const { sendWhatsAppAlert } = require('./alerts');
const Groq = require('groq-sdk');
require('dotenv').config();

const groq = new Groq({ apiKey: process.env.GROQ_API_KEY });

async function generateBriefing(all, expiring, expired) {
  const expiringList = expiring.map(c =>
    `- ${c.consent_type} for ${c.customer} (expires in ${Math.ceil((new Date(c.expires_at) - Date.now()) / 86400000)} days)`
  ).join('\n') || 'None';

  const expiredList = expired.map(c =>
    `- ${c.consent_type} for ${c.customer}`
  ).join('\n') || 'None';

  const prompt = `You are a compliance assistant for a small business owner in Nigeria. 
Write a WhatsApp morning briefing message for today: ${new Date().toDateString()}.

Data:
- Total active consents tracked: ${all.length}
- Consents expiring within 7 days: ${expiring.length}
${expiringList}
- Already expired consents: ${expired.length}
${expiredList}

Write a message that:
1. Opens with a warm good morning greeting
2. Gives a quick compliance health score out of 10
3. Lists urgent consent actions they must take today
4. Gives 3 practical business tips for staying GDPR/compliance-safe this week
5. Ends with a short motivating line

Keep it conversational, like a smart business advisor texting them. 
Use emojis. Use *bold* for WhatsApp formatting. Keep it under 300 words.`;

  const response = await groq.chat.completions.create({
    model: 'llama-3.3-70b-versatile',
    messages: [{ role: 'user', content: prompt }]
  });

  return response.choices[0].message.content;
}

async function sendDailyBriefing() {
  const expiring = await getExpiringConsents(7);
  const expired = await getExpiringConsents(0);
  const all = await getExpiringConsents(9999);

  console.log('\n========================================');
  console.log('🛡️  CONSENT GUARDIAN — DAILY BRIEFING');
  console.log(`📅  ${new Date().toDateString()}`);
  console.log('========================================');
  console.log(`✅  Active consents:      ${all.length}`);
  console.log(`⚠️   Expiring in 7 days:  ${expiring.length}`);
  console.log(`🚨  Already expired:      ${expired.length}`);
  console.log('\nGenerating AI briefing...');

  const message = await generateBriefing(all, expiring, expired);

  console.log('\nAI BRIEFING GENERATED:');
  console.log(message);
  console.log('========================================\n');

  await sendWhatsAppAlert(message);
}

// Runs every day at 8:00 AM
cron.schedule('0 8 * * *', sendDailyBriefing);

// Run immediately on startup
sendDailyBriefing();

module.exports = { sendDailyBriefing };