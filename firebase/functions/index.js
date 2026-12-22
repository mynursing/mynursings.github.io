/**
 * My Nursing (mynursings.in) - payment functions.
 *
 *   createOrder    (callable)  logged-in student asks to buy a plan -> Razorpay order
 *   verifyPayment  (callable)  after Razorpay Checkout succeeds -> check signature, unlock plan
 *   razorpayWebhook (https)    Razorpay calls this on "order.paid" -> unlocks even if the
 *                              student closed the page before verifyPayment ran
 *   checkCoupon    (callable)  shows the price after a coupon, without using it
 *
 * Coupons live in Firestore coupons/<CODE> {pct, off, max, used, plans, active, expires}
 * (managed with firebase/coupon.sh). A coupon can be used once per student; a 100% coupon
 * unlocks the plan straight away without Razorpay.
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

const SUBJECTS = ['ana', 'mic', 'nut', 'psy', 'soc', 'bio', 'fon', 'msn', 'onc', 'obg', 'ped', 'chn', 'mhn', 'phr', 'ccn'];
const PRICES = {subject: 99, mcq: 799, all: 4999, mall: 499, mnotes: 199, mmcq: 299, trial: 29};   // rupees
// Subject notes pass = complete PDF notes of one subject (users/<uid>.notes).
// Subject MCQ pass = all MCQs and tests of one subject (users/<uid>.mcq).
// All-access = all notes + all MCQs and tests (users/<uid>.all).
// Older subject passes in users/<uid>.subjects also include that subject's MCQs until they expire.
// Monthly plans (30 days, renewed by buying again - nothing is charged automatically):
//   m:all   = everything, adds 30 days to users/<uid>.all
//   m:notes = PDF notes of every subject (users/<uid>.allNotes)
//   m:mcq   = every MCQ and every test, NORCET papers included (users/<uid>.allMcq)
// trial = everything for 2 days, once per account (users/<uid>.trial records that it was used).
const DAYS = {subject: 365, mcq: 365, all: 365, mall: 30, mnotes: 30, mmcq: 30, trial: 2};  // validity
const DAY_MS = 24 * 60 * 60 * 1000;

function plan(code) {
  if (code === 'all') return {kind: 'all', amount: PRICES.all * 100, label: 'All-access pass - 1 year'};
  if (code === 'm:all') return {kind: 'mall', amount: PRICES.mall * 100, label: 'Monthly all-access - 30 days'};
  if (code === 'm:notes') return {kind: 'mnotes', amount: PRICES.mnotes * 100, label: 'Monthly all subjects notes - 30 days'};
  if (code === 'm:mcq') return {kind: 'mmcq', amount: PRICES.mmcq * 100, label: 'Monthly all MCQs and tests - 30 days'};
  if (code === 'trial') return {kind: 'trial', amount: PRICES.trial * 100, label: '2-day trial - everything'};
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

const COUPON_RE = /^[A-Z0-9_-]{3,24}$/;
function couponErr(msg) { return new HttpsError('failed-precondition', msg); }

/** Check a coupon for this plan and student. Returns null when no code was given. */
async function couponFor(raw, code, uid) {
  if (!raw) return null;
  const c0 = String(raw).trim().toUpperCase();
  if (!COUPON_RE.test(c0)) throw couponErr('This coupon code is not valid.');
  const db = admin.firestore();
  const snap = await db.doc('coupons/' + c0).get();
  if (!snap.exists) throw couponErr('This coupon code is not valid.');
  const c = snap.data();
  if (c.active === false) throw couponErr('This coupon is no longer active.');
  if (c.expires && c.expires.toMillis && c.expires.toMillis() < Date.now()) throw couponErr('This coupon has expired.');
  if (c.max && (c.used || 0) >= c.max) throw couponErr('This coupon has already been used the maximum number of times.');
  const kind = plan(code).kind;
  if (kind === 'trial') throw couponErr('Coupons cannot be used on the 2-day trial.');
  if (Array.isArray(c.plans) && c.plans.length && !c.plans.includes(kind)) throw couponErr('This coupon does not apply to this plan.');
  if (uid && c.once !== false && (await db.doc('coupons/' + c0 + '/uses/' + uid).get()).exists) {
    throw couponErr('You have already used this coupon.');
  }
  return {code: c0, pct: Math.min(100, Math.max(0, Number(c.pct) || 0)), off: Math.max(0, Number(c.off) || 0)};
}

/** Price in paise after a coupon. Razorpay needs at least Rs 1, so anything between 0 and 1 becomes Rs 1. */
function discounted(amount, cp) {
  if (!cp) return amount;
  let a = Math.round(amount * (100 - cp.pct) / 100) - cp.off * 100;
  a = Math.max(0, a);
  return a > 0 && a < 100 ? 100 : a;
}

/** Unlock a plan once per payment (safe to call twice: from verifyPayment and the webhook). */
async function grant(uid, code, paymentId, orderId, amount, coupon, free) {
  const p = plan(code);
  const db = admin.firestore();
  const payRef = db.doc('payments/' + paymentId);
  const userRef = db.doc('users/' + uid);
  const cRef = coupon ? db.doc('coupons/' + coupon) : null;
  const useRef = coupon ? db.doc('coupons/' + coupon + '/uses/' + uid) : null;
  await db.runTransaction(async (tx) => {
    const done = await tx.get(payRef);
    if (done.exists) return;
    const u = await tx.get(userRef);
    const d = u.exists ? u.data() : {};
    if (cRef) {
      const [cs, us] = await Promise.all([tx.get(cRef), tx.get(useRef)]);
      const c = cs.exists ? cs.data() : {};
      // a free (100%) coupon is checked again here, so two students can't take the last use at once
      if (free && (!cs.exists || c.active === false || (c.max && (c.used || 0) >= c.max) || (c.once !== false && us.exists))) {
        throw couponErr('This coupon has just been used up. Please try another code.');
      }
      tx.set(cRef, {used: admin.firestore.FieldValue.increment(1)}, {merge: true});
      tx.set(useRef, {plan: code, paymentId, amount, at: admin.firestore.FieldValue.serverTimestamp()});
    }
    const ms = (t) => t && t.toMillis ? t.toMillis() : 0;
    const extend = (...cur) => admin.firestore.Timestamp.fromMillis(
      Math.max(Date.now(), ...cur.map(ms)) + DAYS[p.kind] * DAY_MS);
    const update = {updated: admin.firestore.FieldValue.serverTimestamp()};
    if (p.kind === 'all' || p.kind === 'mall' || p.kind === 'trial') update.all = extend(d.all);
    else if (p.kind === 'mnotes') update.allNotes = extend(d.allNotes);
    else if (p.kind === 'mmcq') update.allMcq = extend(d.allMcq);
    else if (p.kind === 'mcq') update.mcq = {[p.s]: extend(d.mcq && d.mcq[p.s], d.subjects && d.subjects[p.s])};
    else update.notes = {[p.s]: extend(d.notes && d.notes[p.s], d.subjects && d.subjects[p.s])};
    if (p.kind === 'trial' && !d.trial) update.trial = admin.firestore.FieldValue.serverTimestamp();
    tx.set(userRef, update, {merge: true});
    tx.set(payRef, {uid, plan: code, paymentId, orderId, amount, coupon: coupon || null,
      at: admin.firestore.FieldValue.serverTimestamp()});
  });
}

exports.createOrder = onCall({secrets: [KEY_ID, KEY_SECRET]}, async (req) => {
  if (!req.auth) throw new HttpsError('unauthenticated', 'Please log in first.');
  const code = req.data && req.data.plan;
  const p = plan(code);
  if (p.kind === 'trial') {
    // one trial per account: refuse once a trial has been unlocked for this login
    const u = await admin.firestore().doc('users/' + req.auth.uid).get();
    if (u.exists && u.data().trial) throw new HttpsError('failed-precondition', 'You have already used your 2-day trial. Please choose a plan.');
  }
  const cp = await couponFor(req.data && req.data.coupon, code, req.auth.uid);
  const amount = discounted(p.amount, cp);
  if (amount === 0) {
    // 100% coupon: no payment needed
    const id = ('free_' + cp.code + '_' + req.auth.uid + '_' + Date.now()).slice(0, 120);
    await grant(req.auth.uid, code, id, id, 0, cp.code, true);
    return {free: true, label: p.label};
  }
  const order = await razorpay('/orders', 'POST', {
    amount,
    currency: 'INR',
    receipt: ('mn_' + Date.now()).slice(0, 40),
    notes: {uid: req.auth.uid, plan: code, coupon: cp ? cp.code : ''},
  });
  return {orderId: order.id, amount: order.amount, currency: order.currency, keyId: KEY_ID.value(), label: p.label};
});

exports.checkCoupon = onCall(async (req) => {
  if (!req.auth) throw new HttpsError('unauthenticated', 'Please log in first.');
  const code = req.data && req.data.plan;
  const p = plan(code);
  const cp = await couponFor(req.data && req.data.coupon, code, req.auth.uid);
  if (!cp) throw couponErr('Please enter a coupon code.');
  return {code: cp.code, amount: discounted(p.amount, cp) / 100, full: p.amount / 100};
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
  await grant(req.auth.uid, order.notes.plan, paymentId, orderId, pay.amount, order.notes.coupon || null, false);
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
          await grant(order.notes.uid, order.notes.plan, pay.id, order.id, pay.amount, order.notes.coupon || null, false);
        }
      }
    }
    res.status(200).send('ok');
  } catch (e) {
    console.error('webhook error', e);
    res.status(500).send('error');
  }
});
