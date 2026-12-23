/**
 * My Nursing - check one Razorpay payment and, if needed, unlock its plan by hand.
 * For a payment whose plan didn't unlock (for example while the webhook was switched off).
 * Run in Google Cloud Shell through firebase/payment.sh:
 *
 *   bash ~/mn/firebase/payment.sh check  pay_XXXXXXXX   shows the plan, the student and whether it unlocked
 *   bash ~/mn/firebase/payment.sh unlock pay_XXXXXXXX   unlocks it the same way the payment functions do
 *
 * Reads the Razorpay keys from Secret Manager and Firestore with your gcloud sign-in.
 * Only a captured payment for an order made by the website can be unlocked, once per payment.
 * Node 18+, no npm packages.
 */
const {execSync} = require('child_process');
const [project, cmd, payId] = process.argv.slice(2);
const FS = process.env.FIRESTORE_API || 'https://firestore.googleapis.com';
const RZP = process.env.RAZORPAY_API || 'https://api.razorpay.com/v1';
const DAYS = {subject: 365, mcq: 365, all: 365, trial: 2};
const DAY = 864e5;
const die = (m) => { console.error('ERROR: ' + m); process.exit(1); };
const sh = (c) => execSync(c, {encoding: 'utf8'}).trim();
const secret = (n) => process.env[n] || sh(`gcloud secrets versions access latest --secret=${n} --project ${project}`);
const tok = () => process.env.ACCESS_TOKEN || sh('gcloud auth print-access-token');

async function rzp(path) {
  const auth = Buffer.from(secret('RAZORPAY_KEY_ID') + ':' + secret('RAZORPAY_KEY_SECRET')).toString('base64');
  const r = await fetch(RZP + path, {headers: {Authorization: 'Basic ' + auth}});
  const j = await r.json();
  if (!r.ok) die('Razorpay said: ' + JSON.stringify(j).slice(0, 300));
  return j;
}
const base = () => `${FS}/v1/projects/${project}/databases/(default)/documents`;
const H = () => ({Authorization: 'Bearer ' + tok(), 'x-goog-user-project': project, 'Content-Type': 'application/json'});
async function getDoc(path) {
  const r = await fetch(`${base()}/${path}`, {headers: H()});
  if (r.status === 404) return null;
  if (!r.ok) die('Firestore said: HTTP ' + r.status + ' ' + (await r.text()).slice(0, 300));
  return r.json();
}
const ms = (v) => (v && v.timestampValue ? Date.parse(v.timestampValue) : 0);
const nested = (doc, a, b) => {
  const f = (doc && doc.fields) || {};
  if (!b) return ms(f[a]);
  return ms(f[a] && f[a].mapValue && f[a].mapValue.fields && f[a].mapValue.fields[b]);
};
const day = (t) => new Date(t).toLocaleDateString('en-IN', {day: 'numeric', month: 'short', year: 'numeric'});

function planOf(code) {
  if (code === 'all') return {kind: 'all', field: 'all', name: 'All-access pass'};
  if (code === 'trial') return {kind: 'trial', field: 'all', name: '2-day trial'};
  const m = /^(sub|mcq):([a-z]+)$/.exec(code || '');
  if (m && m[1] === 'mcq') return {kind: 'mcq', field: 'mcq.' + m[2], map: 'mcq', key: m[2], name: m[2].toUpperCase() + ' MCQ pass'};
  if (m) return {kind: 'subject', field: 'notes.' + m[2], map: 'notes', key: m[2], name: m[2].toUpperCase() + ' notes pass'};
  return null;
}

(async () => {
  if (!project || !['check', 'unlock'].includes(cmd) || !/^pay_[A-Za-z0-9]+$/.test(payId || '')) {
    die('Use: payment.sh check pay_XXXX   or   payment.sh unlock pay_XXXX');
  }
  const pay = await rzp('/payments/' + payId);
  console.log(`Payment ${pay.id}: Rs ${(pay.amount || 0) / 100}, status ${pay.status}, ${new Date((pay.created_at || 0) * 1000).toLocaleString('en-IN')}`);
  if (!pay.order_id) die('This payment has no order, so it was not made on the website Plans page.');
  const order = await rzp('/orders/' + pay.order_id);
  const n = order.notes || {};
  const p = planOf(n.plan);
  if (!n.uid || !p) die('This order was not made by the website (no student or plan in its notes).');
  console.log(`Plan: ${p.name} (${n.plan}) for student ${n.uid}${n.coupon ? ', coupon ' + n.coupon : ''}`);
  const done = await getDoc('payments/' + payId);
  const user = await getDoc('users/' + n.uid);
  const until = p.map ? Math.max(nested(user, p.map, p.key), nested(user, 'subjects', p.key)) : nested(user, 'all');
  if (done) {
    console.log(`\nOK: this payment already unlocked the plan. ${until ? 'Active until ' + day(until) + '.' : ''}`);
    return;
  }
  console.log(`\nNOT UNLOCKED: no record of this payment on the website.${until > Date.now() ? ' (The student still has this plan until ' + day(until) + ' from another payment.)' : ''}`);
  if (cmd === 'check') { console.log('To unlock it, run the same command with unlock instead of check.'); return; }
  if (pay.status !== 'captured') die('Razorpay does not show this payment as captured, so it is not unlocked.');
  const end = new Date(Math.max(Date.now(), until) + DAYS[p.kind] * DAY).toISOString();
  const now = new Date().toISOString();
  const fields = {updated: {timestampValue: now}};
  const mask = ['updated'];
  if (p.map) { fields[p.map] = {mapValue: {fields: {[p.key]: {timestampValue: end}}}}; mask.push(p.field); }
  else { fields.all = {timestampValue: end}; mask.push('all'); }
  if (p.kind === 'trial' && !nested(user, 'trial')) { fields.trial = {timestampValue: now}; mask.push('trial'); }
  const q = mask.map((m) => 'updateMask.fieldPaths=' + encodeURIComponent(m)).join('&');
  // the payment record first, with currentDocument.exists=false, so a payment can't be unlocked twice
  const pr = await fetch(`${base()}/payments?documentId=${encodeURIComponent(payId)}`, {method: 'POST', headers: H(), body: JSON.stringify({fields: {
    uid: {stringValue: n.uid}, plan: {stringValue: n.plan}, paymentId: {stringValue: payId}, orderId: {stringValue: order.id},
    amount: {integerValue: String(pay.amount || 0)}, coupon: n.coupon ? {stringValue: n.coupon} : {nullValue: null},
    manual: {booleanValue: true}, at: {timestampValue: now}}})});
  if (pr.status === 409) die('This payment was unlocked a moment ago. Run check to see it.');
  if (!pr.ok) die('Firestore said: HTTP ' + pr.status + ' ' + (await pr.text()).slice(0, 300));
  const ur = await fetch(`${base()}/users/${encodeURIComponent(n.uid)}?${q}`, {method: 'PATCH', headers: H(), body: JSON.stringify({fields})});
  if (!ur.ok) die('Saved the payment record but could not update the student: HTTP ' + ur.status + ' ' + (await ur.text()).slice(0, 300));
  console.log(`\nOK: unlocked ${p.name} for this student until ${day(Date.parse(end))}.`);
})();
