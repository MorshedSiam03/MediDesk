# MediDesk

Office software. First part: MiGRAMS "Foreign Workers Information for Malaysia" forms —
passport reading (AI with Google Gemini, browser OCR as backup), the form, and the office PDF.

Same stack as SVTC: React + Vite + Tailwind/daisyUI (client), Express + MongoDB (server).

## Run on this PC
```
cd server && cp .env.example .env   # fill JWT_SECRET, ADMIN_*, GEMINI_API_KEY
npm install && npm run seed && npm run dev      # API on http://localhost:5002
cd client && cp .env.example .env && npm install && npm run dev   # site on http://localhost:5175
```

## Roles
- **Admin**: everything — users, deleting forms, activity log
- **Staff**: make and edit MiGRAMS forms

## Moving the SVTC MiGRAMS forms here (once)
```
cd server && SVTC_MONGODB_URI="mongodb://.../svtc?authSource=admin" npm run import-svtc
```
