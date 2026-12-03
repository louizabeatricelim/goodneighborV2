# GoodNeighbor

**A community volunteering platform for Cagayan de Oro.**

GoodNeighbor helps residents find and join volunteer initiatives around CDO: cleanups, feeding programs, relief operations and medical missions. Hosts can run free or paid initiatives, manage volunteers and track attendance. Medical initiatives can only be hosted by **verified professionals**.

> Final project for **ITCC 14**, Xavier University – Ateneo de Cagayan

---

## Features

| Who | What they can do |
|---|---|
| **Volunteers** | Explore initiatives on a list or map, register, pay fees with proof of payment, chat with their group, track their history |
| **Hosts** (any user) | Create and publish initiatives, approve or decline volunteers, verify payments, mark attendance, send announcements |
| **Verified professionals** | Licensed professionals or students verified by an admin; can host medical missions |
| **Organizations** | Groups with owners, admins and members that can host initiatives together |
| **Admins** | Verify professionals and organizations, suspend accounts, monitor initiatives, payments and activity |

Extras: in-app notifications, optional email notifications (Gmail API), and an optional AI planning assistant (Google Gemini).

## Tech stack

| Part | Tools |
|---|---|
| Frontend | HTML, CSS, JavaScript (served by Express from `public/`) |
| Backend | Node.js + Express |
| Database | MongoDB (Mongoose), file uploads in GridFS |
| Auth | JWT bearer tokens, bcrypt |
| Third-party APIs | Google Gemini (AI assistant), Gmail API (emails), OpenStreetMap / Leaflet (maps) |

## Team

| Member |
|---|
| **Barnedo, Mhark Vincent** |
| **Lim, Louiza Beatrice** |
| **Tampus, Levi Nathaniel** |
| **Tan, Frances Ryle** |

---

## Getting started

**You need:** Node.js 20+ and MongoDB. Install MongoDB Community Server locally, or use a free MongoDB Atlas database.

### 1. Start MongoDB
- **Mac (Homebrew):** `brew services start mongodb-community`
- **Windows:** the MongoDB installer runs it as a service automatically

### 2. Set up and run the server
```bash
cd server
npm install
cp .env.example .env     # Windows: copy .env.example .env
```
Open `server/.env` and set `JWT_SECRET` to a long random string. The default `MONGODB_URI` works for a local MongoDB.

```bash
npm run dev
```
Open http://localhost:3000. The backend also serves the frontend, so **there's only one thing to run**.

Check it works: `/api/health` should show `"status": "ok"` and `"database": "connected"`.

### Create the first admin
```bash
npm run create-admin -- --email admin@example.com --name "Platform Admin"
```
It asks for a password. Admin accounts can only be created this way. Log in with it and you land on the Admin page (`/admin.html`).

## Pages

| Who | Pages |
|---|---|
| Everyone | Home, Explore (list + map), Initiative details, Organizations, Public profiles |
| Volunteers | Dashboard, My history, Notifications, My profile (incl. professional verification) |
| Hosts | Host dashboard, Create / edit initiative, Manage (participants, payments, attendance, announcements) |
| Admins | Admin: overview, verifications, users, initiatives, organizations, payments, activity log |

---

## Project structure

```
goodneighborV2/
├── public/            Frontend pages (HTML/CSS/JS)
├── server/
│   ├── server.js      Starts the server
│   ├── app.js         Express setup and routes
│   ├── routes/        One file per module (auth, initiatives, registrations, ...)
│   ├── models/        MongoDB models
│   ├── services/      Business rules (registration flow, notifications, AI, email)
│   ├── utils/         Validation, responses, file storage
│   └── scripts/       Admin and setup scripts
└── docs/              API spec
```

## API documentation

The full API spec (70 endpoints) is in [docs/ITCC14API_GoodNeighbor.yaml](docs/ITCC14API_GoodNeighbor.yaml). To browse it more easily, paste it into [editor.swagger.io](https://editor.swagger.io).

All responses use the same format:
- Success: `{ "success": true, "data": ..., "meta": ... }`
- Error: `{ "success": false, "error": { "message": "...", "details": { ... } } }`
