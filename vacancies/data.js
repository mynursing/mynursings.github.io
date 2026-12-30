/* MyNursings — Nursing vacancies data.
 *
 * ===== HOW TO ADD A NEW VACANCY =====
 * 1. Open this file on GitHub (vacancies/data.js) and press the pencil (Edit) button.
 * 2. Copy one whole block in OPEN, from its { to its }, and paste it at the top of the list.
 * 3. Change the details. Every line has [English, Hindi]. If you have no Hindi, put the English twice.
 *      org    : who is recruiting
 *      post   : the post name (and advertisement number if you like)
 *      posts  : number of posts, as text, e.g. '118'
 *      scope  : 'All India' or the state name
 *      elig   : eligibility in one or two short lines
 *      start  : first day to apply, 'YYYY-MM-DD'
 *      last   : last day to apply, 'YYYY-MM-DD'
 *      url    : the official website or notice (always the recruiting body's own site)
 *      mock   : (optional) a link to your mock tests, e.g. '/#test-tab-crpf'
 *      n      : (optional) one extra line, e.g. selection process or place of posting
 * 4. Change CHECKED to today's date, then press "Commit changes". The site updates in a minute or two.
 *
 * The page works out the status by itself from start and last:
 *   before start -> "Opens on ..." ; between start and last -> "Apply now, N days left" ;
 *   after last   -> moves to "Recently closed" for 30 days, then disappears. You never need to delete old ones.
 *
 * WATCH: big recruitments with no open form yet. Keep these short; they never expire.
 */
window.JOBS = {
  CHECKED: '2026-12-30',

  OPEN: [
    {id: 'dsssb-no-70-26',
     org: ['Delhi Subordinate Services Selection Board (DSSSB)', 'दिल्ली अधीनस्थ सेवा चयन बोर्ड (DSSSB)'],
     post: ['Nursing Officer, Department of Health & Family Welfare, Delhi — Advt. No. 07/2026, Post Code 70/26', 'नर्सिंग ऑफ़िसर, स्वास्थ्य एवं परिवार कल्याण विभाग, दिल्ली — विज्ञापन सं. 07/2026, पोस्ट कोड 70/26'],
     posts: '1355', scope: 'Delhi',
     elig: ['B.Sc Nursing or Post Basic B.Sc Nursing, or GNM with 1 year of experience in a hospital of at least 50 beds. Registration as RN or RN & RM with any Nursing Council (Delhi Nursing Council at the time of joining). Age up to 30 years on 5 February 2027 (relaxation as per rules). Pay Level 7 (₹44,900–1,42,400).',
            'B.Sc नर्सिंग या पोस्ट बेसिक B.Sc नर्सिंग, या GNM के साथ कम से कम 50 बिस्तरों वाले अस्पताल में 1 वर्ष का अनुभव। किसी भी नर्सिंग काउंसिल में RN या RN & RM पंजीकरण (नियुक्ति के समय दिल्ली नर्सिंग काउंसिल)। 5 फ़रवरी 2027 को आयु अधिकतम 30 वर्ष (नियमानुसार छूट)। वेतन स्तर 7 (₹44,900–1,42,400)।'],
     start: '2027-01-07', last: '2027-02-05',
     url: 'https://dsssb.delhi.gov.in/dsssb/vacancy-noticeadvertisement-no-072026-0',
     n: ['Notice dated 30 December 2026. UR 551, OBC 365, SC 203, ST 101, EWS 135. Apply online only at dsssbonline.nic.in (from 12 noon on 7 January to 11:59 PM on 5 February). Fee ₹100; women, SC, ST, PwBD and ex-servicemen do not pay.',
         '30 दिसंबर 2026 की सूचना। UR 551, OBC 365, SC 203, ST 101, EWS 135। केवल dsssbonline.nic.in पर ऑनलाइन आवेदन (7 जनवरी दोपहर 12 बजे से 5 फ़रवरी रात 11:59 तक)। शुल्क ₹100; महिलाएँ, SC, ST, PwBD और पूर्व सैनिक शुल्क मुक्त।']},

    {id: 'crpf-si-sn-2027',
     org: ['Central Reserve Police Force (CRPF)', 'केंद्रीय रिज़र्व पुलिस बल (CRPF)'],
     post: ['Sub-Inspector (Staff Nurse), Group B — Paramedical Staff Recruitment 2027', 'सब-इंस्पेक्टर (स्टाफ़ नर्स), ग्रुप B — पैरामेडिकल स्टाफ़ भर्ती 2027'],
     posts: '118', scope: 'All India',
     elig: ['10+2 with GNM (3 or 3½ years) and registration with a State or Central Nursing Council. Age up to 30 years on 30 January 2027 (relaxation as per rules). Pay Level 6.',
            '10+2 के साथ GNM (3 या 3½ वर्ष) और राज्य या केंद्रीय नर्सिंग काउंसिल में पंजीकरण। 30 जनवरी 2027 को आयु अधिकतम 30 वर्ष (नियमानुसार छूट)। वेतन स्तर 6।'],
     start: '2027-01-01', last: '2027-01-30',
     url: 'https://rect.crpf.gov.in',
     mock: '/#test-tab-crpf',
     n: ['Notice dated 17 December 2026. Computer-based test of 100 questions in 2 hours, then physical tests, trade test and medical exam.',
         '17 दिसंबर 2026 की सूचना। 2 घंटे में 100 प्रश्नों की कंप्यूटर आधारित परीक्षा, फिर शारीरिक परीक्षा, ट्रेड टेस्ट और मेडिकल।']},

    {id: 'hwb-nurse-a-2026',
     org: ['Heavy Water Board (HWB), Department of Atomic Energy', 'भारी पानी बोर्ड (HWB), परमाणु ऊर्जा विभाग'],
     post: ['Nurse (A), Group B — Advt. No. HWB/1/2026', 'नर्स (ए), ग्रुप B — विज्ञापन सं. HWB/1/2026'],
     posts: '9', scope: 'All India',
     elig: ['B.Sc Nursing with nurse registration (no experience needed), or 10+2 with GNM (3 years), registration and 1 year as staff nurse in a hospital of at least 50 beds. Age 18–30 years. Pay Level 7 (basic ₹44,900).',
            'B.Sc नर्सिंग और नर्स पंजीकरण (अनुभव आवश्यक नहीं), या 10+2 के साथ GNM (3 वर्ष), पंजीकरण और कम से कम 50 बिस्तरों वाले अस्पताल में स्टाफ़ नर्स के रूप में 1 वर्ष। आयु 18–30 वर्ष। वेतन स्तर 7 (मूल वेतन ₹44,900)।'],
     start: '2026-12-07', last: '2027-01-06',
     url: 'https://hwb.gov.in/recruitment-advertisement',
     n: ['Apply online through recruit.barc.gov.in. Posting at Manuguru, Kota, Vadodara, Tuticorin or Talcher. Selection: preliminary test, advanced test and skill test.',
         'recruit.barc.gov.in से ऑनलाइन आवेदन। तैनाती मणुगुरु, कोटा, वडोदरा, तूतीकोरिन या तालचेर में। चयन: प्रारंभिक परीक्षा, उन्नत परीक्षा और कौशल परीक्षा।']}
  ],

  WATCH: [
    {t: ['AIIMS NORCET-12 (Nursing Officer)', 'AIIMS NORCET-12 (नर्सिंग ऑफ़िसर)'],
     n: ['Stage I on 10 April and Stage II on 30 April 2027 as per the AIIMS calendar. The online form usually opens a few weeks before. Recruits for AIIMS and other central hospitals.',
         'AIIMS कैलेंडर के अनुसार चरण I 10 अप्रैल और चरण II 30 अप्रैल 2027। ऑनलाइन फ़ॉर्म आमतौर पर कुछ सप्ताह पहले खुलता है। AIIMS व अन्य केंद्रीय अस्पतालों के लिए भर्ती।'],
     url: 'https://aiimsexams.ac.in', mock: '/#test-tab-pre'},
    {t: ['ESIC Nursing Officer', 'ESIC नर्सिंग ऑफ़िसर'],
     n: ['Recent ESIC intakes came through NORCET. ESIC hospitals also post their own notices.', 'हाल की ESIC भर्ती NORCET से हुई। ESIC अस्पताल अपनी सूचनाएँ भी जारी करते हैं।'],
     url: 'https://www.esic.gov.in/recruitments'},
    {t: ['RRB Nursing Superintendent (Railways)', 'RRB नर्सिंग सुपरिंटेंडेंट (रेलवे)'],
     n: ['Comes with the RRB Paramedical recruitment. Check your regional RRB website.', 'RRB पैरामेडिकल भर्ती के साथ आता है। अपने क्षेत्र की RRB वेबसाइट देखें।'],
     url: 'https://indianrailways.gov.in'},
    {t: ['Military Nursing Service (MNS)', 'मिलिट्री नर्सिंग सर्विस (MNS)'],
     n: ['Short Service Commission for B.Sc and M.Sc nurses, and B.Sc Nursing admission through NEET UG.', 'B.Sc व M.Sc नर्सों के लिए शॉर्ट सर्विस कमीशन, और NEET UG से B.Sc नर्सिंग प्रवेश।'],
     url: 'https://joinindianarmy.nic.in'},
    {t: ['State staff nurse and CHO (NHM) posts', 'राज्य स्टाफ़ नर्स व CHO (NHM) पद'],
     n: ['Announced state by state on the health department, NHM and state selection board websites.', 'राज्यवार स्वास्थ्य विभाग, NHM और राज्य चयन बोर्ड की वेबसाइटों पर घोषित।'],
     url: ''}
  ]
};
