# WhatsApp Lead CRM — Master Schema & Architecture Reference

> **Single source of truth.** Return to this file before implementing or changing anything.
> Last updated: 2026-06-09

---

## Table of Contents

1. [Project Overview](#1-project-overview)
2. [Tech Stack](#2-tech-stack)
3. [Architecture Layers](#3-architecture-layers)
4. [Folder Structure](#4-folder-structure)
5. [Database Schema](#5-database-schema)
6. [Prisma Schema](#6-prisma-schema)
7. [Enums & Constants](#7-enums--constants)
8. [API Routes](#8-api-routes)
9. [Request / Response Contracts](#9-request--response-contracts)
10. [Validation Schemas (Zod)](#10-validation-schemas-zod)
11. [WhatsApp Service Flow](#11-whatsapp-service-flow)
12. [Environment Variables](#12-environment-variables)
13. [Security](#13-security)
14. [Deployment Topology](#14-deployment-topology)
15. [Logging](#15-logging)
16. [Scalability](#16-scalability)
17. [WhatsApp Limitations](#17-whatsapp-limitations)
18. [Risks](#18-risks)
19. [Implementation Phases](#19-implementation-phases)
20. [Open Decisions](#20-open-decisions)

---

## 1. Project Overview

**Goal:** Production-ready CRM for an IT company that connects to WhatsApp Business via `whatsapp-web.js`, captures inbound leads automatically, stores them in MySQL, and provides an admin dashboard.

**Core flows:**

| Actor | Flow |
|-------|------|
| Admin | Login → Dashboard → Search/filter leads → Update status → View message history |
| System | QR auth → Persist session → Auto reconnect → Inbound message → Create/update lead → Store message → Log activity |
| DevOps | Ubuntu VPS → Nginx (TLS) → PM2 → Node.js → MySQL |

**v1 scope:**

| In scope | Out of scope |
|----------|--------------|
| Inbound lead capture | Outbound campaign automation |
| Admin dashboard | Multi-tenant SaaS |
| Message history per lead | Official WhatsApp Cloud API |
| Search & status pipeline | Horizontal scaling (multiple VPS) |
| QR auth + session persistence | |

---

## 2. Tech Stack

| Layer | Technology |
|-------|------------|
| Runtime | Node.js 22 |
| Framework | Express.js (ES Modules) |
| Database | SQLite (local dev) — file `prisma/dev.db` |
| ORM | Prisma |
| Frontend | Bootstrap 5 + EJS views |
| Auth | JWT (HttpOnly cookie recommended) |
| Validation | Zod |
| WhatsApp | whatsapp-web.js + qrcode |
| Logging | Winston |
| Process manager | PM2 (fork mode, 1 instance) |
| Reverse proxy | Nginx |
| OS | Ubuntu 24.04 |

---

## 3. Architecture Layers

```
┌─────────────────────────────────────────────────────────────┐
│  Presentation: views/ + public/ + Nginx                       │
└──────────────────────────┬──────────────────────────────────┘
                           │ HTTP
┌──────────────────────────▼──────────────────────────────────┐
│  Routes: src/routes/          (thin — no business logic)      │
└──────────────────────────┬──────────────────────────────────┘
                           │
┌──────────────────────────▼──────────────────────────────────┐
│  Middleware: src/middleware/  (auth, validate, rate limit)  │
└──────────────────────────┬──────────────────────────────────┘
                           │
┌──────────────────────────▼──────────────────────────────────┐
│  Controllers: src/controllers/ (parse req, call service)    │
└──────────────────────────┬──────────────────────────────────┘
                           │
┌──────────────────────────▼──────────────────────────────────┐
│  Validation: src/models/       (Zod schemas)                  │
└──────────────────────────┬──────────────────────────────────┘
                           │
┌──────────────────────────▼──────────────────────────────────┐
│  Services: src/services/      (business logic)              │
└──────────────────────────┬──────────────────────────────────┘
                           │
┌──────────────────────────▼──────────────────────────────────┐
│  Repositories: src/repositories/ (Prisma data access only)    │
└──────────────────────────┬──────────────────────────────────┘
                           │
┌──────────────────────────▼──────────────────────────────────┐
│  Infrastructure: MySQL, Winston, whatsapp-web.js            │
└─────────────────────────────────────────────────────────────┘
```

**Request flow example:**

```
PATCH /api/leads/:id/status
  → rateLimitMiddleware
  → authMiddleware (JWT)
  → validateMiddleware(updateStatusSchema)
  → leadController.updateStatus
  → leadService.updateStatus
  → leadRepository.update
  → activityRepository.create
  → JSON response
```

**Rules:**

- ES Modules (`"type": "module"`)
- async/await only — no callbacks
- No business logic in routes
- No duplicated code
- No placeholder / TODO / mock code
- Environment variables for all config
- Error handling on every async path

---

## 4. Folder Structure

```
whtsapp_site_synet/
├── src/
│   ├── controllers/
│   │   ├── authController.js
│   │   ├── dashboardController.js
│   │   ├── leadController.js
│   │   ├── messageController.js
│   │   ├── whatsappController.js
│   │   ├── userController.js
│   │   └── labelController.js
│   ├── services/
│   │   ├── authService.js
│   │   ├── dashboardService.js
│   │   ├── leadService.js
│   │   ├── messageService.js
│   │   ├── whatsappService.js
│   │   ├── activityService.js
│   │   ├── userService.js
│   │   └── labelService.js
│   ├── repositories/
│   │   ├── userRepository.js
│   │   ├── leadRepository.js
│   │   ├── messageRepository.js
│   │   ├── activityRepository.js
│   │   └── labelRepository.js
│   ├── middleware/
│   │   ├── authMiddleware.js
│   │   ├── validateMiddleware.js
│   │   ├── rateLimitMiddleware.js
│   │   ├── errorHandler.js
│   │   └── notFoundHandler.js
│   ├── models/
│   │   ├── authSchemas.js
│   │   ├── leadSchemas.js
│   │   ├── userSchemas.js
│   │   ├── labelSchemas.js
│   │   └── commonSchemas.js
│   ├── routes/
│   │   ├── index.js
│   │   ├── authRoutes.js
│   │   ├── dashboardRoutes.js
│   │   ├── leadRoutes.js
│   │   ├── whatsappRoutes.js
│   │   ├── userRoutes.js
│   │   └── labelRoutes.js
│   └── utils/
│       ├── logger.js
│       ├── constants.js
│       ├── apiResponse.js
│       ├── phoneNormalizer.js
│       └── AppError.js
├── views/
│   ├── layouts/
│   │   └── main.ejs
│   ├── partials/
│   │   ├── header.ejs
│   │   ├── footer.ejs
│   │   ├── navbar.ejs
│   │   └── alerts.ejs
│   ├── auth/
│   │   └── login.ejs
│   ├── dashboard/
│   │   └── index.ejs
│   ├── leads/
│   │   ├── index.ejs
│   │   └── detail.ejs
│   └── whatsapp/
│       └── status.ejs
├── public/
│   ├── css/
│   │   └── app.css
│   └── js/
│       ├── api.js
│       ├── auth.js
│       ├── dashboard.js
│       ├── leads.js
│       └── whatsapp.js
├── prisma/
│   ├── schema.prisma
│   ├── migrations/
│   └── seed.js
├── logs/                    # gitignored
├── .wwebjs_auth/            # gitignored — WhatsApp session
├── server.js
├── ecosystem.config.cjs
├── .env.example
├── .gitignore
├── package.json
├── PROJECT_RULES.md
├── SCHEMA.md                # this file
└── README.md
```

---

## 5. Database Schema

### 5.1 Entity Relationship Diagram

```
users ──────┬──────< leads (assigned_to_id)
            │
            └──────< activities (user_id)

leads ──────┬──────< messages
            ├──────< activities (lead_id)
            └──────<> labels (via lead_labels)

labels
```

### 5.2 Table: `users`

| Column | Type | Constraints | Notes |
|--------|------|-------------|-------|
| id | INT | PK, AUTO_INCREMENT | |
| email | VARCHAR(255) | UNIQUE, NOT NULL | Login identifier |
| password_hash | VARCHAR(255) | NOT NULL | bcrypt |
| name | VARCHAR(255) | NOT NULL | Display name |
| role | ENUM | NOT NULL, DEFAULT `ADMIN` | v1: ADMIN only |
| is_active | BOOLEAN | NOT NULL, DEFAULT true | Soft deactivate |
| created_at | DATETIME | NOT NULL | |
| updated_at | DATETIME | NOT NULL | |

### 5.3 Table: `leads`

| Column | Type | Constraints | Notes |
|--------|------|-------------|-------|
| id | INT | PK, AUTO_INCREMENT | |
| phone | VARCHAR(20) | UNIQUE, NOT NULL | E.164 normalized |
| name | VARCHAR(255) | NULL | From WhatsApp contact |
| email | VARCHAR(255) | NULL | Manual entry |
| company | VARCHAR(255) | NULL | Manual entry |
| status | ENUM | NOT NULL, DEFAULT `NEW` | See §7 |
| notes | TEXT | NULL | Admin notes |
| source | VARCHAR(50) | NOT NULL, DEFAULT `whatsapp` | |
| assigned_to_id | INT | FK → users.id, NULL | Nullable |
| last_message_at | DATETIME | NULL | Updated on each message |
| created_at | DATETIME | NOT NULL | |
| updated_at | DATETIME | NOT NULL | |

### 5.4 Table: `messages`

| Column | Type | Constraints | Notes |
|--------|------|-------------|-------|
| id | INT | PK, AUTO_INCREMENT | |
| lead_id | INT | FK → leads.id, NOT NULL | |
| whatsapp_message_id | VARCHAR(255) | UNIQUE, NOT NULL | Idempotency key |
| direction | ENUM | NOT NULL | `INBOUND` \| `OUTBOUND` |
| body | TEXT | NULL | Text content |
| media_type | VARCHAR(50) | NULL | e.g. image, document |
| media_url | VARCHAR(500) | NULL | Stored path or URL |
| is_read | BOOLEAN | NOT NULL, DEFAULT false | |
| message_timestamp | DATETIME | NOT NULL | WhatsApp message time |
| created_at | DATETIME | NOT NULL | DB insert time |

### 5.5 Table: `labels`

| Column | Type | Constraints | Notes |
|--------|------|-------------|-------|
| id | INT | PK, AUTO_INCREMENT | |
| name | VARCHAR(100) | UNIQUE, NOT NULL | e.g. Hot, Follow-up |
| color | VARCHAR(7) | NOT NULL | Hex e.g. `#0d6efd` |
| created_at | DATETIME | NOT NULL | |

### 5.6 Table: `lead_labels` (junction)

| Column | Type | Constraints | Notes |
|--------|------|-------------|-------|
| lead_id | INT | FK → leads.id, PK composite | |
| label_id | INT | FK → labels.id, PK composite | |

### 5.7 Table: `activities`

| Column | Type | Constraints | Notes |
|--------|------|-------------|-------|
| id | INT | PK, AUTO_INCREMENT | |
| lead_id | INT | FK → leads.id, NULL | Null for system events |
| user_id | INT | FK → users.id, NULL | Null for system events |
| type | VARCHAR(50) | NOT NULL | See §7 |
| description | VARCHAR(500) | NOT NULL | Human-readable |
| metadata | JSON | NULL | old/new values, extras |
| created_at | DATETIME | NOT NULL | |

### 5.8 Indexes

| Table | Index | Purpose |
|-------|-------|---------|
| users | UNIQUE(email) | Login lookup |
| leads | UNIQUE(phone) | Inbound message match |
| leads | INDEX(status) | Filter by pipeline stage |
| leads | INDEX(created_at) | New leads metric |
| leads | INDEX(last_message_at) | Sort by recent activity |
| leads | INDEX(assigned_to_id) | Filter by assignee |
| messages | UNIQUE(whatsapp_message_id) | Prevent duplicates |
| messages | INDEX(lead_id, message_timestamp) | Message history |
| activities | INDEX(created_at) | Timeline feed |
| activities | INDEX(lead_id) | Lead activity history |
| lead_labels | PK(lead_id, label_id) | M2M lookup |

### 5.9 Data Integrity Rules

| Rule | Behavior |
|------|----------|
| New phone inbound | Create lead with status `NEW` |
| Known phone inbound | Append message, update `last_message_at` |
| Duplicate `whatsapp_message_id` | Skip insert (idempotent) |
| Status change | Always insert `activities` row with old/new in metadata |
| User delete | Deactivate (`is_active = false`), never hard delete |
| Group WhatsApp messages | Ignored in v1 — direct chats only |

---

## 6. Prisma Schema

```prisma
generator client {
  provider = "prisma-client-js"
}

datasource db {
  provider = "sqlite"
  url      = env("DATABASE_URL")
}

enum UserRole {
  ADMIN
}

enum LeadStatus {
  NEW
  CONTACTED
  QUOTATION_SENT
  WON
  LOST
}

enum MessageDirection {
  INBOUND
  OUTBOUND
}

model User {
  id           Int        @id @default(autoincrement())
  email        String     @unique @db.VarChar(255)
  passwordHash String     @map("password_hash") @db.VarChar(255)
  name         String     @db.VarChar(255)
  role         UserRole   @default(ADMIN)
  isActive     Boolean    @default(true) @map("is_active")
  createdAt    DateTime   @default(now()) @map("created_at")
  updatedAt    DateTime   @updatedAt @map("updated_at")

  assignedLeads Lead[]     @relation("AssignedLeads")
  activities    Activity[]

  @@map("users")
}

model Lead {
  id              Int          @id @default(autoincrement())
  phone           String       @unique @db.VarChar(20)
  name            String?      @db.VarChar(255)
  email           String?      @db.VarChar(255)
  company         String?      @db.VarChar(255)
  status          LeadStatus   @default(NEW)
  notes           String?      @db.Text
  source          String       @default("whatsapp") @db.VarChar(50)
  assignedToId    Int?         @map("assigned_to_id")
  lastMessageAt   DateTime?    @map("last_message_at")
  createdAt       DateTime     @default(now()) @map("created_at")
  updatedAt       DateTime     @updatedAt @map("updated_at")

  assignedTo      User?        @relation("AssignedLeads", fields: [assignedToId], references: [id])
  messages        Message[]
  activities      Activity[]
  labels          LeadLabel[]

  @@index([status])
  @@index([createdAt])
  @@index([lastMessageAt])
  @@index([assignedToId])
  @@map("leads")
}

model Message {
  id                Int              @id @default(autoincrement())
  leadId            Int              @map("lead_id")
  whatsappMessageId String           @unique @map("whatsapp_message_id") @db.VarChar(255)
  direction         MessageDirection
  body              String?          @db.Text
  mediaType         String?          @map("media_type") @db.VarChar(50)
  mediaUrl          String?          @map("media_url") @db.VarChar(500)
  isRead            Boolean          @default(false) @map("is_read")
  messageTimestamp  DateTime         @map("message_timestamp")
  createdAt         DateTime         @default(now()) @map("created_at")

  lead              Lead             @relation(fields: [leadId], references: [id])

  @@index([leadId, messageTimestamp])
  @@map("messages")
}

model Label {
  id        Int         @id @default(autoincrement())
  name      String      @unique @db.VarChar(100)
  color     String      @db.VarChar(7)
  createdAt DateTime    @default(now()) @map("created_at")

  leads     LeadLabel[]

  @@map("labels")
}

model LeadLabel {
  leadId  Int @map("lead_id")
  labelId Int @map("label_id")

  lead    Lead  @relation(fields: [leadId], references: [id], onDelete: Cascade)
  label   Label @relation(fields: [labelId], references: [id], onDelete: Cascade)

  @@id([leadId, labelId])
  @@map("lead_labels")
}

model Activity {
  id          Int      @id @default(autoincrement())
  leadId      Int?     @map("lead_id")
  userId      Int?     @map("user_id")
  type        String   @db.VarChar(50)
  description String   @db.VarChar(500)
  metadata    Json?
  createdAt   DateTime @default(now()) @map("created_at")

  lead        Lead?    @relation(fields: [leadId], references: [id])
  user        User?    @relation(fields: [userId], references: [id])

  @@index([createdAt])
  @@index([leadId])
  @@map("activities")
}
```

---

## 7. Enums & Constants

### 7.1 Lead Status

| Enum value | UI label |
|------------|----------|
| `NEW` | New |
| `CONTACTED` | Contacted |
| `QUOTATION_SENT` | Quotation Sent |
| `WON` | Won |
| `LOST` | Lost |

> Note: `PROJECT_RULES.md` says "Proposal Sent". Canonical enum is `QUOTATION_SENT`.

### 7.2 Message Direction

| Value | Meaning |
|-------|---------|
| `INBOUND` | Received from WhatsApp contact |
| `OUTBOUND` | Sent from CRM (if enabled) |

### 7.3 Activity Types

| Type | Trigger |
|------|---------|
| `LEAD_CREATED` | New lead from unknown phone |
| `STATUS_CHANGED` | Admin changes lead status |
| `MESSAGE_RECEIVED` | Inbound WhatsApp message stored |
| `LEAD_UPDATED` | Name, notes, assignee, etc. changed |
| `LABEL_ADDED` | Label attached to lead |
| `LABEL_REMOVED` | Label detached from lead |
| `USER_LOGIN` | Admin login success |
| `WHATSAPP_CONNECTED` | Client ready |
| `WHATSAPP_DISCONNECTED` | Client disconnected |

### 7.4 WhatsApp Connection States

| State | Meaning |
|-------|---------|
| `disconnected` | Not connected |
| `qr_pending` | Waiting for QR scan |
| `connecting` | Initializing client |
| `ready` | Connected and listening |

### 7.5 Default Pagination

| Constant | Value |
|----------|-------|
| `DEFAULT_PAGE` | 1 |
| `DEFAULT_LIMIT` | 20 |
| `MAX_LIMIT` | 100 |

---

## 8. API Routes

### 8.1 Authentication

| Method | Route | Auth | Description |
|--------|-------|------|-------------|
| POST | `/api/auth/login` | Public | Email + password → JWT cookie |
| POST | `/api/auth/logout` | JWT | Clear session |
| GET | `/api/auth/me` | JWT | Current user profile |

### 8.2 Dashboard

| Method | Route | Auth | Description |
|--------|-------|------|-------------|
| GET | `/api/dashboard/stats` | JWT | Total leads, new leads, conversion rate, by status |
| GET | `/api/dashboard/recent-messages` | JWT | Last N messages across all leads |
| GET | `/api/dashboard/activity` | JWT | Activity timeline (paginated) |

### 8.3 Leads

| Method | Route | Auth | Description |
|--------|-------|------|-------------|
| GET | `/api/leads` | JWT | List with search, filter, pagination |
| GET | `/api/leads/:id` | JWT | Lead detail + labels + assignee |
| PATCH | `/api/leads/:id` | JWT | Update name, email, company, notes, assignee |
| PATCH | `/api/leads/:id/status` | JWT | Change status + activity log |
| POST | `/api/leads/:id/labels` | JWT | Attach label |
| DELETE | `/api/leads/:id/labels/:labelId` | JWT | Detach label |

**GET `/api/leads` query params:**

| Param | Type | Example |
|-------|------|---------|
| q | string | Search phone, name, company, notes |
| status | LeadStatus | `NEW` |
| assignedTo | int | User ID |
| page | int | `1` |
| limit | int | `20` |
| sort | string | `last_message_at:desc` |

### 8.4 Messages

| Method | Route | Auth | Description |
|--------|-------|------|-------------|
| GET | `/api/leads/:id/messages` | JWT | Paginated message history |

### 8.5 WhatsApp

| Method | Route | Auth | Description |
|--------|-------|------|-------------|
| GET | `/api/whatsapp/status` | JWT | Connection state |
| GET | `/api/whatsapp/qr` | JWT | Base64 QR (only when `qr_pending`) |
| POST | `/api/whatsapp/reconnect` | JWT | Force reconnect (rate-limited) |

### 8.6 Users (Admin)

| Method | Route | Auth | Description |
|--------|-------|------|-------------|
| GET | `/api/users` | Admin | List users |
| POST | `/api/users` | Admin | Create admin |
| PATCH | `/api/users/:id` | Admin | Update name, password, active |
| DELETE | `/api/users/:id` | Admin | Deactivate user |

### 8.7 Labels

| Method | Route | Auth | Description |
|--------|-------|------|-------------|
| GET | `/api/labels` | JWT | All labels |
| POST | `/api/labels` | Admin | Create label |
| PATCH | `/api/labels/:id` | Admin | Update label |
| DELETE | `/api/labels/:id` | Admin | Delete if unused |

### 8.8 Web Pages

| Method | Route | Auth | Page |
|--------|-------|------|------|
| GET | `/health` | Public | Health check |
| GET | `/login` | Public | Login form |
| GET | `/` | JWT | Dashboard |
| GET | `/leads` | JWT | Lead list + search |
| GET | `/leads/:id` | JWT | Lead detail + messages |
| GET | `/whatsapp` | JWT | QR + connection status |

---

## 9. Request / Response Contracts

### 9.1 Success Response

```json
{
  "success": true,
  "data": {},
  "meta": {
    "page": 1,
    "limit": 20,
    "total": 150
  }
}
```

### 9.2 Error Response

```json
{
  "success": false,
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "Invalid input",
    "details": []
  }
}
```

### 9.3 Error Codes

| Code | HTTP | When |
|------|------|------|
| `VALIDATION_ERROR` | 400 | Zod validation failed |
| `UNAUTHORIZED` | 401 | Missing or invalid JWT |
| `FORBIDDEN` | 403 | Insufficient role |
| `NOT_FOUND` | 404 | Resource not found |
| `CONFLICT` | 409 | Duplicate email, phone, etc. |
| `RATE_LIMITED` | 429 | Too many requests |
| `INTERNAL_ERROR` | 500 | Unhandled server error |

### 9.4 Dashboard Stats Response

```json
{
  "success": true,
  "data": {
    "totalLeads": 150,
    "newLeads": 12,
    "newLeadsPeriodDays": 7,
    "conversionRate": 18.5,
    "wonCount": 28,
    "lostCount": 45,
    "byStatus": {
      "NEW": 40,
      "CONTACTED": 25,
      "QUOTATION_SENT": 12,
      "WON": 28,
      "LOST": 45
    }
  }
}
```

---

## 10. Validation Schemas (Zod)

### 10.1 Auth

```javascript
loginSchema = {
  email:    string().email(),
  password: string().min(8)
}
```

### 10.2 Lead

```javascript
updateLeadSchema = {
  name:         string().max(255).optional(),
  email:        string().email().optional().nullable(),
  company:      string().max(255).optional().nullable(),
  notes:        string().max(5000).optional().nullable(),
  assignedToId: number().int().positive().optional().nullable()
}

updateStatusSchema = {
  status: enum(['NEW','CONTACTED','QUOTATION_SENT','WON','LOST'])
}

leadListQuerySchema = {
  q:          string().max(100).optional(),
  status:     enum([...LeadStatus]).optional(),
  assignedTo: number().int().positive().optional(),
  page:       number().int().min(1).default(1),
  limit:      number().int().min(1).max(100).default(20),
  sort:       string().regex(/^(created_at|last_message_at|name):(asc|desc)$/).optional()
}
```

### 10.3 User

```javascript
createUserSchema = {
  email:    string().email(),
  password: string().min(8),
  name:     string().min(1).max(255)
}

updateUserSchema = {
  name:      string().min(1).max(255).optional(),
  password:  string().min(8).optional(),
  isActive:  boolean().optional()
}
```

### 10.4 Label

```javascript
createLabelSchema = {
  name:  string().min(1).max(100),
  color: string().regex(/^#[0-9A-Fa-f]{6}$/)
}
```

---

## 11. WhatsApp Service Flow

```
whatsappService (singleton)
  │
  ├── LocalAuth({ dataPath: WHATSAPP_SESSION_PATH })
  ├── client.initialize()
  │
  ├── on('qr')           → store QR string, state = qr_pending
  ├── on('authenticated')→ state = connecting
  ├── on('ready')        → state = ready, log WHATSAPP_CONNECTED
  ├── on('disconnected') → state = disconnected, backoff reconnect
  │
  └── on('message'):
        ├── skip if message.from includes '@g.us' (groups)
        ├── extract phone, name, body, timestamp, media
        ├── messageService.handleInbound()
        │     ├── check whatsapp_message_id unique
        │     ├── leadService.findOrCreateByPhone()
        │     ├── messageRepository.create()
        │     └── leadRepository.updateLastMessageAt()
        └── activityService.log(MESSAGE_RECEIVED)
              └── activityService.log(LEAD_CREATED) if new lead
```

**Reconnect policy:**

| Attempt | Delay |
|---------|-------|
| 1 | 5s |
| 2 | 15s |
| 3 | 30s |
| 4+ | 60s (cap) |

---

## 12. Environment Variables

```env
# App
NODE_ENV=production
PORT=3000

# Database
DATABASE_URL="file:./prisma/dev.db"

# JWT
JWT_SECRET=<strong-random-64-char-secret>
JWT_EXPIRES_IN=24h
JWT_COOKIE_NAME=crm_token

# Security
BCRYPT_ROUNDS=12
RATE_LIMIT_WINDOW_MS=900000
RATE_LIMIT_MAX=100
LOGIN_RATE_LIMIT_MAX=5

# WhatsApp
WHATSAPP_SESSION_PATH=./.wwebjs_auth

# Seed (first deploy only)
ADMIN_EMAIL=admin@yourcompany.com
ADMIN_PASSWORD=<strong-initial-password>
ADMIN_NAME=Admin

# Logging
LOG_LEVEL=info
LOG_DIR=./logs
```

---

## 13. Security

| Control | Implementation |
|---------|----------------|
| Transport | TLS via Nginx + Let's Encrypt |
| Auth | JWT in HttpOnly, Secure, SameSite=Strict cookie |
| Passwords | bcrypt, cost from `BCRYPT_ROUNDS` |
| Headers | Helmet + Nginx security headers |
| Rate limiting | Global + stricter on `/api/auth/login` |
| Input | Zod on all body, query, params |
| SQL injection | Prisma parameterized queries |
| Secrets | `.env` on server only — never committed |
| Network | MySQL bound to 127.0.0.1; UFW: 22, 80, 443 |
| Session files | `.wwebjs_auth/` chmod 700, not in git |

---

## 14. Deployment Topology

```
Internet
   │
   ▼
Nginx :443  (TLS, reverse proxy, static cache)
   │
   ▼
PM2 fork → Node.js :3000  (Express + whatsapp-web.js)
   │
   ├── .wwebjs_auth/  (session persistence)
   └── logs/          (Winston output)
   │
   ▼
MySQL 8 :3306  (localhost only)
```

**PM2:** `fork` mode, **1 instance** — never cluster (WhatsApp session conflict).

**Ubuntu packages:** Node 22, MySQL 8, Nginx, Chromium/Puppeteer deps, PM2.

---

## 15. Logging

| Transport | File | Level | Content |
|-----------|------|-------|---------|
| Console | — | info+ | Dev / PM2 stdout |
| File | `logs/error.log` | error | Stack traces, failures |
| File | `logs/combined.log` | info+ | General app events |
| File | `logs/activity.log` | info | Audit-style events |

**DB `activities` table** = user-facing timeline on dashboard.

---

## 16. Scalability

### v1 limits (single VPS)

| Dimension | Limit |
|-----------|-------|
| WhatsApp connections | 1 per VPS |
| PM2 instances | 1 fork |
| Admins concurrent | 10–50 |
| Leads | ~100k with indexes |
| Messages/day | ~1,000–5,000 |

### Bottlenecks

1. Headless Chromium (RAM ~300–500MB+)
2. Per-message writes (message + lead update + activity)
3. Single VPS = single point of failure

### Future scale path

1. Vertical scaling (more RAM/CPU)
2. Redis + BullMQ for message processing queue
3. Split API server + WhatsApp worker process
4. Migrate to WhatsApp Cloud API for compliance
5. MySQL read replica for reporting

**Never:** PM2 cluster or multiple nodes with same WhatsApp session.

---

## 17. WhatsApp Limitations

| Limitation | Impact |
|------------|--------|
| Unofficial client | Can break on Meta updates; not ToS-compliant at scale |
| QR re-auth required | Session expires — manual scan needed |
| One number per session | One CRM instance per WhatsApp number |
| Chromium dependency | Needs RAM + Ubuntu browser deps |
| Group messages | Must filter out — v1 direct chats only |
| Ban risk | Avoid bulk outbound; use dedicated Business number |
| VPS migration | Requires session folder migration or new QR scan |
| Media | Needs storage strategy (disk path in v1) |

---

## 18. Risks

| Risk | Severity | Mitigation |
|------|----------|------------|
| whatsapp-web.js breakage | Critical | Monitor lib updates; plan Cloud API migration |
| Account ban | High | Dedicated number; no spam; inbound focus |
| Session corruption | High | Backup `.wwebjs_auth/`; controlled reconnect |
| JWT theft | High | HttpOnly cookie + HTTPS |
| Brute-force login | High | Login rate limit + bcrypt |
| Data growth | Medium | Indexes; future retention policy |
| GDPR / PII | Medium | Document retention; export procedure |

---

## 19. Implementation Phases

| Phase | Deliverable |
|-------|-------------|
| 1 | Scaffold: package.json, server.js, env, logger, errors |
| 2 | Prisma schema, migrations, seed admin |
| 3 | Auth: JWT, login page, middleware |
| 4 | Repositories + lead/message/activity services |
| 5 | WhatsApp service: QR, session, reconnect, listener |
| 6 | Dashboard API + UI |
| 7 | Lead management UI + search |
| 8 | Labels, users, activity timeline |
| 9 | PM2 + Nginx config + README deployment |
| 10 | VPS verification checklist |

---

## 20. Open Decisions

Confirm before coding:

| # | Decision | Options |
|---|----------|---------|
| 1 | Status label | `Quotation Sent` (current) vs `Proposal Sent` |
| 2 | JWT delivery | HttpOnly cookie (recommended) vs Authorization header |
| 3 | Outbound replies | Inbound only vs send from dashboard |
| 4 | Media storage | Metadata only vs download to disk |
| 5 | WhatsApp number | Dedicated Business number ready? |
| 6 | Domain + SSL | Domain configured for Nginx? |

---

*End of schema reference. Update this file whenever architecture or schema changes.*
