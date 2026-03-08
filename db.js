const sqlite3 = require('sqlite3').verbose();
const db = new sqlite3.Database('./consents.db');

db.serialize(() => {
  db.run(`CREATE TABLE IF NOT EXISTS consents (
    id TEXT PRIMARY KEY,
    vcon_id TEXT,
    customer TEXT,
    consent_type TEXT,
    purpose TEXT,
    duration_days INTEGER,
    scope TEXT,
    confidence TEXT,
    created_at TEXT,
    expires_at TEXT,
    status TEXT DEFAULT 'active'
  )`);
});

function saveConsent(consent) {
  const id = `${consent.vconId}-${Date.now()}`;
  const expiresAt = new Date(
    Date.now() + consent.durationDays * 86400000
  ).toISOString();

  db.run(`INSERT INTO consents VALUES (?,?,?,?,?,?,?,?,?,?,?)`,
    [id, consent.vconId, consent.customer, consent.consentType,
     consent.purpose, consent.durationDays, JSON.stringify(consent.scope),
     consent.confidence, new Date().toISOString(), expiresAt, 'active']
  );
}

function getAllConsents() {
  return new Promise((resolve, reject) => {
    db.all(`SELECT * FROM consents`, [], (err, rows) => 
      err ? reject(err) : resolve(rows)
    );
  });
}

function getExpiringConsents(daysAhead = 7) {
  return new Promise((resolve, reject) => {
    const cutoff = new Date(
      Date.now() + daysAhead * 86400000
    ).toISOString();
    db.all(
      `SELECT * FROM consents WHERE expires_at <= ? AND status = 'active'`,
      [cutoff],
      (err, rows) => err ? reject(err) : resolve(rows)
    );
  });
}

function getConsentsByCustomer(customerName) {
  return new Promise((resolve, reject) => {
    db.all(
      `SELECT * FROM consents WHERE customer LIKE ? ORDER BY created_at ASC`,
      [`%${customerName}%`],
      (err, rows) => err ? reject(err) : resolve(rows)
    );
  });
}

function updateConsentStatus(id, status) {
  return new Promise((resolve, reject) => {
    db.run(
      `UPDATE consents SET status = ? WHERE id = ?`,
      [status, id],
      (err) => err ? reject(err) : resolve()
    );
  });
}

module.exports = { saveConsent, getAllConsents, getExpiringConsents, getConsentsByCustomer, updateConsentStatus, db };
