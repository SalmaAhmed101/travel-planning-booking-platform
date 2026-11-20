# Travel Planning & Booking Platform

The **Travel Planning & Booking Platform** is a full-stack web application built with a **NestJS** backend, a **Next.js** frontend, and a shared **MongoDB Atlas** database. It enables travelers to search and book flights and hotels, plan and budget multi-day itineraries, and participate in a moderated travel community, while providing dedicated management interfaces for airline moderators, hotel moderators, and platform administrators.

---

## Key Project Highlights

- **Architecture & Tech Stack:**
  - Modular **NestJS** REST API organized into feature-based vertical slices (`Authentication`, `Flights`, `Hotels`, `Payments`, `Itineraries`, `Blog`, and `Administration`) backed by **MongoDB Atlas** (with replica-set multi-document transactions) and a **Next.js** frontend.
  - Interactive OpenAPI documentation and evaluation via **Swagger UI** (`/api/docs`).
- **System Roles & Security:**
  - Supports five core system roles (`Guest`, `Registered User`, `Airline Moderator`, `Hotel Moderator`, and `Administrator`) with `httpOnly` cookie-based JWT authentication, role-based access control (`@Roles`), provider ownership checks (`@ModeratorOf`), and strict server-side DTO validation.
- **Core Capabilities:**
  - **Concurrency-Safe Flight & Hotel Bookings:** Searching, filtering, sorting, and pagination across flights and hotels, paired with atomic inventory holds that prevent overlapping reservations.
  - **Policies, Payments & Refunds:** Provider cancellation and baggage/check-in policies, Stripe test-mode payments and webhooks, cancellations, and automated tier-based refunds.
  - **Itineraries & Budgeting:** Multi-day trip planning, expense tracking with live currency conversion (FXRatesAPI), and public itinerary sharing/cloning.
  - **Community & Platform Supervision:** Travel blog posts, verified stay reviews, content reporting and moderation, in-app/SMTP notifications, and administrative audit logs.
- **Traceability & Milestones:**
  - **Milestone 1 (Backend & API):** Complete NestJS backend, MongoDB Atlas schemas, Swagger UI documentation, `README.md` setup guide, and combined `AI_PROMPTS.txt` transparency log.
  - **Milestone 2 (Frontend & Integration):** Complete Next.js frontend integrated with all backend workflows across every user role.

---

## Prerequisites

- **Node.js:** v20+ (see `.nvmrc`) and `npm`
- **Database:** MongoDB Atlas cluster (replica set enabled for atomic transactions)
- **External Test Keys:** Stripe test-mode secret & webhook keys, FXRatesAPI key

---
## Local Setup

```bash
git clone https://github.com/SalmaAhmed101/travel-planning-booking-platform.git
cd travel-planning-booking-platform
cp .env.example .env        # fill in MongoDB URI, JWT secrets, admin, Stripe and FX keys
cd backend
npm install
npm run start:dev
```

- API: http://localhost:3000/api
- Swagger UI: http://localhost:3000/api/docs
- The admin account is created on first start from ADMIN_EMAIL / ADMIN_PASSWORD in `.env`.
- Running locally over http: set `COOKIE_SECURE=false` in `.env`, otherwise browsers may drop the login cookies.
---

## Team: `<Structa>`

| Role | Member Name | GitHub | Assigned Modules | Pull Requests |
| :--- | :--- | :--- | :--- | :--- |
| **Member 1 (Team Leader)** | Salma Ahmed | [@SalmaAhmed101](https://github.com/SalmaAhmed101) | Setup, Common Guards/Utils, Database Seeders, Reference Data, Audit Logs, Uploads, Mailer | [View PRs](https://github.com/SalmaAhmed101/travel-planning-booking-platform/pulls?q=is%3Apr+author%3ASalmaAhmed101) |
| **Member 2** | Logien Shawky | [@logienshawky](https://github.com/logienshawky) | Authentication, User Accounts & Profiles, Admin Supervision | [View PRs](https://github.com/SalmaAhmed101/travel-planning-booking-platform/pulls?q=is%3Apr+author%3Alogienshawky) |
| **Member 3** | Mohamed Sameh | [@MohamedSameh77](https://github.com/MohamedSameh77) | Airlines, Flights, Flight Search & Atomic Seat Holds | [View PRs](https://github.com/SalmaAhmed101/travel-planning-booking-platform/pulls?q=is%3Apr+author%3AMohamedSameh77) |
| **Member 4** | Laila Baher | [@lailabaher](https://github.com/lailabaher) | Hotels, Rooms, Room Availability & Atomic Room Holds | [View PRs](https://github.com/SalmaAhmed101/travel-planning-booking-platform/pulls?q=is%3Apr+author%3Alailabaher) |
| **Member 5** | Engy Mohamed Taher | [@engymohamedtaher](https://github.com/engymohamedtaher) | Provider Policies, Bookings Lifecycle, Stripe Payments & Refunds, Scheduler | [View PRs](https://github.com/SalmaAhmed101/travel-planning-booking-platform/pulls?q=is%3Apr+author%3Aengymohamedtaher) |
| **Member 6** | Nourine Rasmy | [@nourinerasmy16006612](https://github.com/nourinerasmy16006612) | Multi-Day Itineraries, Budgets & FXRatesAPI Currency Conversion | [View PRs](https://github.com/SalmaAhmed101/travel-planning-booking-platform/pulls?q=is%3Apr+author%3Anourinerasmy16006612) |
| **Member 7** | Malak Elkomy | [@malakelkomy](https://github.com/malakelkomy) | Blog Posts, Comments & Likes, Hotel Reviews, Content Reporting & Notifications | [View PRs](https://github.com/SalmaAhmed101/travel-planning-booking-platform/pulls?q=is%3Apr+author%3Amalakelkomy) |

