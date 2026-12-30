/* MyNursings - settings for login and paid plans.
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
    apiKey: 'AIzaSyALfERf41gCaOdwy8V8DwJ5dGaU6cl6EXQ',   // from Firebase console > Project settings > Your apps > Web app
    authDomain: 'mynursing.firebaseapp.com',
    projectId: 'mynursing',
    storageBucket: 'mynursing.firebasestorage.app',
    appId: '1:35897305266:web:d25ddc8bbea78dafd981ab'
  },
  REGION: 'asia-south1',     // where the payment functions run (Mumbai)
  PRICES: { subject: 99, mcq: 199, all: 1499, mall: 199, mnotes: 99, mmcq: 149, trial: 2 },  // rupees: subject = notes of one subject; mcq = MCQs and tests of one subject; all = everything;
                                                 // mall / mnotes / mmcq = monthly everything / all notes / all MCQs (renew automatically); trial = everything for 2 days, once per account, then renews at the mall price every month
  DAYS: { subject: 365, mcq: 365, all: 365, mall: 30, mnotes: 30, mmcq: 30, trial: 2 },    // validity of each plan
  FREE_TEST_SIZE: 20,        // quick topic test size for students with a plan
  FREE_PER_DAY: 10,          // students without a plan: free questions per day in total (practice + quick tests)
  FREE_SUBJECTS: ['eng', 'aan', 'aph', 'aso', 'aps', 'nfo', 'abi', 'anu', 'nfb', 'hni', 'amc', 'pha', 'pat', 'ahn', 'phb', 'pgn', 'ahb', 'pve', 'chi', 'mha', 'cha', 'edu', 'frn', 'chj', 'mhb', 'nml', 'oba', 'chb', 'nrs', 'obb'],   // subjects that are free for everyone: complete PDF notes in preview/, no login, not sold
  FREE_SETS: ['n12-1'],      // practice sets any logged-in student can take free (a sample of the paid sets; also listed in firebase/firestore.rules)
  OPEN_SETS: ['dsssb-1'],    // sample sets open to everyone, even without login (each is a public file: mocks/<set>.json)
  // Student reviews on the Plans page. Real reviews only, used with the student's permission.
  // The section stays hidden while this list is empty. Example: {name: 'First name', about: 'B.Sc. Nursing, city', text: 'Their own words'}
  REVIEWS: [],
  CONTACT_EMAIL: 'support@mynursings.in'          // shown on plan and account pages for payment help
};
