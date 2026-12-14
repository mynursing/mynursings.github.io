/* My Nursing - settings for login and paid plans.
 *
 * While FIREBASE.apiKey is empty the site runs in DEMO MODE: login accepts any details,
 * "payments" are pretend, and paid content is read from a local folder. Never publish
 * the site in demo mode - fill in the values below first (see SETUP-PAID.md).
 *
 * The prices shown here are for display. The amount actually charged is set in
 * firebase/functions/index.js - keep the two the same.
 */
window.MN_CONFIG = {
  FIREBASE: {
    apiKey: '',              // from Firebase console > Project settings > Your apps > Web app
    authDomain: '',
    projectId: '',
    storageBucket: '',
    appId: ''
  },
  REGION: 'asia-south1',     // where the payment functions run (Mumbai)
  PRICES: { subject: 99, all: 799 },   // rupees
  DAYS: { subject: 365, all: 365 },    // validity of each plan
  FREE_TEST_SIZE: 20,        // free tests have this many questions
  CONTACT_EMAIL: ''          // shown on plan and account pages for payment help
};
