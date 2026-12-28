# Shahid AI Creator Studio — Backend Foundation

यह Node.js API का शुरुआती सुरक्षित ढाँचा है। इसे मौजूदा GitHub Pages वेबसाइट के साथ भविष्य में जोड़ा जाएगा।

## अभी क्या उपलब्ध है
- `GET /api/health` स्वास्थ्य और कॉन्फ़िगरेशन स्थिति दिखाता है।
- Projects और video-job endpoints का API contract तैयार है।
- निजी endpoints authentication कॉन्फ़िगर होने तक fail-closed रहते हैं।
- PostgreSQL schema में users, projects, video jobs, usage ledger और webhook events हैं।
- Video provider default रूप से disabled है। कोई वीडियो API कॉल या भुगतान नहीं होता।
- Root में `render.yaml` Render पर Singapore region में free Node web service बनाने की deployment configuration देता है।
- `.github/workflows/backend-ci.yml` backend tests को GitHub Actions में चलाता है।

## Free hosting की जरूरी सीमाएँ
- Render Free web service 15 मिनट बिना traffic रहने पर sleep हो सकती है; अगली request पर जागने में लगभग एक मिनट लग सकता है। यह हमेशा चालू production service की गारंटी नहीं है।
- Render का free Postgres 30 दिन बाद expire होता है, इसलिए इस project के लिए Render free database इस्तेमाल न करें।
- सुझाया गया database विकल्प Neon Free है: $0, बिना credit card; 1 GB storage, 100 compute-hours और 5 GB monthly egress प्रति project। Compute 5 मिनट idle रहने पर scale-to-zero होता है। सीमा पार होने पर database service रुक सकती है। हमेशा usage dashboard देखें।
- Free tiers बदल सकते हैं। कोई paid upgrade या billing enable करने से पहले कीमत और limits खुद जाँचें।

## Deployment — Render
1. Render पर GitHub account से sign in करें।
2. New > Blueprint चुनें और `museaishahid1-stack/Shahid-ai-creator-studio` repository connect करें।
3. Render root में मौजूद `render.yaml` पढ़कर service का preview दिखाएगा। Region Singapore और plan Free verify करें।
4. Deploy करने से पहले कोई paid plan न चुनें। यदि dashboard payment method या paid plan माँगे, रुकें और आगे बढ़ने से पहले जाँचें।
5. Service बनने के बाद Render dashboard में Environment में Neon से मिला `DATABASE_URL` secret डालें। Connection string को GitHub या public chat में कभी न डालें।
6. Deploy होने पर `https://YOUR-SERVICE.onrender.com/api/health` खोलकर health response देखें।

## Database — Neon
1. Neon की official site पर account बनाएँ और Free plan ही चुनें।
2. Region Singapore चुनें, यदि project creation में उपलब्ध हो।
3. PostgreSQL connection string को copy करके केवल Render Environment में `DATABASE_URL` नाम से save करें।
4. Neon SQL Editor में `db/schema.sql` की सामग्री चलाएँ। यह tables बनाता है; किसी existing data को delete करने के लिए नहीं है।
5. Health endpoint में database status `connected` दिखना चाहिए।

## स्थानीय विकास
1. Node.js 20 या नया इंस्टॉल करें।
2. इस फ़ोल्डर में `npm install` चलाएँ।
3. `.env.example` की कॉपी करके `.env` बनाएँ।
4. `npm start` चलाएँ।
5. `GET /api/health` खोलकर स्थिति देखें।

## Authentication — OIDC bridge तैयार, provider configuration बाकी
- Backend में OIDC JWT verification middleware जोड़ा गया है। यह remote JWKS से signing keys लेकर signature, issuer, audience, expiry और allowed algorithm validate करता है।
- Verified token के `sub` को database के `users` table में provider के साथ सुरक्षित रूप से map किया जाता है। Client से भेजे गए user ID पर भरोसा नहीं किया जाता।
- इसे चालू करने से पहले Render Environment में `AUTH_MODE=oidc`, `OIDC_ISSUER`, `OIDC_AUDIENCE`, `OIDC_JWKS_URL` और `OIDC_PROVIDER` सही provider के आधिकारिक मानों के साथ सेट करने होंगे।
- जब तक ये मान नहीं दिए जाते, private API fail-closed रहती है। Google/अन्य provider का चुनाव और उसके dashboard में app registration अलग से करना बाकी है।
- Homemade password storage न जोड़ें; provider की official OIDC configuration ही इस्तेमाल करें।


### Google Sign-In के लिए सटीक configuration
Google Cloud Console में एक OAuth Client ID (Web application) बनाना होगा। यह account-owner consent वाला कदम है; ChatGPT आपके Google Cloud account में credentials नहीं बना सकता।

**Authorized JavaScript origin**
`https://museaishahid1-stack.github.io`

**Authorized redirect URI**
Google Identity Services के इस प्रारंभिक credential-button flow में redirect URI की जरूरत नहीं है; JavaScript origin ही authorize करें।

**Frontend**
`login.html` में `GOOGLE_CLIENT_ID` की placeholder value को Google से मिले Client ID से बदलें। Client ID सार्वजनिक identifier है; Client Secret को इस static frontend में कभी न डालें।

**Render Environment में ये मान जोड़ें**
- `AUTH_MODE=oidc`
- `OIDC_ISSUER=https://accounts.google.com`
- `OIDC_AUDIENCE=<Google OAuth Web Client ID>`
- `OIDC_JWKS_URL=https://www.googleapis.com/oauth2/v3/certs`
- `OIDC_PROVIDER=google`
- `FRONTEND_ORIGIN=https://museaishahid1-stack.github.io`

Client ID को `OIDC_AUDIENCE` में भी वही exact value रखें। सभी variables save करने के बाद Render redeploy करे। फिर `/api/health` में `auth: oidc_ready` जाँचें और login page से test करें। यदि Google OAuth consent screen Testing mode में है, तो जिस Google account से test करेंगे उसे Test users में जोड़ना होगा। कभी भी Client Secret, access token या ID token किसी chat या GitHub commit में paste न करें।

## Video generation — अभी बंद
किसी provider की API key अभी configure नहीं है। Provider adapter, webhook signature verification, job worker, retries, timeout, moderation, user consent और per-user spending limits जोड़ने के बाद ही paid generation सक्षम करें। Provider charges हो सकते हैं; user की स्पष्ट अनुमति के बिना कोई paid call न करें।

## सुरक्षा और संचालन
- Secrets केवल host secret manager में रखें।
- CORS में सिर्फ वास्तविक frontend origin allow करें।
- Rate limits और request size limits को traffic के अनुसार tune करें।
- Production logs में prompts, tokens या personal data अनावश्यक रूप से न रखें।
- नियमित database backups और restore test करें।
- Payment webhook signature और idempotency verification लागू किए बिना payment status पर भरोसा न करें।
- यह प्रारंभिक scaffold है, audited production service नहीं।
