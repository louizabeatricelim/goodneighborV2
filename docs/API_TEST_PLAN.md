# GoodNeighbor API test plan

Manual checklist for the V2 API in [ITCC14API_GoodNeighbor.yaml](ITCC14API_GoodNeighbor.yaml), checked against the handlers in `server/routes`. Run it with curl or Postman against a local server. The browser workflows stay in [TESTING.md](../TESTING.md).

A case passes when the HTTP status matches and `success` plus the named `data` field match. On a fail, write down the actual status and `error.message`.

## How to run

1. `npm install`, fill `.env`, then `npm run dev`. MongoDB must be up.
2. Base URL: `http://localhost:3000` (or `PORT` from `.env`).
3. JSON calls: `Content-Type: application/json`.
4. Protected calls: `Authorization: Bearer <token>`.
5. Success body: `{ "success": true, "data": ... }`. Lists also include `meta` (`page`, `limit`, `total`, `totalPages`).
6. Error body: `{ "success": false, "error": { "message": "...", "details": { } } }`.
7. Create the admin before the admin section: `npm run create-admin -- --email admin@test.ph --name Admin`.

Upload calls are multipart. Example:

```bash
curl -s -X POST http://localhost:3000/api/files/images \
  -H "Authorization: Bearer $TOKEN_A" \
  -F "purpose=cover" \
  -F "image=@./sample.png"
```

Use a real JPG, PNG, or WEBP under 5 MB. A text file renamed to `.png` is not a real image.

## Accounts and saved values

Create these as you go. Later rows use the names in angle brackets.

| Name | Who | Email | Password |
|---|---|---|---|
| A | Host | `host.a@test.ph` | `secret123`, then `secret456` after USR-05 |
| B | Volunteer | `volunteer.b@test.ph` | `secret123` |
| C | Second volunteer | `volunteer.c@test.ph` | `secret123` |
| Admin | Administrator | `admin@test.ph` | the password you set with `create-admin` |

Save: `tokenA`, `tokenB`, `tokenC`, `tokenAdmin`, `userA`, `userB`, `userC`, `fileId`, `orgId`, `draftId`, `freeId`, `paidId`, `orgInitId`, `regB`, `regC`, `regBPaid`, `regCPaid`, `payB`, `payC`, `notifId`, `messageId`, `verA`, `verC`.

Times, both ISO 8601 with `+08:00`:

- `freeStart`: about 20 minutes from when you publish the free initiative. `freeEnd`: four hours later.
- `paidStart`: seven days ahead. `paidEnd`: four hours after `paidStart`.
- `orgStart` / `orgEnd`: same pattern as `paidStart`, and still in the future when you reach the admin organization cases.

`freeStart` has to stay in the future until B and C have registered. Attendance cases REG-16 and REG-17 run only after `freeStart` has passed.

## Shared bodies

**Free initiative** (`publish` omitted, so it stays a draft until INI-14):

```json
{
  "title": "Carmen coastal cleanup",
  "description": "A morning cleanup along the Cagayan de Oro coastline. Gloves and sacks are provided on site.",
  "category": "other",
  "startAt": "<freeStart>",
  "endAt": "<freeEnd>",
  "location": {
    "name": "Carmen Barangay Hall",
    "address": "Carmen, Cagayan de Oro",
    "city": "Cagayan de Oro",
    "province": "Misamis Oriental"
  },
  "lat": 8.4772,
  "lng": 124.6372,
  "capacity": 20,
  "requiresApproval": true
}
```

**Paid initiative** is the same shape with `title` "Barangay health seminar", `publish` true, `requiresApproval` false, `startAt` / `endAt` set to `paidStart` / `paidEnd`, and:

```json
"payment": {
  "isPaid": true,
  "fee": 150,
  "gcashName": "Host A",
  "gcashNumber": "09171234567",
  "instructions": "Send the fee then upload the receipt."
}
```

## Shared checks

Run these once, after AUTH-08. Do not repeat them on every route.

| ID | Method | Path | Actor | Request | Expect |
|---|---|---|---|---|---|
| SH-01 | GET | `/api/users/me` | Guest | No `Authorization` header | 401, `error.message` "Please log in to continue" |
| SH-02 | GET | `/api/admin/stats` | A | `tokenA` | 403, `error.message` "Administrators only" |
| SH-03 | GET | `/api/users/not-an-id` | Guest | Bad id in the path | 400 |
| SH-04 | POST | `/api/auth/register` | Guest | `{}` | 400, `error.details` names the missing fields |
| SH-05 | POST | `/api/auth/login` | Guest | Wrong password for A, then an unknown email, both with a real-looking password | Both 401 with the same `error.message`: "Incorrect email or password" |

## Meta

| ID | Method | Path | Actor | Request | Expect |
|---|---|---|---|---|---|
| META-01 | GET | `/api/health` | Guest | None | 200, `data.status` "ok", `data.database` "connected" |
| META-02 | GET | `/api/meta` | Guest | None | 200, `data.categories.medical_mission` and `data.organizationTypes.ngo` are present |
| META-03 | GET | `/api/health` | Guest | Stop network access to MongoDB, call again, then restore it | 200, `data.database` "unavailable". Optional. |

## Auth

| ID | Method | Path | Actor | Request | Expect |
|---|---|---|---|---|---|
| AUTH-01 | POST | `/api/auth/register` | Guest | `fullName` "Host A", email `host.a@test.ph`, `password` and `confirmPassword` "secret123" | 201, `data.token`, `data.user.role` "user", `data.home` "/dashboard.html". Save `tokenA`, `userA`. |
| AUTH-02 | POST | `/api/auth/register` | Guest | New email, `password` and `confirmPassword` both "short" | 400, `error.details.password` "Password must be at least 8 characters" |
| AUTH-03 | POST | `/api/auth/register` | Guest | `password` "secret123", `confirmPassword` "secret124" | 400, `error.details.confirmPassword` "Passwords do not match" |
| AUTH-04 | POST | `/api/auth/register` | Guest | `email` "not-an-email" | 400, `error.details.email` |
| AUTH-05 | POST | `/api/auth/register` | Guest | Same email as A | 409, `error.details.email` |
| AUTH-06 | POST | `/api/auth/register` | Guest | "Volunteer B", `volunteer.b@test.ph`, password "secret123" | 201. Save `tokenB`, `userB`. |
| AUTH-07 | POST | `/api/auth/register` | Guest | "Volunteer C", `volunteer.c@test.ph`, password "secret123" | 201. Save `tokenC`, `userC`. |
| AUTH-08 | POST | `/api/auth/login` | Guest | A's email and "secret123" | 200, `data.token`. Replace `tokenA`. `data.user.email` is lowercase. |
| AUTH-09 | GET | `/api/auth/me` | A | `tokenA` | 200, `data.user._id` is `userA` |

## Users

| ID | Method | Path | Actor | Request | Expect |
|---|---|---|---|---|---|
| USR-01 | GET | `/api/users/me` | A | None | 200, `data.user.email` "host.a@test.ph", `data.organizations` is an array |
| USR-02 | PATCH | `/api/users/me` | A | `{ "phone": "09171234567", "skills": ["first aid"] }` | 200, `data.user.phone` "09171234567", `data.user.skills` includes "first aid" |
| USR-03 | GET | `/api/users/me/dashboard` | A | None | 200, `data.stats` has `upcoming`, `pending`, `hosted` |
| USR-04 | GET | `/api/users/<userA>` | Guest | None | 200, `data.user.fullName` "Host A". Body has no `email`. |
| USR-05 | POST | `/api/users/me/password` | A | `{ "currentPassword": "secret123", "newPassword": "secret456", "confirmPassword": "secret456" }` | 200, `data.token`, `data.message` "Password updated". Save the new `tokenA`. The previous token on `GET /api/auth/me` is 401. |

## Files

| ID | Method | Path | Actor | Request | Expect |
|---|---|---|---|---|---|
| FIL-01 | POST | `/api/files/images` | A | Multipart field `image` (real PNG) and `purpose` "cover" | 201, `data.fileId`, `data.url` `/api/files/public/<fileId>`. Save `fileId`. |
| FIL-02 | GET | `/api/files/public/<fileId>` | Guest | None | 200, image bytes, `Content-Type` is an image type |
| FIL-03 | POST | `/api/files/images` | A | A `.txt` file renamed to `.png`, sent as `image` | 400, `error.message` "This file is not a valid image or document. Upload a JPG, PNG, WEBP." |

## Organizations

| ID | Method | Path | Actor | Request | Expect |
|---|---|---|---|---|---|
| ORG-01 | POST | `/api/organizations` | A | `{ "name": "CDO Coastal Cleanup Network", "type": "ngo" }` | 201, `data.myRole` "owner", `data.status` "active". Save `orgId`. |
| ORG-02 | GET | `/api/organizations?q=Coastal` | Guest | None | 200, `data` includes that name, `meta.total` at least 1 |
| ORG-03 | GET | `/api/organizations/<orgId>` | Guest | None | 200, `data.memberCount` at least 1, `data.initiatives` is an array |
| ORG-04 | PATCH | `/api/organizations/<orgId>` | A | `{ "description": "Weekend cleanups in Cagayan de Oro." }` | 200, `data.description` matches |
| ORG-05 | PATCH | `/api/organizations/<orgId>` | B | `{ "description": "changed by B" }` | 403 |
| ORG-06 | POST | `/api/organizations/<orgId>/members` | A | `{ "email": "volunteer.c@test.ph", "role": "member" }` | 200, members include C |
| ORG-07 | PATCH | `/api/organizations/<orgId>/members/<userC>` | A | `{ "role": "admin" }` | 200, C's `role` is "admin" |
| ORG-08 | DELETE | `/api/organizations/<orgId>/members/<userC>` | A | None | 200, members no longer include C. C's user account still exists. |

## Initiatives

INI-01 through INI-12 use a throwaway draft. INI-13 onward are the initiatives the later modules join.

| ID | Method | Path | Actor | Request | Expect |
|---|---|---|---|---|---|
| INI-01 | POST | `/api/initiatives` | A | `{ "title": "Draft only" }` | 201, `data.status` "draft". Save `draftId`. |
| INI-02 | GET | `/api/initiatives/mine?tab=draft` | A | None | 200, `data` includes `draftId` |
| INI-03 | GET | `/api/initiatives/mine/stats` | A | None | 200, `data.initiatives.draft` at least 1, `data.canHost` present |
| INI-04 | POST | `/api/initiatives/<draftId>/publish` | A | None | 400, message starts with "Cannot publish yet" |
| INI-05 | PATCH | `/api/initiatives/<draftId>` | A | `startAt` tomorrow 08:00, `endAt` tomorrow 07:00 | 400, `error.details.endAt` |
| INI-06 | PATCH | `/api/initiatives/<draftId>` | A | `{ "lat": 200, "lng": 124.6 }` | 400, `error.details.lat` |
| INI-07 | PATCH | `/api/initiatives/<draftId>` | A | `{ "capacity": 0 }` | 400, `error.details.capacity` |
| INI-08 | PATCH | `/api/initiatives/<draftId>` | A | Set a valid schedule, location, `capacity` 10, and `category` "medical_mission", then `POST .../publish` | Publish is 403. Message says only verified licensed health professionals can host medical missions. |
| INI-09 | GET | `/api/initiatives/<draftId>` | Guest | None | 404, "Initiative not found" |
| INI-10 | PATCH | `/api/initiatives/<draftId>` | B | `{ "title": "Taken over" }` | 403 |
| INI-11 | DELETE | `/api/initiatives/<draftId>` | B | None | 403 |
| INI-12 | DELETE | `/api/initiatives/<draftId>` | A | None | 200, `data.deleted` true |
| INI-13 | POST | `/api/initiatives` | A | Free initiative body | 201, `data.status` "draft". Save `freeId`. |
| INI-14 | POST | `/api/initiatives/<freeId>/publish` | A | None | 200, `data.status` "published", `data.displayStatus` "open" |
| INI-15 | GET | `/api/initiatives?q=Carmen&price=free&availability=open` | Guest | None | 200, `data` includes `freeId`, `meta.total` at least 1 |
| INI-16 | GET | `/api/initiatives/<freeId>` | Guest | None | 200, `data.title` "Carmen coastal cleanup", `data.slotsAvailable` 20 |
| INI-17 | GET | `/api/initiatives/<freeId>` | A | None | 200, `data.viewer.isHost` true |
| INI-18 | POST | `/api/initiatives` | A | Paid initiative body with `publish` true | 201, `data.status` "published", `data.payment.isPaid` true, `data.payment.fee` 150. Save `paidId`. |

Announcements and cancel are later, after someone has registered. See INI-19 to INI-22.

## Registrations

Do these while `freeStart` is still in the future.

| ID | Method | Path | Actor | Request | Expect |
|---|---|---|---|---|---|
| REG-01 | POST | `/api/registrations` | A | `{ "initiativeId": "<freeId>" }` | 400, "You are the host of this initiative" |
| REG-02 | POST | `/api/registrations` | B | `{ "initiativeId": "<freeId>", "note": "I can bring gloves." }` | 201, `data.status` "pending". Save `regB`. |
| REG-03 | POST | `/api/registrations` | B | Same `initiativeId` again | 409, already registered |
| REG-04 | GET | `/api/registrations/me` | B | None | 200, `data` includes `regB` with `status` "pending" |
| REG-05 | GET | `/api/registrations/<regB>` | B | None | 200, `data.status` "pending", `data.initiative._id` is `freeId` |
| REG-06 | GET | `/api/initiatives/<freeId>/participants` | A | None | 200, `data.items` includes B, `data.counts.pending` at least 1 |
| REG-07 | GET | `/api/initiatives/<freeId>/participants` | B | None | 403 |
| REG-08 | POST | `/api/registrations` | C | `{ "initiativeId": "<freeId>" }` | 201, `data.status` "pending". Save `regC`. |
| REG-09 | POST | `/api/registrations/<regB>/approve` | A | None | 200, `data.status` "approved" |
| REG-10 | POST | `/api/registrations/<regC>/decline` | B | `{ "reason": "Not the host" }` | 403 |
| REG-11 | POST | `/api/registrations/<regC>/decline` | A | `{ "reason": "We already have enough volunteers." }` | 200, `data.status` "declined", `data.declineReason` is that sentence |
| REG-12 | POST | `/api/registrations` | C | `{ "initiativeId": "<freeId>" }` | 201, new `_id` (decline freed the slot). Save this id as `regC`. |
| REG-13 | POST | `/api/registrations/<regC>/cancel` | C | `{ "reason": "Schedule conflict" }` | 200, `data.status` "cancelled" |
| REG-14 | POST | `/api/registrations` | C | `{ "initiativeId": "<freeId>" }` | 201, `_id` different from REG-12. Save the new `regC`. Leave it pending. |
| REG-15 | POST | `/api/registrations/<regB>/attendance` | A | `{ "status": "attended" }` before `freeStart` | 400, attendance can be recorded once the initiative has started |

REG-16 and REG-17 wait until `freeStart` has passed. Chat and payments below can run first.

| ID | Method | Path | Actor | Request | Expect |
|---|---|---|---|---|---|
| REG-16 | POST | `/api/registrations/<regB>/attendance` | A | `{ "status": "attended" }` after `freeStart` | 200, `data.status` "attended", `data.attendance.markedAt` set |
| REG-17 | POST | `/api/registrations/<regB>/attendance` | A | `{ "status": "absent" }` | 200, `data.status` "absent" |
| REG-18 | POST | `/api/registrations/<regB>/attendance` | B | `{ "status": "attended" }` | 403 |

## Announcements

| ID | Method | Path | Actor | Request | Expect |
|---|---|---|---|---|---|
| INI-19 | POST | `/api/initiatives/<freeId>/announcements` | A | `{ "title": "Call time", "message": "Meet at the barangay hall by 7:00." }` | 201, `data.recipients` at least 1 |
| INI-20 | POST | `/api/initiatives/<freeId>/announcements` | B | Same body | 403 |

## Notifications

Run as B after REG-09 and INI-19. B should already have registration and announcement notifications.

| ID | Method | Path | Actor | Request | Expect |
|---|---|---|---|---|---|
| NOT-01 | GET | `/api/notifications` | B | None | 200, `data` is a non-empty array, `meta.unread` is a number. Save one `_id` as `notifId`. |
| NOT-02 | GET | `/api/notifications/unread-count` | B | None | 200, `data.unread` at least 1 |
| NOT-03 | POST | `/api/notifications/<notifId>/read` | B | None | 200, `data.read` true |
| NOT-04 | POST | `/api/notifications/read-all` | B | None | 200, `data.updated` is a number |
| NOT-05 | GET | `/api/notifications/unread-count` | B | None | 200, `data.unread` 0 |

## Chat

B is approved (or later attended/absent), so B can use the free initiative chat. C is only pending or declined, so C cannot. Read `GET /api/chat/unread` before A opens the thread: opening the thread marks it read.

| ID | Method | Path | Actor | Request | Expect |
|---|---|---|---|---|---|
| CHT-01 | GET | `/api/chat/<freeId>` | B | None | 200, `data.messages` is an array, `data.chat.canPost` true |
| CHT-02 | GET | `/api/chat/<freeId>` | C | None | 403 |
| CHT-03 | POST | `/api/chat/<freeId>` | B | `{ "text": "See you at the hall." }` | 201, `data.mine` true, `data.text` matches. Save `messageId`. |
| CHT-04 | GET | `/api/chat/unread` | A | None | 200, `data.total` at least 1, `data.chats` includes `freeId` |
| CHT-05 | DELETE | `/api/chat/<freeId>/messages/<messageId>` | B | None | 200, `data.deleted` true |
| CHT-06 | POST | `/api/chat/<freeId>` | C | `{ "text": "Can I join?" }` | 403 |

## Payments

Register B and C on the paid initiative first. `requiresApproval` is false, so the status comes back approved and `paymentStatus` is "unpaid".

| ID | Method | Path | Actor | Request | Expect |
|---|---|---|---|---|---|
| PAY-01 | POST | `/api/registrations` | B | `{ "initiativeId": "<paidId>" }` | 201, `data.status` "approved", `data.paymentStatus` "unpaid". Save `regBPaid`. |
| PAY-02 | POST | `/api/registrations` | C | `{ "initiativeId": "<paidId>" }` | 201, `data.status` "approved". Save `regCPaid`. |
| PAY-03 | POST | `/api/payments` | B | Multipart: `registrationId` `regBPaid`, `provider` "gcash", `referenceNumber` "REF-B-1001", `amount` "150", file field `receipt` (real PNG) | 201, `data.status` "pending". Save `payB`. |
| PAY-04 | POST | `/api/payments` | C | Same reference `REF-B-1001`, otherwise valid, on `regCPaid` | 409, reference already submitted |
| PAY-05 | POST | `/api/payments` | C | New reference `REF-C-2002`, amount 150, receipt file, `regCPaid` | 201, `data.status` "pending". Save `payC`. |
| PAY-06 | GET | `/api/payments/mine` | B | None | 200, `data` includes `payB` |
| PAY-07 | GET | `/api/payments/initiative/<paidId>` | A | None | 200, `data.fee` 150, `data.items` includes both payments |
| PAY-08 | GET | `/api/payments/initiative/<paidId>` | B | None | 403 |
| PAY-09 | GET | `/api/payments/<payB>/receipt` | C | None | 403 |
| PAY-10 | GET | `/api/payments/<payB>/receipt` | A | None | 200, image bytes |
| PAY-11 | POST | `/api/payments/<payB>/confirm` | A | None | 200, `data.status` "confirmed" |
| PAY-12 | POST | `/api/payments/<payC>/reject` | A | `{}` | 400, `error.details.reason` |
| PAY-13 | POST | `/api/payments/<payC>/reject` | A | `{ "reason": "Amount does not match the fee" }` | 200, `data.status` "rejected" |
| PAY-14 | POST | `/api/payments` | C | New reference `REF-C-2003`, amount 150, receipt, `regCPaid` | 201, `data.status` "pending". A rejected payment can be submitted again. |

## Cancel a published initiative

| ID | Method | Path | Actor | Request | Expect |
|---|---|---|---|---|---|
| INI-21 | POST | `/api/initiatives/<paidId>/cancel` | A | `{ "reason": "Venue unavailable" }` | 200, `data.status` "cancelled", `data.cancellationReason` set |
| INI-22 | GET | `/api/initiatives/<paidId>` | Guest | None | 200, `data.status` "cancelled". The record is still there. |

## Verifications

A is still unverified here (INI-08 already checked the medical-mission block). Use a real PNG or PDF for `documents`.

| ID | Method | Path | Actor | Request | Expect |
|---|---|---|---|---|---|
| VER-01 | POST | `/api/verifications` | A | Multipart: `professionalType` "licensed", `profession` "Registered Nurse", `prcLicenseNumber` "RN-123456", file field `documents` | 201, `data.status` "pending". Save `verA`. |
| VER-02 | GET | `/api/verifications/me` | A | None | 200, `data.current.status` "pending", `data.requests` includes `verA`. Response has no PRC number and no document ids. |
| VER-03 | POST | `/api/verifications` | C | Multipart: `professionalType` "student", `profession` "BS Nursing", `school` "Xavier University", file field `documents` | 201, `data.status` "pending". Save `verC`. |
| VER-04 | POST | `/api/verifications` | A | Same body as VER-01 | 409, a request is already under review |

## Admin

Log in as admin first: `POST /api/auth/login` with `admin@test.ph`. Save `tokenAdmin`. Every row in this section uses `tokenAdmin` unless another actor is named. SH-02 already covered a normal user calling `/api/admin/stats`.

| ID | Method | Path | Actor | Request | Expect |
|---|---|---|---|---|---|
| ADM-01 | GET | `/api/admin/stats` | Admin | None | 200, `data.users.total` at least 3, `data.pendingVerifications` at least 1 |
| ADM-02 | GET | `/api/admin/users?q=host.a` | Admin | None | 200, `data` includes A |
| ADM-03 | GET | `/api/admin/users/<userA>` | Admin | None | 200, `data.user.email` "host.a@test.ph", `data.verifications` includes `verA` |
| ADM-04 | GET | `/api/admin/verifications?status=pending` | Admin | None | 200, `data` includes `verA` and `verC` |
| ADM-05 | GET | `/api/admin/verifications/<verA>` | Admin | None | 200, `data.prcLicenseNumber` "RN-123456", `data.documents` has a `fileId`. Save that `fileId` as `docId`. |
| ADM-06 | GET | `/api/admin/verifications/<verA>/documents/<docId>` | Admin | None | 200, file bytes |
| ADM-07 | POST | `/api/admin/verifications/<verA>/approve` | Admin | None | 200, `data.status` "verified" |
| ADM-08 | POST | `/api/admin/verifications/<verC>/reject` | Admin | `{}` | 400, `error.details.reason` |
| ADM-09 | POST | `/api/admin/verifications/<verC>/reject` | Admin | `{ "reason": "School ID photo is unreadable" }` | 200, `data.status` "rejected" |
| ADM-10 | GET | `/api/verifications/me` | A | `tokenA` | 200, `data.current.status` "verified", `data.current.type` "licensed" |
| ADM-11 | POST | `/api/initiatives` | A | Free initiative body with `category` "medical_mission", `title` "Barangay medical mission", `publish` true, and `paidStart` / `paidEnd` | 201, `data.status` "published". A verified licensed host can publish a medical mission. |
| ADM-12 | POST | `/api/admin/users/<userA>/revoke-verification` | Admin | `{ "reason": "License record could not be confirmed" }` | 200, `data.verification.status` "not_submitted" |
| ADM-13 | GET | `/api/admin/initiatives?status=published` | Admin | None | 200, `data` includes the medical mission from ADM-11 |
| ADM-14 | GET | `/api/admin/organizations?q=Coastal` | Admin | None | 200, `data` includes `orgId` |
| ADM-15 | GET | `/api/admin/payments?status=confirmed` | Admin | None | 200, `data` includes `payB` |
| ADM-16 | GET | `/api/admin/activity?action=user` | Admin | None | 200, `data` is a non-empty array, `meta.total` at least 1 |
| ADM-17 | PATCH | `/api/admin/organizations/<orgId>` | Admin | `{ "verificationStatus": "verified" }` | 200, `data.verificationStatus` "verified" |
| ADM-18 | POST | `/api/initiatives` | A | Free initiative body with `organization` `orgId`, `title` "Org hosted cleanup", `publish` true, `startAt` `orgStart`, `endAt` `orgEnd` | 201, `data.status` "published", `data.organization._id` is `orgId`. Save `orgInitId`. |
| ADM-19 | PATCH | `/api/admin/organizations/<orgId>` | Admin | `{ "status": "deactivated" }` with no reason | 400, `error.details.reason` |
| ADM-20 | PATCH | `/api/admin/organizations/<orgId>` | Admin | `{ "status": "deactivated", "reason": "Duplicate organization record" }` | 200, `data.status` "deactivated", `data.cancelledInitiatives` at least 1 |
| ADM-21 | GET | `/api/initiatives/<orgInitId>` | Guest | None | 200, `data.status` "cancelled" |
| ADM-22 | PATCH | `/api/admin/users/<userC>/status` | Admin | `{ "status": "suspended" }` | 400, reason required |
| ADM-23 | PATCH | `/api/admin/users/<userC>/status` | Admin | `{ "status": "suspended", "reason": "Test suspension" }` | 200, `data.accountStatus` "suspended" |
| ADM-24 | GET | `/api/auth/me` | C | Old `tokenC` | 401, session expired |
| ADM-25 | POST | `/api/auth/login` | Guest | C's email and "secret123" | 403, account suspended |
| ADM-26 | PATCH | `/api/admin/users/<userC>/status` | Admin | `{ "status": "active" }` | 200, `data.accountStatus` "active" |
| ADM-27 | POST | `/api/auth/login` | Guest | C's email and "secret123" | 200, `data.token`. C can log in again. |

## Suggested order

Run top to bottom. The only pause is before REG-16: wait until `freeStart`, then mark attendance. Payments, chat, cancel, verification, and admin do not depend on that wait, so they can be finished first.

```text
META → AUTH → SH → USR → FIL → ORG
  → INI-01..18 → REG-01..15 → INI-19..20 → NOT → CHT
  → PAY → INI-21..22 → (wait) REG-16..18 → VER → ADM
```
