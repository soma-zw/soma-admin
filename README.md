# Soma AI API

Only the AI server. The admin app is a separate file (`soma-admin.html`).

## Put it online
1. Get a key at console.groq.com (API Keys).
2. Upload these files to a GitHub repo.
3. In Render: New > Web Service > pick the repo. Runtime Node, build `npm install`, start `npm start`, plan Free.
4. Environment variables: `GROQ_API_KEY` (never put it in GitHub), `DEMO_CODE` (any password), optional `GROQ_MODEL`.
5. Deploy, then open the `onrender.com` link. It should say "Soma AI is running".

## Connect the app
Open `soma-admin.html`, send a message, and paste the Render link when asked. Then enter the demo code and send again.
To skip the question, set `AI_URL` in the file (search for `const AI_URL`).

## Before a presentation
- A free Render service sleeps when idle. Open the link a few minutes early.
- Groq's free plan is small (about 8,000 tokens a minute, 200,000 a day).

Names, classes, marks, attendance and awards go to Groq. Keep to sample data until the school and parents agree.
