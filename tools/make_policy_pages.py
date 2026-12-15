"""Write terms.html, privacy.html, refund.html and contact.html (drafts - fill the [BRACKETS])."""
tpl = open('notes/chn-epi/index.html', encoding='utf-8').read()
head = tpl.split('<title>')[0]
style = tpl[tpl.index('<style>'):tpl.index('</style>') + 8]
tail = '\n<footer><a href="/">www.mynursings.in</a> · <a href="/terms.html">Terms</a> · <a href="/privacy.html">Privacy</a> · <a href="/refund.html">Refund policy</a> · <a href="/contact.html">Contact</a></footer>\n</body>\n</html>\n'
UPDATED = '14 December 2026'
NAME = '[LEGAL NAME OF OWNER / BUSINESS]'
EMAIL = '[SUPPORT EMAIL]'
PHONE = '[SUPPORT PHONE]'
ADDR = '[POSTAL ADDRESS - CITY, STATE, PIN]'

pages = {
'terms': ('Terms and conditions', f'''
<p>These terms apply to the website <b>mynursings.in</b> and the My Nursing app ("My Nursing", "we", "us"), operated by {NAME}. By using the site or buying a plan you agree to them.</p>
<h2>1. What we provide</h2>
<p>My Nursing offers nursing exam-preparation content: notes in PDF form, multiple-choice questions with answers and timed tests. Some content is free. Paid plans unlock complete PDF notes, all questions and the larger tests, as described on the <a href="/#plans">Plans</a> page.</p>
<h2>2. Plans and payment</h2>
<ul><li>Plans are a one-time payment made through Razorpay (UPI, cards, net banking, wallets). Prices are shown in Indian rupees on the Plans page.</li>
<li>A plan is valid for the period shown when you buy it (currently 1 year) and does <b>not</b> renew automatically.</li>
<li>Access is linked to the account (mobile number or email) you used to buy. You can use it on any device by logging in.</li></ul>
<h2>3. Delivery</h2>
<p>All products are digital. Access is unlocked in your account immediately after a successful payment, usually within a minute. Nothing is shipped physically. If access is not unlocked within 24 hours of a successful payment, contact us (see <a href="/contact.html">Contact</a>).</p>
<h2>4. Your account</h2>
<p>Keep your login details private. One plan is for one person. Sharing an account, or copying, recording, selling or distributing the paid notes or questions, is not allowed and may lead to the account being closed without refund.</p>
<h2>5. Content</h2>
<p>All notes, questions, diagrams and text on My Nursing are protected by copyright. The content is for study and revision only. It is not medical advice; always follow your institution's protocols and current clinical guidelines. We work to keep content accurate and up to date but cannot guarantee it is free of errors or that it matches every exam.</p>
<h2>6. Refunds</h2>
<p>See our <a href="/refund.html">Refund and cancellation policy</a>.</p>
<h2>7. Changes</h2>
<p>We may update content, prices or these terms. Changes to prices do not affect plans already bought. The date below shows the latest version.</p>
<h2>8. Contact</h2>
<p>Email: {EMAIL} · Phone: {PHONE}</p>'''),
'privacy': ('Privacy policy', f'''
<p>This policy explains what information My Nursing (mynursings.in), operated by {NAME}, collects and how it is used.</p>
<h2>Information we collect</h2>
<ul><li><b>Login details:</b> your mobile number or email address, used to create your account and let you log in.</li>
<li><b>Purchase records:</b> which plan you bought, when, the amount and the Razorpay payment ID.</li>
<li><b>Payment details:</b> card, UPI and bank details are entered on Razorpay's secure checkout and handled by Razorpay. We do not see or store them.</li>
<li><b>On your device:</b> your language choice, reading position and practice progress are saved in your browser's local storage, not on our servers.</li></ul>
<h2>How we use it</h2>
<p>Only to provide the service: logging you in, unlocking the plans you bought, answering your support requests and meeting legal and tax requirements. We do not sell your information or use it for advertising.</p>
<h2>Who processes it</h2>
<p>Accounts and purchase records are stored with Google Firebase. Payments are processed by Razorpay. Both act under their own privacy and security terms.</p>
<h2>Your choices</h2>
<p>You can ask us to show, correct or delete your account information by writing to {EMAIL}. Purchase records may be kept as long as required by law.</p>
<h2>Children</h2>
<p>My Nursing is meant for nursing students and nurses. If you are under 18, use it with a parent's or guardian's permission.</p>'''),
'refund': ('Refund and cancellation policy', f'''
<p>My Nursing sells digital study material that is unlocked immediately after payment. Please read the free previews (the first pages of every PDF and the free 20-question tests) before buying.</p>
<h2>Refunds</h2>
<ul><li><b>Payment taken but plan not unlocked:</b> if the plan is not active within 24 hours, write to us with the Razorpay payment ID. We will unlock it or refund you in full.</li>
<li><b>Double payment:</b> if you were charged twice for the same plan, the extra payment is refunded in full.</li>
<li><b>Other requests:</b> [CHOOSE ONE: "Because access is given immediately, plans are not refundable once bought." OR "You can ask for a full refund within 7 days of purchase."]</li></ul>
<p>Approved refunds are made to the original payment method through Razorpay, normally within 5-7 working days.</p>
<h2>Cancellation</h2>
<p>Plans are one-time payments and do not renew, so there is nothing to cancel. Your access ends on the date shown in <a href="/#account">My account</a>.</p>
<h2>Delivery</h2>
<p>No physical goods are shipped. Access is delivered online in your account immediately after payment.</p>
<h2>Contact</h2>
<p>Email: {EMAIL} · Phone: {PHONE}</p>'''),
'contact': ('Contact us', f'''
<p>For help with your account, payments or the content, contact My Nursing:</p>
<ul><li><b>Email:</b> {EMAIL}</li><li><b>Phone / WhatsApp:</b> {PHONE}</li><li><b>Address:</b> {ADDR}</li><li><b>Operated by:</b> {NAME}</li></ul>
<p>We usually reply within 1-2 working days. For payment issues, please include your registered mobile number or email and the Razorpay payment ID.</p>'''),
}
for slug, (title, body) in pages.items():
    html = (head + f'<title>{title} | My Nursing</title>\n<meta name="robots" content="noindex">\n' + style +
            '\n</head>\n<body>\n<header><a href="/">✚ My Nursing</a></header>\n<main>\n'
            f'<p class="crumb"><a href="/">Home</a> › {title}</p><h1>{title}</h1>{body}\n<p class="meta">Last updated: {UPDATED}</p>\n</main>' + tail)
    open(slug + '.html', 'w', encoding='utf-8').write(html)
print('wrote', ', '.join(s + '.html' for s in pages))
