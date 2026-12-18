/**
 * My Nursing (mynursings.in) - payment functions.
 *
 *   createOrder    (callable)  logged-in student asks to buy a plan -> Razorpay order
 *   verifyPayment  (callable)  after Razorpay Checkout succeeds -> check signature, unlock plan
 *   razorpayWebhook (https)    Razorpay calls this on "order.paid" -> unlocks even if the
 *                              student closed the page before verifyPayment ran
 *
 * Secrets (set once with the Firebase CLI, never put them in the website):
 *   firebase functions:secrets:set RAZORPAY_KEY_ID
 *   firebase functions:secrets:set RAZORPAY_KEY_SECRET
 *   firebase functions:secrets:set RAZORPAY_WEBHOOK_SECRET
 *
 * PRICES and DAYS below are the real prices charged. Keep paid-config.js (shown on the
 * website) in step with them.
 */
const {onCall, onRequest, HttpsError} = require('firebase-functions/v2/https');
const {setGlobalOptions} = require('firebase-functions/v2');
const {defineSecret} = require('firebase-functions/params');
const admin = require('firebase-admin');
const crypto = require('crypto');

admin.initializeApp();
setGlobalOptions({region: 'asia-south1', maxInstances: 10});

const KEY_ID = defineSecret('RAZORPAY_KEY_ID');
const KEY_SECRET = defineSecret('RAZORPAY_KEY_SECRET');
const WEBHOOK_SECRET = defineSecret('RAZORPAY_WEBHOOK_SECRET');

const SUBJECTS = ['ana', 'fon', 'msn', 'obg', 'ped', 'chn', 'mhn', 'phr', 'ccn'];
const PRICES = {subject: 99, mcq: 799, all: 4999};   // rupees
// Subject notes pass = complete PDF notes of one subject (users/<uid>.notes).
// Subject MCQ pass = all MCQs and tests of one subject (users/<uid>.mcq).
// All-access = all notes + all MCQs and tests (users/<uid>.all).
// Older subject passes in users/<uid>.subjects also include that subject's MCQs until they expire.
const DAYS = {subject: 365, mcq: 365, all: 365};  // validity
const DAY_MS = 24 * 60 * 60 * 1000;

function plan(code) {
  if (code === 'all') return {kind: 'all', amount: PRICES.all * 100, label: 'All-access pass - 1 year'};
  const m = /^(sub|mcq):([a-z]+)$/.exec(code || '');
  if (m && SUBJECTS.includes(m[2])) {
    if (m[1] === 'mcq') return {kind: 'mcq', s: m[2], amount: PRICES.mcq * 100, label: 'Subject MCQ pass (' + m[2].toUpperCase() + ') - 1 year'};
    return {kind: 'subject', s: m[2], amount: PRICES.subject * 100, label: 'Subject notes pass (' + m[2].toUpperCase() + ') - 1 year'};
  }
  throw new HttpsError('invalid-argument', 'Unknown plan.');
}

async function razorpay(path, method = 'GET', body) {
  const auth = Buffer.from(KEY_ID.value() + ':' + KEY_SECRET.value()).toString('base64');
  const res = await fetch('https://api.razorpay.com/v1' + path, {
    method,
    headers: {'Authorization': 'Basic ' + auth, 'Content-Type': 'application/json'},
    body: body ? JSON.stringify(body) : undefined,
  });
  const json = await res.json();
  if (!res.ok) {
    console.error('Razorpay error', path, json);
    throw new HttpsError('internal', 'The payment service did not respond correctly. Please try again.');
  }
  return json;
}

function safeEqual(a, b) {
  const x = Buffer.from(String(a)), y = Buffer.from(String(b));
  return x.length === y.length && crypto.timingSafeEqual(x, y);
}

/** Unlock a plan once per payment (safe to call twice: from verifyPayment and the webhook). */
async function grant(uid, code, paymentId, orderId, amount) {
  const p = plan(code);
  const db = admin.firestore();
  const payRef = db.doc('payments/' + paymentId);
  const userRef = db.doc('users/' + uid);
  await db.runTransaction(async (tx) => {
    const done = await tx.get(payRef);
    if (done.exists) return;
    const u = await tx.get(userRef);
    const d = u.exists ? u.data() : {};
    const ms = (t) => t && t.toMillis ? t.toMillis() : 0;
    const extend = (...cur) => admin.firestore.Timestamp.fromMillis(
      Math.max(Date.now(), ...cur.map(ms)) + DAYS[p.kind] * DAY_MS);
    const update = {updated: admin.firestore.FieldValue.serverTimestamp()};
    if (p.kind === 'all') update.all = extend(d.all);
    else if (p.kind === 'mcq') update.mcq = {[p.s]: extend(d.mcq && d.mcq[p.s], d.subjects && d.subjects[p.s])};
    else update.notes = {[p.s]: extend(d.notes && d.notes[p.s], d.subjects && d.subjects[p.s])};
    tx.set(userRef, update, {merge: true});
    tx.set(payRef, {uid, plan: code, paymentId, orderId, amount,
      at: admin.firestore.FieldValue.serverTimestamp()});
  });
}

exports.createOrder = onCall({secrets: [KEY_ID, KEY_SECRET]}, async (req) => {
  if (!req.auth) throw new HttpsError('unauthenticated', 'Please log in first.');
  const code = req.data && req.data.plan;
  const p = plan(code);
  const order = await razorpay('/orders', 'POST', {
    amount: p.amount,
    currency: 'INR',
    receipt: ('mn_' + Date.now()).slice(0, 40),
    notes: {uid: req.auth.uid, plan: code},
  });
  return {orderId: order.id, amount: order.amount, currency: order.currency, keyId: KEY_ID.value(), label: p.label};
});

exports.verifyPayment = onCall({secrets: [KEY_ID, KEY_SECRET]}, async (req) => {
  if (!req.auth) throw new HttpsError('unauthenticated', 'Please log in first.');
  const {orderId, paymentId, signature} = req.data || {};
  if (!orderId || !paymentId || !signature) throw new HttpsError('invalid-argument', 'Missing payment details.');
  const expected = crypto.createHmac('sha256', KEY_SECRET.value()).update(orderId + '|' + paymentId).digest('hex');
  if (!safeEqual(expected, signature)) throw new HttpsError('permission-denied', 'Payment could not be verified.');
  const order = await razorpay('/orders/' + orderId);
  if (!order.notes || order.notes.uid !== req.auth.uid) throw new HttpsError('permission-denied', 'This payment belongs to another account.');
  let pay = await razorpay('/payments/' + paymentId);
  if (pay.order_id !== orderId) throw new HttpsError('permission-denied', 'Payment and order do not match.');
  if (pay.status === 'authorized') {
    pay = await razorpay('/payments/' + paymentId + '/capture', 'POST', {amount: pay.amount, currency: pay.currency});
  }
  if (pay.status !== 'captured') throw new HttpsError('failed-precondition', 'Payment is not complete yet. If money was deducted, it will be confirmed automatically.');
  await grant(req.auth.uid, order.notes.plan, paymentId, orderId, pay.amount);
  return {ok: true};
});

exports.razorpayWebhook = onRequest({secrets: [KEY_ID, KEY_SECRET, WEBHOOK_SECRET]}, async (req, res) => {
  const sig = req.get('x-razorpay-signature') || '';
  const expected = crypto.createHmac('sha256', WEBHOOK_SECRET.value()).update(req.rawBody).digest('hex');
  if (!safeEqual(expected, sig)) {
    res.status(400).send('bad signature');
    return;
  }
  try {
    const ev = req.body || {};
    if (ev.event === 'order.paid') {
      const p = ev.payload || {};
      const orderId = p.order && p.order.entity && p.order.entity.id;
      const paymentId = p.payment && p.payment.entity && p.payment.entity.id;
      if (orderId && paymentId) {
        // Ask Razorpay itself instead of trusting the message, so only a real,
        // completed payment can unlock a plan (even if the webhook secret leaked).
        const [order, pay] = await Promise.all([
          razorpay('/orders/' + encodeURIComponent(orderId)),
          razorpay('/payments/' + encodeURIComponent(paymentId)),
        ]);
        if (order.status === 'paid' && pay.status === 'captured' && pay.order_id === order.id &&
            order.notes && order.notes.uid && order.notes.plan) {
          await grant(order.notes.uid, order.notes.plan, pay.id, order.id, pay.amount);
        }
      }
    }
    res.status(200).send('ok');
  } catch (e) {
    console.error('webhook error', e);
    res.status(500).send('error');
  }
});
