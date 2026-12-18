/**
 * Upload the PAID content (full question banks + full PDFs) to Firebase.
 * Run once, and again whenever you add or change paid content.
 *
 * Easiest: Google Cloud Shell (already signed in as you, no key file needed):
 *   node upload_paid.js ~/paid-export mynursing mynursing.firebasestorage.app
 *
 * It signs in with `gcloud auth print-access-token`, or with the ACCESS_TOKEN
 * environment variable if you set one. Needs Node.js 18 or newer; no npm packages.
 *
 * paid-export is the folder made by tools/split_content.py (the private zip):
 *   banks/<topic>.json  ->  Firestore  banks/<topic>   { s, n, data }
 *   full/<file>.pdf     ->  Storage    full/<subject>/<file>.pdf
 * The subject of each PDF is read from the matching bank file.
 */
const fs = require('fs');
const path = require('path');
const {execSync} = require('child_process');

const [dir, project, bucket] = process.argv.slice(2);
if (!dir || !project || !bucket) {
  console.error('Usage: node upload_paid.js <paid-export folder> <project id> <storage bucket>');
  process.exit(1);
}
const FS_API = process.env.FIRESTORE_API || 'https://firestore.googleapis.com';
const GCS_API = process.env.STORAGE_API || 'https://storage.googleapis.com';

function token() {
  if (process.env.ACCESS_TOKEN) return process.env.ACCESS_TOKEN.trim();
  return execSync('gcloud auth print-access-token', {encoding: 'utf8'}).trim();
}

async function call(url, opts, what) {
  const res = await fetch(url, opts);
  if (!res.ok) {
    const body = await res.text();
    throw new Error(what + ' failed: HTTP ' + res.status + '\n' + body.slice(0, 800));
  }
  return res;
}

(async () => {
  const tok = token();
  const auth = {'Authorization': 'Bearer ' + tok, 'x-goog-user-project': project};
  const full = JSON.parse(fs.readFileSync(path.join(dir, 'questions-FULL.js'), 'utf8').split('\n')[0]
    .replace(/^window\.TOPICS=/, '').replace(/;$/, ''));
  let done = 0;
  for (const t of full) {
    const bank = JSON.parse(fs.readFileSync(path.join(dir, 'banks', t.id + '.json'), 'utf8'));
    // Firestore document banks/<topic>
    const doc = {fields: {
      s: {stringValue: bank.s},
      n: {integerValue: String(bank.qs.length)},
      data: {stringValue: JSON.stringify(bank.qs)},
    }};
    await call(`${FS_API}/v1/projects/${project}/databases/(default)/documents/banks/${encodeURIComponent(t.id)}`,
      {method: 'PATCH', headers: {...auth, 'Content-Type': 'application/json'}, body: JSON.stringify(doc)},
      'Saving questions for ' + t.id);
    // Storage object full/<subject>/<file>.pdf
    const name = 'full/' + bank.s + '/' + t.f;
    const pdf = path.join(dir, 'full', t.f);
    done++;
    if (!fs.existsSync(pdf)) {   // a questions-only pack: keep the PDF already in Storage
      console.log(`[${done}/${full.length}] uploaded ${t.id} - ${bank.qs.length} questions (PDF unchanged)`);
      continue;
    }
    await call(`${GCS_API}/upload/storage/v1/b/${encodeURIComponent(bucket)}/o?uploadType=media&name=${encodeURIComponent(name)}`,
      {method: 'POST', headers: {...auth, 'Content-Type': 'application/pdf'}, body: fs.readFileSync(pdf)},
      'Uploading ' + t.f);
    console.log(`[${done}/${full.length}] uploaded ${t.id} - ${bank.qs.length} questions, ${t.f}`);
  }
  console.log('Done. All paid content is uploaded.');
})().catch((e) => { console.error('\nERROR: ' + e.message); process.exit(1); });
