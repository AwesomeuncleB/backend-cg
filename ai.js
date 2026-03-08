const Groq = require('groq-sdk');
require('dotenv').config();

const groq = new Groq({ apiKey: process.env.GROQ_API_KEY });

async function extractConsentsFromVcon(vcon) {
  const transcript = vcon.dialog.map(d => d.body).join(' ');
  const customer = vcon.parties.find(p => p.role === 'customer')?.name;

  const response = await groq.chat.completions.create({
    model: 'llama-3.3-70b-versatile',
    messages: [
      {
        role: 'user',
        content: `Analyze this call transcript. Extract ALL consent instances.
Return ONLY a JSON array, no explanation, no markdown.
Each object must have:
- consentType (e.g. 'marketing emails')
- purpose (what they agreed to)
- durationDays (number extracted from transcript, default 90 if unclear)
- scope (array of strings)
- confidence ('high', 'medium', or 'low')
Customer name: ${customer}
Transcript: ${transcript}
IMPORTANT: Always include "customer": "${customer}" in every object in the array.`
      }
    ]
  });

  const raw = response.choices[0].message.content;
  const clean = raw.replace(/```json|```/g, '').trim();
  return JSON.parse(clean);
}

async function detectConsentConflicts(vcons) {
  const summary = vcons.map(v => ({
    uuid: v.uuid,
    date: v.created_at,
    transcript: v.dialog.map(d => d.body).join(' ')
  }));

  const response = await groq.chat.completions.create({
    model: 'llama-3.3-70b-versatile',
    messages: [
      {
        role: 'user',
        content: `You are a compliance AI. Analyze these conversations from the SAME customer in chronological order.
Detect any consent conflicts, withdrawals, changes, or renewals across all conversations.
Return ONLY a JSON object, no explanation, no markdown.

The object must have:
- customerName (string)
- conflictsFound (boolean)
- riskLevel ('low', 'medium', 'high')
- timeline (array of objects with: date, event, consentType, action — where action is 'granted', 'withdrawn', 'renewed', or 'changed')
- conflicts (array of strings describing each conflict found)
- recommendation (string — what the business should do right now)

Conversations:
${JSON.stringify(summary, null, 2)}`
      }
    ]
  });

  const raw = response.choices[0].message.content;
  const clean = raw.replace(/```json|```/g, '').trim();
  return JSON.parse(clean);
}

module.exports = { extractConsentsFromVcon, detectConsentConflicts };