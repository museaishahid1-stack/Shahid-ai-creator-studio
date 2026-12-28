# Shahid AI Creator Studio — Backend Foundation

यह Node.js API का शुरुआती सुरक्षित ढाँचा है। इसे मौजूदा GitHub Pages वेबसाइट के साथ भविष्य में जोड़ा जाएगा।

## अभी क्या उपलब्ध है
- `GET /api/health` स्वास्थ्य और कॉन्फ़िगरेशन स्थिति दिखाता है।
- Projects और video-job endpoints का API contract तैयार है।
- निजी endpoints authentication कॉन्फ़िगर होने तक fail-closed रहते हैं।
- PostgreSQL schema में users, projects, video jobs, usage ledger और webhook events हैं।
- Video provider default रूप से disabled है। कोई वीडियो API कॉल या भुगतान नहीं होता।

## स्थानीय विकास
1. Node.js 20 या नया इंस्टॉल करें।
2. इस फ़ोल्डर में `npm install` चलाएँ।
3. `.env.example` की कॉपी करके `.env` बनाएँ।
4. `npm start` चलाएँ।
5. `GET /api/health` खोलकर स्थिति देखें।

## Database
एक private PostgreSQL database बनाएं। उसका connection string केवल hosting provider के secret manager में `DATABASE_URL` नाम से रखें। `db/schema.sql` को सुरक्षित database console से लागू करें। Database credentials कभी GitHub, frontend JavaScript या सार्वजनिक chat में न डालें।

## Deployment
GitHub Pages केवल static frontend host करता है; यह Node API नहीं चलाता। इस backend को Node.js service support करने वाले अलग host पर deploy करें। Hosting provider के secrets में `FRONTEND_ORIGIN`, `DATABASE_URL` और auth provider settings रखें। HTTPS अनिवार्य रखें। Deploy के बाद health endpoint जांचें।

## Authentication — अभी बंद
यह API जानबूझकर निजी routes को 503 से रोकती है। Production में किसी verified external identity provider (OIDC/OAuth) का JWT issuer, audience, signature और expiry validate करने वाला middleware जोड़ें। केवल client से भेजे user ID पर भरोसा न करें। उसके बाद `req.user.id` verified identity से set करें। Homemade password storage न जोड़ें।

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
