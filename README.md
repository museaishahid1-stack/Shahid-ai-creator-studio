# Shahid AI Creator Studio

A mobile-friendly Hindi creator workspace for planning AI videos and organizing creator workflows.

## Open the studio

- [Main Creator Dashboard](https://museaishahid1-stack.github.io/Shahid-ai-creator-studio/)
- [Video Studio](https://museaishahid1-stack.github.io/Shahid-ai-creator-studio/video-studio.html)
- [Google Sign-In](https://museaishahid1-stack.github.io/Shahid-ai-creator-studio/login.html)
- [Creator Guides](https://museaishahid1-stack.github.io/Shahid-ai-creator-studio/guides.html)

## What works today

- Browser-based prompt, script-brief, thumbnail, and social-post templates.
- Video project settings, scene cards, prompt packages, local save/load, and TXT/JSON export.
- Local reference image/video preview; selected media is not uploaded by the preview feature.
- Google OIDC लॉगिन और निजी क्लाउड प्रोजेक्ट API का कोड मौजूद है; इन सुविधाओं का उपयोग तभी करें जब लाइव सर्वर पर पहचान-जाँच और डेटाबेस दोनों सफलतापूर्वक काम कर रहे हों।
- Optional five-second Shotstack Sandbox text-card test render. It is watermarked, may be subject to provider quotas, and does not create AI footage.

## Important: what is not enabled

This project does **not** currently generate cinematic AI video or AI images by itself. AI video provider integration is disabled. External AI services may have their own free limits, usage credits, and paid plans. No paid provider or Production API key should be enabled without the owner's explicit approval.

## Current architecture

- Frontend: static HTML/CSS/JavaScript hosted on GitHub Pages.
- Backend: Node.js + Express on Render.
- Database: PostgreSQL on Neon.
- Authentication: Google Identity Services on the frontend; Google OIDC ID token verification on the backend.
- Video assembly test: Shotstack Sandbox only.

## Development

Backend instructions and environment requirements are in [backend/README.md](backend/README.md).

Backend checks run with:

```bash
cd backend
npm install
npm test
```

## Owner safety

Keep `DATABASE_URL` and `SHOTSTACK_API_KEY` only in Render's environment secrets. Never commit passwords, private tokens, ID tokens, database URLs, or provider keys.
