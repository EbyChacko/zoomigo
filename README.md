# Zoomigo

School trip management for parents, drivers and administrators.

**Live app:** https://zoomigo.vercel.app

Zoomigo is a portfolio project that brings school-trip booking into one place for the three groups who use it: parents, drivers and administrators. Each role gets its own view of the same trips and bookings.

## Features

- Role-based views for parents, drivers and administrators
- Child profiles linked to trip bookings
- Admin and driver booking views
- Trip fee ledger and payment workflows
- Authentication and email integration for account verification and password resets

## Tech stack

- **Framework:** Next.js (App Router) and React
- **Language:** TypeScript
- **Styling:** Tailwind CSS
- **Database:** PostgreSQL (Neon) with Drizzle ORM
- **Deployment:** Vercel

## Running locally

Requires Node.js 22.13 or later.

```bash
npm install
npm run dev
```

Copy `.env.example` to `.env.local` and fill in your own values before running the app — it needs a PostgreSQL database connection and email provider settings. Never commit real secrets.

Other scripts:

```bash
npm run build          # production build
npm run lint           # lint with oxlint
npm run test:security  # run the security tests
npm run db:migrate     # apply database migrations
```

## About this project

Built by [Eby Chacko](https://www.linkedin.com/in/eby-chacko/) as a portfolio project to practise building a full-stack, role-based web application end to end — from database design and authentication through to deployment. If I were starting again, I would invest even more in security, since security always needs improvement over time.
