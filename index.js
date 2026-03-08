const express = require('express');
const { extractConsentsFromVcon, detectConsentConflicts } = require('./ai');
const { saveConsent, getAllConsents, getExpiringConsents, getConsentsByCustomer, updateConsentStatus } = require('./db');
const { sendWhatsAppAlert } = require('./alerts');
require('dotenv').config();
require('./scheduler');

const app = express();
app.use(express.json());

app.post('/analyze', async (req, res) => {
  try {
    const vcon = req.body;
    const consents = await extractConsentsFromVcon(vcon);
    consents.forEach(c => saveConsent({ ...c, vconId: vcon.uuid }));
    res.json({ success: true, extracted: consents.length, consents });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.get('/ledger', async (req, res) => {
  try {
    const rows = await getAllConsents();
    res.json(rows);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.get('/expiring', async (req, res) => {
  try {
    const rows = await getExpiringConsents(7);
    res.json(rows);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.get('/customer/:name', async (req, res) => {
  try {
    const consents = await getConsentsByCustomer(req.params.name);
    const active = consents.filter(c => c.status === 'active');
    const withdrawn = consents.filter(c => c.status === 'withdrawn');
    const expired = consents.filter(c => c.status === 'expired');
    res.json({
      customer: req.params.name,
      summary: { total: consents.length, active: active.length, withdrawn: withdrawn.length, expired: expired.length },
      fullHistory: consents
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/withdraw/:id', async (req, res) => {
  try {
    await updateConsentStatus(req.params.id, 'withdrawn');
    res.json({ success: true, message: `Consent ${req.params.id} marked as withdrawn` });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/detect-conflicts', async (req, res) => {
  try {
    const { vcons } = req.body;

    for (const vcon of vcons) {
      const consents = await extractConsentsFromVcon(vcon);
      consents.forEach(c => saveConsent({ ...c, vconId: vcon.uuid }));
    }

    const analysis = await detectConsentConflicts(vcons);

    if (analysis.timeline) {
      for (const event of analysis.timeline) {
        if (event.action === 'withdrawn') {
          const consents = await getConsentsByCustomer(analysis.customerName);
          const match = consents.find(c =>
            c.consent_type.toLowerCase().includes(event.consentType.toLowerCase())
          );
          if (match) await updateConsentStatus(match.id, 'withdrawn');
        }
      }
    }

    const hasWithdrawal = analysis.timeline && analysis.timeline.some(t => t.action === 'withdrawn');
    const hasRenewal = analysis.timeline && analysis.timeline.some(t => t.action === 'renewed');
    const shouldAlert = analysis.conflictsFound || (hasWithdrawal && hasRenewal);

    if (shouldAlert) {
      const conflictMessage =
`🚨 *Consent Conflict Detected!*
👤 Customer: ${analysis.customerName}
⚠️ Risk Level: ${analysis.riskLevel.toUpperCase()}

*Conflicts Found:*
${analysis.conflicts.length > 0 ? analysis.conflicts.map(c => `→ ${c}`).join('\n') : '→ Withdrawal followed by renewal — explicit re-confirmation required'}

*Consent Timeline:*
${analysis.timeline.map(t => `${new Date(t.date).toDateString()} — ${t.consentType} was *${t.action}*`).join('\n')}

*Recommended Action:*
${analysis.recommendation}

_Respond immediately to avoid GDPR violation_ 🛡️`;

      await sendWhatsAppAlert(conflictMessage);
    }

    res.json({ success: true, analysis });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => console.log(`Consent Guardian running on port ${PORT}`));