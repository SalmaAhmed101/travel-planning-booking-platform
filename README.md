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

