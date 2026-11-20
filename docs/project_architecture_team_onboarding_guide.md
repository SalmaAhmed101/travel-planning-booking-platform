# Travel Planning and Booking Platform - Backend Architecture & Ownership Guide

Welcome to the **Travel Planning and Booking Platform** backend system! This document provides a complete overview of the NestJS project structure, domain module ownership, end-to-end request flows, and how shared service stubs operate across team branches for **Milestone 1**.

## 1. System Architecture & Core Principles

The backend is built as a single, modular **NestJS** application following strict **MVC (Model-View-Controller)** principles:

* **Controllers (`/src/<module>/*.controller.ts`):** Receive incoming REST HTTP requests, apply Swagger decorators, and delegate business logic to services.

* **Services (`/src/<module>/*.service.ts`):** Contain business logic, concurrency rules, calculations, and database interactions via Mongoose models.

* **Schemas (`/src/<module>/schemas/*.schema.ts`):** MongoDB entity definitions mapped using `@nestjs/mongoose`.

* **DTOs (`/src/<module>/dto/*.dto.ts`):** Request validation schemas enforced globally via `ValidationPipe` (`class-validator` / `class-transformer`).

## 2. Directory Structure & Folder Ownership (CODEOWNERS)

To prevent merge conflicts and maintain clean ownership, **each member strictly owns specific feature folders under `backend/src/`**. You must only edit files in your assigned folders.

```
backend/src/
├── app.module.ts              # Global module registry (Member 1)
├── main.ts                    # Server entry point, global pipes, CORS, Swagger (Member 1)
│
├── audit/                     # [Member 1] Admin audit logging (GEN-07)
├── reference-data/            # [Member 1] Countries, Cities, Airports, Currencies (GEN-12, FLT-02)
├── uploads/                   # [Member 1] File upload validation service & static mounting (GEN-08)
├── mail/                      # [Member 1] SMTP Emailer service (Bonus GEN-01-B)
├── common/                    # [Member 1] Shared guards, decorators, utilities, pagination, enums
│   ├── auth-core/             # Passport JwtStrategy, JwtAuthGuard, RolesGuard
│   ├── decorators/            # @Public(), @Roles(), @CurrentUser(), @ModeratorOf()
│   ├── enums/                 # Role, AccountStatus, BookingStatus, FlightStatus, etc.
│   ├── utils/                 # TimeUtil (IANA timezones), assertOwner helper, pagination helper
│   └── dto/                   # PaginationQueryDto
│
├── auth/                      # [Member 2] Auth endpoints (register, login, refresh, logout)
├── users/                     # [Member 2] Profile management, account deactivation
├── admin/                     # [Member 2] Admin account controls, provider deactivation, moderator creation
│
├── airlines/                  # [Member 3] Airline profiles & policies management
├── flights/                   # [Member 3] Flight inventory, search, cabin management
├── flight-holds/              # [Member 3] Atomic concurrency-safe 10-minute seat holds
│
├── hotels/                    # [Member 4] Hotel profiles & room management
├── rooms/                     # [Member 4] Room availability ranges & date blocks
├── hotel-holds/               # [Member 4] Atomic concurrency-safe multi-room holds
│
├── policies/                  # [Member 5] Provider cancellation & baggage policy rules
├── bookings/                  # [Member 5] FlightBooking & HotelBooking lifecycle state machine
├── payments/                  # [Member 5] Stripe PaymentIntents & webhook verification
├── scheduler/                 # [Member 5] Cron jobs for hold expiry & session timeouts
├── analytics/                 # [Member 5] Admin revenue analytics (Bonus BON-01)
│
├── itineraries/               # [Member 6] Itineraries, days, activities, budget calculations
├── exchange-rates/            # [Member 6] FXRatesAPI integration & currency conversion
│
├── posts/                     # [Member 7] Blog posts, comments, likes, tags
├── reviews/                   # [Member 7] Completed stay hotel reviews & ratings
├── reports/                   # [Member 7] Content reporting & admin moderation queue
├── notifications/             # [Member 7] In-app user notifications service
├── favourites/                # [Member 7] User saved hotels/itineraries (Bonus BON-02)
└── itinerary-export/          # [Member 7] PDF itinerary generator (Bonus ITN-28)

```

## 3. Request Flow & Cross-Module Interfaces

### A. Authentication & Request Validation Flow

```
Client Request (HttpOnly Cookie: access_token)
   │
   ▼
1. JwtAuthGuard (validates JWT, populates req.user)
   │
   ▼
2. RolesGuard (verifies account is ACTIVE and checks @Roles() metadata)
   │
   ▼
3. ValidationPipe (validates incoming DTO body/query params)
   │
   ▼
4. Controller Handler ──► Service (executes business logic) ──► MongoDB

```

### B. Shared Cross-Module Dependencies

Modules interact using **exported services directly** or **asynchronous events**:

* **One-Way Calls:** Member 3 (`Flights`) or Member 4 (`Hotels`) call `PoliciesService` (Member 5) to resolve cancellation rules.

* **Events for Decoupling:** When a flight is cancelled, Member 3 emits `flight.cancelled`. Member 5 listens to this event to issue full refunds, preventing circular module dependencies (`FlightsModule ◄─► BookingsModule`).

## 4. Understanding Cross-Module Service Stubs

### What are Service Stubs?

To allow all 7 members to build their features in parallel without getting compilation errors (like `Cannot find module` or `Property 'X' does not exist`), Member 1 created **service stubs** in the base setup.

A service stub is an exported class method with a defined signature but an empty or mock body `{}`.

### Standard Service Stubs Overview

| Service & Method Signature | Owner | Primary Callers | Purpose | 
| ----- | ----- | ----- | ----- | 
| `NotificationsService.notify(userId, type, payload)` | Member 7 | Members 2, 3, 5 | Trigger in-app alerts for bookings, cancellations, or suspensions. | 
| `PoliciesService.getFor(type, providerId)` | Member 5 | Members 3, 4 | Fetch baggage and cancellation policy tiers for details pages. | 
| `PoliciesService.computeRefund(tiers, daysLeft, amount)` | Member 5 | Members 3, 4 | Calculate applicable refund percentage upon cancellation. | 
| `FlightInventoryService.commitHold(holdData)` | Member 3 | Member 5 | Convert temporary seat holds into confirmed reservations post-payment. | 
| `FlightInventoryService.releaseHold(holdId)` | Member 3 | Member 5 | Release held seats back to available inventory on payment expiration. | 
| `HotelInventoryService.commitHold(holdData)` | Member 4 | Member 5 | Lock room-nights upon confirmed payment. | 
| `HotelInventoryService.release(holdId)` | Member 4 | Member 5 | Unlock room dates when payment fails or times out. | 

### Rule for Feature Owners:

> **Do NOT delete the stub methods or change their parameter names!**
> When working on your assigned module, simply fill inside the existing method signature `{ ... }` with your database queries and business logic.

## 5. Development Workflow Guidelines

1. **Branch Naming:** Create feature branches off `develop`:
   `feature/<REQ-ID>-<short-description>` (e.g., `feature/FLT-11-flight-search`).

2. **Commit Messages:** Follow Conventional Commits:
   `feat(flights): add round-trip search endpoint (FLT-11)`

3. **Environment Variables:** Store private keys in `.env` locally. **Never commit `.env` to GitHub**. Keep `.env.example` up to date without actual secret values.

4. **Formatting:** Run `npm run format` only on files inside your assigned folders before opening a Pull Request.

5. **AI Logging:** Append every AI prompt used for code generation to `docs/ai-prompts/<your-name>.txt`.

## 6. Base Endpoints Ready in `develop`

* `GET /api/airports` — Airport list with IANA time zones

* `GET /api/cities` — Reference cities list

* `GET /api/countries` — Supported countries list

* `GET /api/currencies` — Supported ISO currencies (`EGP`, `AED`, `GBP`, `USD`, `EUR`, `JPY`, `SAR`)

* `GET /api/auth/me` — Active user context authentication check

* `GET /api/admin/audit-logs` — Administrative audit action logs

* `POST /api/uploads/single` — Image upload utility (5MB max, PNG/JPG validation)