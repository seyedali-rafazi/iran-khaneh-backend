<div align="center">
  <img src="./public/iran-khaneh.png" alt="Iran Khaneh Logo" width="240" />

  <h1>Iran Khaneh Backend</h1>
  <p><strong>REST API built with NestJS, Prisma, and PostgreSQL (Neon) powering <a href="https://iran-khanee.ir/">iran-khanee.ir</a>.</strong></p>

  <p>
    <a href="https://iran-khanee.ir/">Live Website</a>
    &nbsp;•&nbsp;
    <a href="#features">Features</a>
    &nbsp;•&nbsp;
    <a href="#getting-started">Getting Started</a>
    &nbsp;•&nbsp;
    <a href="#api-endpoints">API Endpoints</a>
  </p>
</div>

---

## Overview

This is the dedicated backend service for the **Iran Khaneh** (`tarkhineh-front-React`) platform, live at **[https://iran-khanee.ir/](https://iran-khanee.ir/)**.

It handles:

1. **Authentication & User Profiles** — JWT + `HttpOnly` cookie sessions, email verification via **Resend**, and **Google OAuth 2.0** sign-in.
2. **Favorites** — Saving and toggling favorite dishes per user.
3. **Support Tickets & In-App Chat** — Public contact messages (`/call-us`) and authenticated multi-message chat tickets with admin replies.
4. **Admin & Role Management** — Role-based access control (`USER`, `ADMIN`, `SUPER_ADMIN`), overview metrics, and user management.
5. **Newsletter** — Public email subscriptions with admin management.
6. **Crawler Cache** — Persistent PostgreSQL cache storage with TTL for frontend crawler results.

---

## Tech Stack

| Category | Technology |
|----------|------------|
| Framework | NestJS 10 |
| Language | TypeScript 5 |
| ORM | Prisma 6 |
| Database | PostgreSQL (Neon) |
| Auth | Passport JWT, `HttpOnly` cookies, `bcryptjs`, Google OAuth 2.0 |
| Email | Resend |
| Validation | `class-validator`, `class-transformer` |

---

## Getting Started

### Prerequisites

- **Node.js** 18+ (20+ recommended)
- **PostgreSQL** database (e.g. [Neon](https://neon.tech/))
- Optional: **Google Cloud OAuth 2.0** credentials (for Google sign-in)
- Optional: **Resend** API key (for verification emails)

### 1. Install Dependencies

```bash
cd backend
npm install
```

### 2. Configure Environment Variables

Copy `.env.example` to `.env` and fill in your credentials:

```env
# Neon PostgreSQL connection string
DATABASE_URL="postgresql://USER:PASSWORD@HOST/DATABASE?sslmode=require"
DATABASE_URL_UNPOOLED="postgresql://USER:PASSWORD@HOST/DATABASE?sslmode=require"

# JWT configuration
JWT_SECRET="change-this-to-a-long-random-secret-key"
JWT_EXPIRES_IN="7d"

# Server & CORS (comma-separated origins supported)
PORT=4000
FRONTEND_URL="http://localhost:3000,https://iran-khanee.ir"

# Google OAuth 2.0 (optional)
GOOGLE_CLIENT_ID="YOUR_GOOGLE_CLIENT_ID.apps.googleusercontent.com"
GOOGLE_CLIENT_SECRET="YOUR_GOOGLE_CLIENT_SECRET"
# Optional: auto-derived from request host if omitted
# GOOGLE_CALLBACK_URL="http://localhost:4000/api/auth/google/callback"

# Resend email verification (optional)
RESEND_API_KEY="re_xxxxxxxxxxxxxxxxxxxxxxxxx"
FROM_EMAIL="Iran Khaneh <no-reply@iran-khanee.ir>"
EMAIL_FROM="Iran Khaneh <no-reply@iran-khanee.ir>"
```

### 3. Generate Prisma Client & Push Schema

```bash
npm run prisma:generate
npm run prisma:push
```

### 4. Run the Server

```bash
# Development (watch mode)
npm run start:dev

# Production build & start
npm run build
npm run start:prod
```

The API will be available at **`http://localhost:4000/api`**.

---

## Scripts

| Command | Description |
|---------|-------------|
| `npm run start:dev` | Start NestJS in watch mode |
| `npm run build` | Generate Prisma client and compile TypeScript |
| `npm run start:prod` | Run the compiled production build (`dist/main`) |
| `npm run prisma:generate` | Regenerate Prisma Client |
| `npm run prisma:push` | Push schema changes directly to PostgreSQL |
| `npm run prisma:migrate` | Create and run Prisma migrations |
| `npm run prisma:studio` | Open Prisma Studio GUI |
| `npm run promote:super-admin` | Promote a user account to `SUPER_ADMIN` |

---

## Project Structure

```text
backend/
├── prisma/
│   └── schema.prisma            # User, Favorite, Ticket, TicketMessage, CrawlerCache, NewsletterSubscriber
├── scripts/
│   └── promote-super-admin.ts   # CLI script to promote a user to SUPER_ADMIN
├── src/
│   ├── main.ts                  # Bootstrap, CORS, cookies, validation
│   ├── app.module.ts            # Root module
│   ├── health.controller.ts     # Health check endpoint
│   ├── prisma/                  # PrismaService & module
│   ├── mail/                    # Resend email service
│   ├── auth/                    # Local auth, Google OAuth, email verify, JWT & role guards
│   ├── favorites/               # User favorites module
│   ├── tickets/                 # Support messages & chat tickets module
│   ├── newsletter/              # Newsletter subscription module
│   ├── crawler-cache/           # TTL-backed cache API for crawlers
│   └── admin/                   # Admin overview, users & role management
├── .env.example
└── package.json
```

---

## Database Roles

| Value | Role |
|-------|------|
| `0` | `USER` |
| `1` | `ADMIN` |
| `2` | `SUPER_ADMIN` |

---

## API Endpoints

All routes are prefixed with `/api`.

### Health
- `GET /api/health` — Check server status

### Auth (`/api/auth`)
- `POST /api/auth/register` — Register a new user and send verification email
- `POST /api/auth/verify-email` — Verify email with token and sign in
- `POST /api/auth/resend-verification` — Resend verification email
- `POST /api/auth/login` — Sign in with phone/email and password
- `POST /api/auth/logout` — Clear auth cookie and sign out
- `GET /api/auth/google` — Start Google OAuth 2.0 flow
- `GET /api/auth/google/callback` — Handle Google OAuth callback and redirect to frontend
- `GET /api/auth/me` — Get current authenticated user *(Auth)*
- `PATCH /api/auth/me` — Update current user profile *(Auth)*

### Favorites (`/api/favorites`) — *Auth required*
- `GET /api/favorites` — List user's favorites
- `POST /api/favorites/toggle` — Add or remove a product from favorites
- `DELETE /api/favorites/:productId` — Remove a product from favorites

### Tickets (`/api/tickets`)
- `POST /api/tickets` — Submit a public support message *(Guest or Auth)*
- `POST /api/tickets/chat` — Create a new in-app chat ticket *(Auth)*
- `GET /api/tickets/my` — List current user's tickets *(Auth)*
- `GET /api/tickets/:id` — View ticket details *(Owner or Admin)*
- `POST /api/tickets/:id/messages` — Append a message to a ticket *(Owner or Admin)*
- `GET /api/tickets` — List all tickets, filterable by `?type=` *(Admin)*
- `PATCH /api/tickets/:id/reply` — Reply to a ticket and update status *(Admin)*
- `PATCH /api/tickets/:id/close` — Close a ticket *(Admin)*

### Newsletter (`/api/newsletter`)
- `POST /api/newsletter` — Subscribe an email address *(Public)*
- `GET /api/newsletter` — List subscribers, filterable by `?q=` *(Admin / Super Admin)*
- `DELETE /api/newsletter/:id` — Remove a subscriber *(Admin / Super Admin)*

### Admin (`/api/admin`)
- `GET /api/admin/overview` — Dashboard summary counts *(Admin / Super Admin)*
- `GET /api/admin/users` — List/search users (`?q=&role=`) *(Admin / Super Admin)*
- `GET /api/admin/admins` — List admin accounts *(Admin / Super Admin)*
- `PATCH /api/admin/users/:id/role` — Update a user's role *(Super Admin)*

### Crawler Cache (`/api/crawler-cache`)
- `GET /api/crawler-cache/:key` — Read a cached payload by key
- `PUT /api/crawler-cache/:key` — Store/update a cached payload with TTL
- `DELETE /api/crawler-cache/:key` — Delete a cached entry

---

## Frontend Integration

The frontend (`tarkhineh-front-React`) connects to this backend using:

```env
NEXT_PUBLIC_API_URL=http://localhost:4000/api
```

Connected service modules:
- `src/services/apiClient.ts`
- `src/services/userAuthService.ts`
- `src/services/foodService.ts`
- `src/services/ticketService.ts`
- `src/services/newsletterService.ts`
- `src/services/adminService.ts`
- `src/services/paymantService.ts`

---

## License

Private repository — all rights reserved unless stated otherwise by the repository owner.
