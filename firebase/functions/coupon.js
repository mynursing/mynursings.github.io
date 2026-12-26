/**
 * My Nursing - add, change, switch off or list coupon codes (Firestore coupons/<CODE>).
 * Run in Google Cloud Shell through firebase/coupon.sh:
 *
 *   bash ~/mn/firebase/coupon.sh add  CODE PERCENT MAXUSES [plans]   e.g.  add HARD100 100 5
 *   bash ~/mn/firebase/coupon.sh flat CODE RUPEES  MAXUSES [plans]   e.g.  flat SAVE200 200 50
 *   bash ~/mn/firebase/coupon.sh off  CODE                           switch a coupon off
 *   bash ~/mn/firebase/coupon.sh list                                 show all coupons
 *
 * plans (optional, comma-separated): all, subject, mcq = yearly; mall, mnotes, mmcq = monthly
 *   (default: every yearly plan). On a monthly plan the discount is for the first month only and
 *   the plan must be named, e.g.  flat NURSE200 200 50 mall . The trial takes no coupons.
 * Each student can use a coupon once. Uses already made are kept when a coupon is changed.
 * Signs in with `gcloud auth print-access-token` (or ACCESS_TOKEN). Node 18+, no npm packages.
 */
const {execSync} = require('child_process');
const [project, cmd, rawCode, val, max, plans] = process.argv.slice(2);
const API = process.env.FIRESTORE_API || 'https://firestore.googleapis.com';
const base = `${API}/v1/projects/${project}/databases/(default)/documents/coupons`;
const tok = () => (process.env.ACCESS_TOKEN || execSync('gcloud auth print-access-token', {encoding: 'utf8'})).trim();
const H = () => ({'Authorization': 'Bearer ' + tok(), 'x-goog-user-project': project, 'Content-Type': 'application/json'});
const die = (m) => { console.error('ERROR: ' + m); process.exit(1); };

async function call(url, opts) {
  const r = await fetch(url, opts);
  const t = await r.text();
  if (!r.ok) die('HTTP ' + r.status + '\n' + t.slice(0, 600));
  return t ? JSON.parse(t) : {};
}
function code() {
  const c = String(rawCode || '').trim().toUpperCase();
  if (!/^[A-Z0-9_-]{3,24}$/.test(c)) die('Coupon code must be 3-24 letters, numbers, _ or -.');
  return c;
}
async function save(fields) {
  const mask = Object.keys(fields).map((f) => 'updateMask.fieldPaths=' + f).join('&');
  await call(`${base}/${code()}?${mask}`, {method: 'PATCH', headers: H(), body: JSON.stringify({fields})});
}
const num = (n) => ({integerValue: String(n)});

(async () => {
  if (!project) die('Missing project id.');
  if (cmd === 'add' || cmd === 'flat') {
    const v = parseInt(val, 10), m = parseInt(max, 10);
    if (!(v > 0)) die('Give the discount, e.g. add HARD100 100 5');
    if (cmd === 'add' && v > 100) die('Percent must be 1 to 100.');
    if (!(m > 0)) die('Give the maximum number of uses, e.g. add HARD100 100 5');
    const pl = (plans || '').split(',').map((x) => x.trim()).filter(Boolean);
    if (pl.some((x) => !['all', 'subject', 'mcq', 'mall', 'mnotes', 'mmcq'].includes(x))) die('plans can be: all, subject, mcq, mall, mnotes, mmcq');
    await save({
      pct: num(cmd === 'add' ? v : 0), off: num(cmd === 'flat' ? v : 0), max: num(m),
      active: {booleanValue: true}, once: {booleanValue: true},
      plans: {arrayValue: {values: pl.map((x) => ({stringValue: x}))}},
    });
    console.log(`OK: ${code()} = ${cmd === 'add' ? v + '% off' : 'Rs ' + v + ' off'}, up to ${m} uses, ${pl.length ? 'plans: ' + pl.join(', ') : 'all yearly plans'}.`);
  } else if (cmd === 'off') {
    await save({active: {booleanValue: false}});
    console.log(`OK: ${code()} is switched off.`);
  } else if (cmd === 'list') {
    const j = await call(base + '?pageSize=300', {headers: H()});
    const docs = j.documents || [];
    if (!docs.length) console.log('No coupons yet.');
    for (const d of docs) {
      const f = d.fields || {}, g = (k) => f[k] ? (f[k].integerValue || f[k].booleanValue) : undefined;
      const pct = +(g('pct') || 0), off = +(g('off') || 0);
      console.log(`${d.name.split('/').pop().padEnd(16)} ${pct ? pct + '% off' : 'Rs ' + off + ' off'}  used ${g('used') || 0}/${g('max') || '-'}  ${f.active && f.active.booleanValue === false ? 'OFF' : 'active'}`);
    }
  } else {
    die('Use: add | flat | off | list   (see the top of coupon.js)');
  }
})().catch((e) => die(e.message));
