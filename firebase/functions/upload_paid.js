/**
 * Upload the PAID content (full question banks + full PDFs) to Firebase.
 * Run once, and again whenever you add or change paid content:
 *
 *   cd firebase/functions
 *   npm install
 *   export GOOGLE_APPLICATION_CREDENTIALS=/path/to/service-account.json   (Windows: set ...)
 *   node upload_paid.js /path/to/paid-export YOUR-BUCKET-NAME
 *
 * paid-export is the folder made by tools/split_content.py:
 *   banks/<topic>.json  ->  Firestore  banks/<topic>   { s, n, data }
 *   full/<file>.pdf     ->  Storage    full/<subject>/<file>.pdf
 * The subject of each PDF is read from the matching bank file.
 */
const fs = require('fs');
const path = require('path');
const admin = require('firebase-admin');

const [dir, bucketName] = process.argv.slice(2);
if (!dir || !bucketName) {
  console.error('Usage: node upload_paid.js <paid-export folder> <storage bucket name>');
  process.exit(1);
}
admin.initializeApp({storageBucket: bucketName});
const db = admin.firestore();
const bucket = admin.storage().bucket();

(async () => {
  const full = JSON.parse(fs.readFileSync(path.join(dir, 'questions-FULL.js'), 'utf8').split('\n')[0]
    .replace(/^window\.TOPICS=/, '').replace(/;$/, ''));
  for (const t of full) {
    const bank = JSON.parse(fs.readFileSync(path.join(dir, 'banks', t.id + '.json'), 'utf8'));
    await db.doc('banks/' + t.id).set({s: bank.s, n: bank.qs.length, data: JSON.stringify(bank.qs)});
    const pdf = path.join(dir, 'full', t.f);
    await bucket.upload(pdf, {destination: 'full/' + bank.s + '/' + t.f, metadata: {contentType: 'application/pdf'}});
    console.log('uploaded', t.id, '-', bank.qs.length, 'questions,', t.f);
  }
  console.log('Done.');
})().catch((e) => { console.error(e); process.exit(1); });
