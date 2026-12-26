# Qurix

<p align="center"><strong>Practice smarter. Understand deeper. Improve consistently.</strong></p>

<p align="center">Qurix is a structured question bank, practice and mock-test platform for senior-secondary students and competitive-exam learners.</p>

<p align="center"><img src="./docs/diagrams/qurix-system-architecture.svg" alt="Qurix system architecture" width="100%"></p>

<p align="center">
  <img alt="React 19" src="https://img.shields.io/badge/React-19-61DAFB?logo=react&logoColor=20232A">
  <img alt="Vite 8" src="https://img.shields.io/badge/Vite-8-646CFF?logo=vite&logoColor=white">
  <img alt="Tailwind CSS 4" src="https://img.shields.io/badge/Tailwind_CSS-4-06B6D4?logo=tailwindcss&logoColor=white">
  <img alt="Express 5" src="https://img.shields.io/badge/Express-5-000000?logo=express&logoColor=white">
  <img alt="MongoDB / Mongoose 9" src="https://img.shields.io/badge/MongoDB-Mongoose_9-47A248?logo=mongodb&logoColor=white">
  <img alt="Vitest" src="https://img.shields.io/badge/Tests-Vitest-6E9F18?logo=vitest&logoColor=white">
</p>

<p align="center">
  <a href="#getting-started">Get started</a> ·
  <a href="#features">Features</a> ·
  <a href="#project-structure">Project structure</a> ·
  <a href="#configuration">Configuration</a> ·
  <a href="#deployment">Deployment</a>
</p>

---

## Table of contents

- [What is Qurix?](#what-is-qurix)
- [Who is it for?](#who-is-it-for)
- [Features](#features)
- [How Qurix works](#how-qurix-works)
- [Technology stack](#technology-stack)
- [Project structure](#project-structure)
- [Getting started](#getting-started)
- [Configuration](#configuration)
- [Database setup and seed data](#database-setup-and-seed-data)
- [Available commands](#available-commands)
- [Roles and permissions](#roles-and-permissions)
- [Question and assessment concepts](#question-and-assessment-concepts)
- [API overview](#api-overview)
- [Testing](#testing)
- [Deployment](#deployment)
- [Security notes](#security-notes)
- [Documentation](#documentation)
- [Troubleshooting](#troubleshooting)
- [Contributing](#contributing)
- [License](#license)

---

## What is Qurix?

Qurix is a web-based learning and assessment platform. It brings structured questions, practice sessions, timed tests, answer evaluation, learning analytics and content-management tools into one application.

A question is stored as structured educational content rather than as plain text alone. Depending on its type, it can include formatted text, mathematical expressions, options, answer data, marking rules, solution content and media assets. The question bank can then be used by practice, test generation, grading and review workflows.

The repository is a **pnpm workspace** with two main applications:

- **Client:** the React interface used by students, teachers and administrators.
- **Server:** the Express API, application logic and MongoDB data layer. In production, the server can also serve the built client.

Qurix includes both academic and non-academic question domains. Its data model can represent school-level material and competitive-exam-style questions. The actual syllabus, exam catalogue and question availability depend on the records configured in the database.

## Who is it for?

| User | Main use |
| --- | --- |
| Students | Browse available content, practise, take tests, resume eligible attempts, review results and track progress. |
| Teachers | Create and edit permitted questions, organise academic content and access grading or analytics tools allowed by their permissions. |
| Administrators | Manage question reviews, users, exams, blueprints and platform operations. |
| Super Administrators | Manage platform-level settings and the highest level of administrative access. |

Qurix is intended to support content for Class 11–12, board-oriented learning and competitive exams such as JEE, JEE Advanced, NEET and WBJEE. The exact content available depends on the configured database records and blueprints.

---

## Features

The following describes capabilities implemented in the repository. Availability in a deployed instance can depend on configuration, permissions and seeded data.

### 1. Accounts and authentication

- OTP-based registration and password-recovery flows through the hosted Email Sender integration.
- Login using an email address or username.
- Email verification as part of registration.
- Short-lived access tokens and refresh-token sessions using HTTP-only cookies.
- Refresh-token rotation with a short grace period for parallel browser tabs.
- Session listing, logout and logout-all.
- Password hashing and account-status checks.
- User profile, preferences, onboarding information and avatar support.

**Registration note:** the normal direct registration endpoint is intentionally not exposed. Account registration is completed through the OTP callback flow.

### 2. Structured question bank

Supported question formats include:

- Single-correct multiple choice.
- Multiple-correct multiple choice.
- Assertion and reason.
- Matrix matching.
- Numerical answer.
- Integer answer.
- True / false.
- Short-answer questions.
- Long-answer questions.

Questions can contain formatted text, mathematical notation, options, answer information, marking configuration, solution content and media assets. The client uses KaTeX to render supported mathematical notation.

Questions can be classified by domain, language, difficulty, subject, chapter and exam metadata. English and Bengali language values are supported. Related language versions can be connected through a translation-group identifier.

### 3. Question Studio and review workflow

Staff-facing question tools support a workflow such as:

1. Create a question or import question data.
2. Save the question as a draft.
3. Submit it for review.
4. Allow an authorised reviewer to approve or reject it.
5. Archive or restore content where permitted.
6. Inspect previous question revisions.

Bulk question operations and duplicate-checking utilities are also present. The backend includes content-hash and image/OCR similarity checks to identify possible duplicates. Similarity results are suggestions and should be reviewed by a person before content is changed.

### 4. Images, PDF and OCR-assisted import

- Cloudinary integration for question diagrams, solution assets and profile images.
- Upload ownership and asset-reference checks.
- OCR-assisted parsing for supported image and PDF input.
- English and Bengali OCR language combinations: eng, ben and eng+ben.
- OCR job endpoints for creating a job and checking its status.
- Text-paste parsing to turn pasted material into structured question candidates.
- Bulk import workflows with review before saving.

OCR is an assistance tool, not a guarantee of perfect extraction. Always inspect equations, symbols, options, answer keys and diagrams before publishing imported content.

Cloudinary credentials are optional for parts of local development, but features that store remote media require a correctly configured Cloudinary account.

### 5. Practice tests and assessment engine

- Automatically generated tests based on configured filters and blueprints.
- Manually created tests for users with the required permissions.
- Test sections, ordering and section-level configuration.
- Timed attempts and attempt recovery.
- Individual and bulk response saving.
- Mark-for-review support and response timing metadata.
- Submission and result generation.
- Automatic scoring for supported objective formats.
- Manual grading for subjective or manually evaluated responses.
- A short submission grace period in the attempt workflow.

The server stores question snapshots inside tests. This preserves the version of a question used when a test was created, even if the original question is edited later.

### 6. Results, analytics and gamification

- Result and answer-review data.
- Student overview and progress information.
- Test-level analytics for authorised staff.
- Leaderboard support with user privacy preferences.
- Point transactions and attempt-related point awards.
- In-app notifications for relevant platform events.

Analytics and leaderboard output depend on available attempt/result data and user privacy settings.

### 7. Teacher and administration console

The repository includes role-aware administrative areas for:

- Overview and operational summaries.
- Question Studio and question bank management.
- Question review queue.
- Passage management.
- Exam and blueprint management.
- User management.
- Audit log views and exports.
- Platform settings.
- Fun Arena management.
- Grading workflows and relevant analytics.

The actions shown in the client are controlled by route guards and permissions, but the backend permission checks are the actual security boundary.

### 8. Progressive Web App and user experience

- Web app manifest and service worker.
- Install-prompt support.
- Branded offline fallback page.
- Light, dark and system theme preferences.
- Motion preference support.
- Responsive layouts and accessible navigation patterns.
- Lazy-loaded route chunks and loading fallbacks.

The service worker is designed for static assets and offline fallback. It does not cache API responses.

### 9. Operational capabilities

- Versioned API under /api/v1.
- Health endpoint with database connectivity information.
- Request IDs for tracing requests and errors.
- Structured logging with Pino.
- Security middleware, CORS configuration and rate limiting.
- Centralised request validation and error handling.
- CSV export paths for selected administrative data.
- Optional error-webhook configuration.
- Memory-aware OCR worker cleanup for constrained hosting environments.

---

## How Qurix works

<p align="center"><img src="./docs/diagrams/qurix-request-lifecycle.svg" alt="Qurix request lifecycle" width="100%"></p>

A typical request follows this path:

1. A user interacts with a page in the React client.
2. The client sends an HTTP request to an /api/v1/... endpoint.
3. Express applies request identification, security, rate-limiting and authentication middleware as appropriate.
4. Route-level validation checks incoming parameters and request bodies.
5. The controller handles HTTP-specific work and calls the relevant service.
6. The service applies business rules and reads or updates MongoDB through Mongoose models.
7. The controller returns an API response.
8. The client updates the interface using the response.

### Why are routes, controllers and services separate?

| Layer | Responsibility | Simple explanation |
| --- | --- | --- |
| Route | Maps an HTTP method and URL to a handler. | Decides which function handles a request. |
| Middleware | Runs shared checks around a route. | Handles authentication, permissions, validation and other shared work. |
| Controller | Handles request and response details. | Reads the request and sends the HTTP response. |
| Service | Contains business rules and workflows. | Decides what the application should actually do. |
| Model | Defines MongoDB document structure and database behaviour. | Describes how data is stored. |
| Validator | Checks input shape and validity. | Rejects invalid data before business logic runs. |
| Utility | Provides reusable helper functions. | Keeps common logic out of unrelated files. |

Qurix is a **modular monolith**. The client and server are separate workspace packages, while backend capabilities are organised into modules inside one Express application. It is not a collection of independently deployed microservices.

---

## Technology stack

| Area | Technology | Purpose |
| --- | --- | --- |
| Frontend | React 19 | Component-based user interface. |
| Frontend tooling | Vite 8 | Development server and production build. |
| Styling | Tailwind CSS 4 | Utility-based styling. |
| Routing | React Router 7 | Client-side navigation. |
| HTTP client | Axios | Communication with the API. |
| Mathematics | KaTeX | Mathematical expression rendering. |
| Backend | Node.js and Express 5 | Server runtime and REST API. |
| Database | MongoDB | Application data storage. |
| ODM | Mongoose 9 | Schemas, models, queries and indexes. |
| Validation | Zod 4 | Environment and request-data validation. |
| Authentication | JSON Web Token and bcryptjs | Token-based sessions and password hashing. |
| Media | Cloudinary and Multer | Media storage and upload handling. |
| OCR | Tesseract.js and PDF.js | Text extraction from supported images and PDFs. |
| Logging | Pino and pino-http | Structured application and HTTP logs. |
| Security | Helmet, CORS and express-rate-limit | Security headers, origin policy and request throttling. |
| Testing | Vitest, Supertest and Testing Library | Backend and frontend tests. |
| Workspace | pnpm | Dependency and script management. |

---

## Project structure

This is a practical map of the important parts of the repository. It is grouped by responsibility instead of listing every individual file.

    qurix/
    ├── client/                         # React frontend
    │   ├── public/                     # Static public assets
    │   ├── src/
    │   │   ├── components/             # Reusable UI and layout components
    │   │   ├── context/                # Shared application/auth state
    │   │   ├── hooks/                  # Reusable React hooks
    │   │   ├── pages/                  # Pages grouped by feature
    │   │   │   ├── Admin/              # Teacher/admin console and tools
    │   │   │   ├── Analytics/          # Leaderboards and analytics
    │   │   │   ├── Dashboard/          # Student dashboard
    │   │   │   ├── Login/              # Login page
    │   │   │   ├── Onboarding/         # New-user onboarding
    │   │   │   ├── Practice/           # Practice experience
    │   │   │   ├── QuestionBank/       # Question browsing
    │   │   │   ├── Register/           # Registration page
    │   │   │   ├── Results/            # Result list and review
    │   │   │   └── Test/               # Test runner
    │   │   ├── routes/                 # Route definitions and guards
    │   │   ├── services/               # Client-side API helpers
    │   │   ├── styles/                 # Global and feature styling
    │   │   └── utils/                  # Client-side helper functions
    │   ├── index.html                  # Vite HTML entry point
    │   ├── package.json                # Frontend dependencies and scripts
    │   ├── vite.config.js              # Vite and API proxy configuration
    │   └── vitest.config.js            # Frontend test configuration
    │
    ├── server/                         # Express backend
    │   ├── scripts/                    # Database maintenance/migration scripts
    │   ├── src/
    │   │   ├── config/                 # Environment, database and service config
    │   │   ├── constants/              # Roles, permissions and domain constants
    │   │   ├── controllers/             # HTTP request handlers
    │   │   ├── database/
    │   │   │   └── seeds/              # Initial data and admin bootstrap
    │   │   ├── middleware/              # Auth, security, validation and errors
    │   │   ├── models/                  # Mongoose models and shared schemas
    │   │   ├── routes/                  # Versioned API route modules
    │   │   ├── services/                # Application business logic
    │   │   ├── utils/                   # Shared backend helpers
    │   │   └── validators/              # Zod request validators
    │   ├── tests/                      # Backend unit and integration tests
    │   ├── .env.example                # Backend environment template
    │   ├── package.json                # Backend dependencies and scripts
    │   └── vitest.config.js            # Backend test configuration
    │
    ├── docs/
    │   ├── diagrams/                   # Architecture and request-flow diagrams
    │   ├── CODE_UPLOAD_GUIDE.md         # Question import guide
    │   ├── MOBILE_APP_NOTES.md          # Mobile wrapper notes
    │   └── ...                         # Other project documentation
    │
    ├── render.yaml                     # Render deployment blueprint
    ├── pnpm-workspace.yaml             # Workspace package declarations
    ├── pnpm-lock.yaml                  # Locked dependency versions
    ├── package.json                    # Root scripts and metadata
    └── README.md                       # Project documentation

### Where should I look first?

| Goal | Start here |
| --- | --- |
| Understand server startup | server/src/server.js |
| Understand Express middleware and API mounting | server/src/app.js |
| See all API modules | server/src/routes/index.js |
| Understand login, refresh and sessions | server/src/services/auth.service.js |
| Understand question creation and review | server/src/services/question.service.js |
| Understand test attempts and answer saving | server/src/services/attempt.service.js |
| Understand scoring | server/src/utils/calculate-score.js |
| Understand media uploads and OCR | server/src/services/upload.service.js |
| Understand roles and permissions | server/src/constants/ |
| Understand frontend routes | client/src/routes/AppRoutes.jsx |
| Understand the Vite dev server | client/vite.config.js |

---

## Getting started

You do not need to deploy Qurix to run it locally.

### 1. Prerequisites

| Requirement | Version / notes |
| --- | --- |
| Node.js | Node.js 22 or a compatible supported release. |
| pnpm | A recent pnpm release compatible with your Node.js installation. |
| MongoDB | A local MongoDB server or MongoDB Atlas database. |
| Git | Required to clone the repository. |

Check your installations:

    node --version
    pnpm --version
    git --version

If pnpm is unavailable, enable/install it using the official Node.js Corepack workflow or the pnpm installation instructions.

### 2. Clone the repository

    git clone https://github.com/duttaanubhab777-code/qurix.git
    cd qurix

### 3. Install dependencies

Run this from the repository root:

    pnpm install

The pnpm workspace installs dependencies for both client/ and server/ using the root lockfile.

### 4. Create the backend environment file

**macOS / Linux**

    cp server/.env.example server/.env

**Windows PowerShell**

    Copy-Item server/.env.example server/.env

Open server/.env and replace the example database URI and JWT secrets with your own development values. The server validates required environment variables when it starts. Do not commit your real .env file.

### 5. Configure MongoDB

Choose one option:

- **Local MongoDB:** start your local MongoDB service and use the example URI, mongodb://127.0.0.1:27017/qurix.
- **MongoDB Atlas:** create a database deployment and database user, allow your development machine's IP address in network access, and put the connection string in MONGODB_URI.

The database name in the URI is the database Qurix will use. Ensure the database user can read and write application data.

### 6. Start the development servers

From the repository root:

    pnpm dev

The root development command starts the client and server packages in parallel.

| Application | Local address |
| --- | --- |
| React client | http://localhost:5173 |
| Express API | http://localhost:5000 |
| Health endpoint | http://localhost:5000/api/v1/health |

Vite proxies requests beginning with /api to the local Express server. This lets the client call API paths without hardcoding a separate development API host.

You can also start each side separately in two terminals.

**Terminal 1 — Backend**

    pnpm dev:server

**Terminal 2 — Frontend**

    pnpm dev:client

### 7. Check the API health

Open http://localhost:5000/api/v1/health. A healthy response should indicate that the API is running and the database check succeeded. If the server does not start, check the terminal output and environment variables first.

---

## Configuration

Backend environment variables are read from server/.env and validated in server/src/config/env.js.

### Required variables

| Variable | Required | Description |
| --- | --- | --- |
| MONGODB_URI | Yes | MongoDB connection string for the Qurix database. |
| JWT_ACCESS_SECRET | Yes | Secret used to sign access tokens. Must contain at least 16 characters. |
| JWT_REFRESH_SECRET | Yes | Separate secret used to sign refresh tokens. Must contain at least 16 characters. |

Use long, random and different values for the two JWT secrets. Never use the example placeholders in a public deployment.

### Application and authentication variables

| Variable | Required | Default in code | Description |
| --- | --- | --- | --- |
| NODE_ENV | No | development | Runtime mode: development, test or production. |
| PORT | No | 5000 | Port used by the Express server. |
| LOG_LEVEL | No | info | Pino logging level. |
| CLIENT_URL | No | http://localhost:5173 | Comma-separated frontend origins allowed by the CORS configuration. |
| SUPER_ADMIN_EMAILS | No | Empty | Comma-separated verified email addresses eligible for Super Admin bootstrap. |
| JWT_ACCESS_EXPIRES_IN | No | 15m | Access-token lifetime. |
| JWT_REFRESH_EXPIRES_IN | No | 30d | Refresh-token lifetime in code. The committed .env.example sets this to 7d. |
| MAX_SESSIONS_PER_USER | No | 10 | Maximum active sessions retained per user. |
| ENABLE_CAPACITOR_ORIGINS | No | false | Allows the configured Capacitor localhost origin when explicitly enabled. |

### OTP and verification variables

| Variable | Required | Default in code | Description |
| --- | --- | --- | --- |
| EMAIL_SENDER_OTP_KEY | For OTP flows | Empty | Key used by the hosted Email Sender OTP integration. |
| EMAIL_SENDER_OTP_BASE | No | https://email-sender-vercel-otp.vercel.app/api/v1/otp | Base URL of the hosted OTP service. |
| APP_DOMAIN | For OTP flows | localhost | Application domain used by the OTP verification flow. |
| SYNC_VERIFY_TOKEN | Optional | Empty | If configured, exposes the verification value at /.well-known/sync-verify.txt. |

The OTP integration uses a signed browser redirect/callback flow. The Qurix server does not need an outbound HTTP request to the OTP service for the callback verification path implemented in the code.

### Media, OCR and monitoring variables

| Variable | Required | Default in code | Description |
| --- | --- | --- | --- |
| CLOUDINARY_CLOUD_NAME | For Cloudinary uploads | Empty | Cloudinary cloud name. |
| CLOUDINARY_API_KEY | For Cloudinary uploads | Empty | Cloudinary API key. |
| CLOUDINARY_API_SECRET | For Cloudinary uploads | Empty | Cloudinary API secret. |
| OCR_CONCURRENCY | No | 1 | Configured OCR worker concurrency (1–4). Keep this conservative on low-memory hosts. |
| OCR_MEMORY_LIMIT_MB | No | 400 | Production memory threshold used by the OCR memory watchdog. |
| ERROR_WEBHOOK_URL | Optional | Empty | Webhook destination for configured unhandled server-error alerts. |

Cloudinary credentials must remain private. Without them, features requiring remote media storage will not be available.

> **Environment-file note:** .env.example is a starter template, not the complete source of truth for defaults. server/src/config/env.js defines application defaults; values explicitly set in server/.env override them.

---

## Database setup and seed data

Qurix uses Mongoose models to describe and access MongoDB collections.

### Seed data and indexes

| Command | Purpose |
| --- | --- |
| pnpm --filter server run seed | Runs the configured seed entry point. |
| pnpm --filter server run seed:admin | Bootstraps/synchronises Super Admin accounts using the configured email allow-list. |
| pnpm --filter server run seed:subjects | Seeds the subject and chapter catalogue. |
| pnpm --filter server run seed:blueprints | Seeds configured exam/test blueprints. |
| pnpm --filter server run sync:indexes | Synchronises indexes for registered Mongoose models. |

For the initial Super Admin setup:

1. Set SUPER_ADMIN_EMAILS to an email address you control.
2. Complete OTP-based registration and email verification for that account.
3. Run pnpm --filter server run seed:admin, or allow the server startup bootstrap to synchronise the configured list.
4. Sign in with the verified account.

Only add trusted email addresses to SUPER_ADMIN_EMAILS. This bootstrap process is security-sensitive.

### Maintenance and migration scripts

| Command | Purpose |
| --- | --- |
| pnpm --filter server run migrate:onboarding | Backfills onboarding completion for eligible existing users. |
| pnpm --filter server run migrate:fun-arenas | Backfills Fun Arena records from existing non-academic questions. |

Run a migration only after understanding what it changes and confirming that you have a database backup. The listed migrations are designed to be idempotent, but a backup is still recommended before production data operations.

---

## Available commands

Run commands from the repository root unless stated otherwise.

### Root workspace commands

| Command | What it does |
| --- | --- |
| pnpm install | Installs workspace dependencies. |
| pnpm dev | Starts client and server development processes in parallel. |
| pnpm dev:client | Starts only the Vite client. |
| pnpm dev:server | Starts only the Express server with Node watch mode. |
| pnpm build | Builds the client production bundle. |
| pnpm start | Starts the backend server. |
| pnpm test | Runs the backend test suite. |

### Frontend commands

    pnpm --filter client build
    pnpm --filter client test
    pnpm --filter client preview

### Backend commands

    pnpm --filter server test
    pnpm --filter server start
    pnpm --filter server run seed:admin
    pnpm --filter server run seed:subjects
    pnpm --filter server run seed:blueprints
    pnpm --filter server run sync:indexes
    pnpm --filter server run migrate:onboarding
    pnpm --filter server run migrate:fun-arenas

---

## Roles and permissions

Qurix uses role-based access control (RBAC). Backend permission middleware is the authority for protected operations.

| Role | General access |
| --- | --- |
| STUDENT | Learning, practice, tests, own results, profile and own notifications. |
| TEACHER | Student capabilities plus permitted question authoring, assigned academic content and relevant grading/analytics capabilities. |
| ADMIN | Administrative question review, user/content management, exam/blueprint operations and other assigned admin permissions. |
| SUPER_ADMIN | Platform-level administration, including protected role governance and platform settings. |

The legacy REVIEWER role is normalised to TEACHER for compatibility.

Role names describe broad access levels; they do not guarantee that every screen or action is available to every account. Fine-grained permissions are defined in server/src/constants/permissions.constants.js and checked by backend middleware. The system also includes safeguards for sensitive role changes, including protection against removing the final Super Admin.

---

## Question and assessment concepts

These concepts make the data model easier to understand when you are new to the project.

### Question

A reusable content record with a domain, type, difficulty, language and structured content. Depending on its type, it can have options, an answer, a solution and marking rules.

### Content and assets

Question content is not limited to one plain-text field. The shared content schema can represent text and attached assets, allowing formatted questions, mathematical expressions and diagrams.

### Passage

A passage stores shared reading material that can be associated with related questions. It is useful for comprehension-style content.

### Exam and subject catalogue

Exam records identify an exam or board context. Subjects and chapters organise academic questions into a navigable syllabus structure.

### Blueprint

A blueprint describes a configured test pattern. It can define the exam context and rules used to generate a test. Available blueprints come from database records.

### Test

A test is an assessment a user can attempt. It stores its configuration and question snapshots so that the assessment remains consistent after creation.

### Attempt and response

An attempt represents one user's sitting of a test. Responses store selected options, numerical/text answers, review flags, time information and other supported response data. An attempt can be resumed while it remains active and valid.

### Result and grading

When an attempt is submitted or finalised, the scoring workflow evaluates automatically gradable responses and records result information. Subjective/manual responses can remain pending until an authorised staff member grades them.

### Marking strategy

The scoring utility supports exact match, numerical tolerance, partial-credit strategies and manual evaluation. A question's marking configuration determines how its response is evaluated.

---

## API overview

All application API routes are mounted under:

    /api/v1

This is a module overview, not a complete endpoint specification. For exact HTTP methods, validation rules and permissions, inspect the corresponding file in server/src/routes/.

| API prefix | Responsibility |
| --- | --- |
| /health | Service and database health information. |
| /auth | Login, refresh, logout, sessions and OTP callback flows. |
| /users | User profile and user-related operations. |
| /admin | Administrative operations. |
| /exams | Exam catalogue. |
| /subjects | Subject catalogue. |
| /chapters | Chapter catalogue. |
| /passages | Passage content. |
| /questions | Question bank, authoring, duplicate checks and review actions. |
| /blueprints | Test blueprint catalogue and management. |
| /tests | Generated, manually created and listed tests. |
| /attempts | Start/resume attempts, save responses, submit and grade. |
| /results | Result access and review. |
| /analytics | Student overview, leaderboards and staff test analytics. |
| /uploads | Avatar/media uploads, OCR and text parsing. |
| /notifications | In-app notification listing and read state. |
| /fun-arenas | Non-academic/Fun Arena content. |

### Useful endpoint examples

| Method | Path | Purpose |
| --- | --- | --- |
| GET | /api/v1/health | Check API/database health. |
| POST | /api/v1/auth/login | Log in. |
| POST | /api/v1/auth/refresh | Refresh an authentication session. |
| GET | /api/v1/auth/me | Get the current authenticated user. |
| POST | /api/v1/tests/generate | Generate a test using the supplied configuration. |
| POST | /api/v1/attempts/start | Start a test attempt. |
| PUT | /api/v1/attempts/:id/responses | Save a response. |
| PUT | /api/v1/attempts/:id/responses/bulk | Save multiple responses. |
| POST | /api/v1/attempts/:id/submit | Submit an attempt. |
| GET | /api/v1/analytics/leaderboards | Read leaderboard data. |

Protected endpoints require an appropriate authenticated session and permission. Do not assume an endpoint is public just because it is listed here.

---

## Testing

Qurix uses Vitest. The backend also uses Supertest and an in-memory MongoDB package for relevant tests.

Run backend tests:

    pnpm --filter server test

Run frontend tests:

    pnpm --filter client test

Build the frontend:

    pnpm build

When changing a feature, add or update tests for the behaviour you changed. For authentication, permissions, scoring, question validation and attempt submission, test both successful requests and important failure/edge cases.

A successful build does not by itself prove that MongoDB, the OTP provider, Cloudinary or a production deployment is configured correctly.

---

## Deployment

The repository includes a render.yaml Blueprint for deploying Qurix as a Node web service on Render.

### Deployment outline

1. Push the repository to GitHub.
2. In Render, create a new Blueprint deployment and select this repository.
3. Review the service settings loaded from render.yaml.
4. Add the required environment values in Render:
   - MONGODB_URI
   - CLIENT_URL
   - APP_DOMAIN
   - SUPER_ADMIN_EMAILS, if bootstrapping a Super Admin
   - Cloudinary credentials, if media uploads are required
   - EMAIL_SENDER_OTP_KEY, if OTP flows are required
   - SYNC_VERIFY_TOKEN, if the verification endpoint is required
5. Confirm that generated JWT secrets are present. Keep them private.
6. Deploy and wait for the build to complete.
7. Open the health endpoint and verify that the API and database are healthy.
8. Run the required seed, index and migration operations for the environment before using the corresponding features.

### Current Render configuration

The committed Blueprint currently specifies:

| Setting | Value |
| --- | --- |
| Runtime | Node |
| Plan | Free |
| Region | Singapore |
| Build command | pnpm install --prod=false && pnpm run build |
| Start command | NODE_OPTIONS="--max-old-space-size=256" node server/src/server.js |
| Health check | /api/v1/health |

The server serves the built frontend from client/dist when that directory exists. This is why the Render build command builds the client before starting Express.

### Deployment considerations

- A free hosting plan can sleep, restart or have resource limits. Do not treat it as an always-on production guarantee.
- OCR work runs in the server process. Keep OCR concurrency conservative on memory-limited hosts.
- Use a managed MongoDB deployment with appropriate network access and backups.
- Configure Cloudinary and OTP separately; deploying the server does not automatically configure those services.
- Run database maintenance scripts deliberately. Avoid running migrations repeatedly without understanding their effect.

---

## Security notes

Important implementation choices to understand before modifying the project:

- **Password storage:** passwords are hashed; raw passwords should never be logged or stored.
- **Token separation:** access and refresh tokens use separate secrets.
- **Session revocation:** session records and a user token version support revoking existing sessions.
- **HTTP-only cookies:** authentication cookies are managed by the server rather than ordinary JavaScript-readable storage.
- **Validation:** request data and environment variables are validated before use.
- **Permissions:** sensitive backend operations are guarded by authentication and permission middleware.
- **Rate limiting:** authentication, uploads, OCR and other sensitive operations have dedicated rate limits.
- **Security middleware:** the Express application applies security middleware and an origin/CORS policy.
- **Request tracing:** request IDs help investigate errors.
- **Asset safety:** media deletion checks asset paths and references before allowing deletion.
- **Service worker scope:** the service worker does not cache API responses.

Never commit .env files, database credentials, JWT secrets, Cloudinary secrets, OTP keys or personal access tokens. If a secret is accidentally pushed to GitHub, rotate it immediately. Removing the visible line in a later commit is not enough.

---

## Documentation

Additional project documentation lives in docs/.

| Document | What it covers |
| --- | --- |
| docs/diagrams/qurix-system-architecture.svg | High-level system architecture. |
| docs/diagrams/qurix-request-lifecycle.svg | Request flow through backend layers. |
| docs/CODE_UPLOAD_GUIDE.md | Code-based question import workflow and data format. |
| docs/MOBILE_APP_NOTES.md | Notes and considerations for a mobile app wrapper. |

If you change a workflow described in one of these documents, update the relevant documentation along with the code.

---

## Troubleshooting

### The server exits immediately

- Check that server/.env exists.
- Confirm MONGODB_URI, JWT_ACCESS_SECRET and JWT_REFRESH_SECRET are set.
- Confirm both JWT secrets are at least 16 characters.
- Check that MongoDB is running and reachable.
- Read the first validation or connection error in the server terminal.

### The client opens but API requests fail

- Confirm the backend is running on port 5000.
- Confirm the frontend is running on port 5173.
- Check the /api proxy in client/vite.config.js.
- Check the browser Network panel and backend logs.
- If using a different frontend origin, update CLIENT_URL.

### CORS or cookie-based login does not work

- Set CLIENT_URL to the exact frontend origin, including scheme and port.
- Avoid mismatched hostnames or accidental trailing slashes.
- For production, ensure frontend and API cookie/origin configuration matches the deployed domain setup.
- Check browser cookie restrictions and HTTPS requirements.

### Image uploads fail

- Confirm all three Cloudinary variables are correct.
- Confirm the Cloudinary account is active.
- Check server logs for upload validation or provider errors.
- Remember that upload routes can require authentication, permissions and rate-limit allowance.

### OTP registration or password recovery fails

- Confirm EMAIL_SENDER_OTP_KEY is configured.
- Confirm EMAIL_SENDER_OTP_BASE points to the intended hosted OTP service.
- Confirm APP_DOMAIN matches the domain expected by the verification flow.
- Check the callback URL and hosted OTP service configuration.

### OCR is slow or the server runs out of memory

- Keep OCR_CONCURRENCY=1 on low-memory environments.
- Check OCR_MEMORY_LIMIT_MB and the hosting platform memory limit.
- Use appropriately sized input files.
- Check the OCR job status endpoint and server logs.
- Review OCR output manually before publishing it.

### Seed or migration commands fail

- Confirm the database is reachable.
- Check that you are using the intended environment file and database.
- Read the script output carefully; do not rerun a partially completed data operation blindly.
- Take a backup before production maintenance.

---

## Contributing

Contributions, bug reports and documentation improvements are welcome.

If you want to work on Qurix:

1. Fork the repository or create a feature branch.
2. Read the relevant route, controller, service, model and validator before changing a backend feature.
3. Keep business logic in services instead of placing it directly in route files.
4. Validate external input and enforce permissions on the server.
5. Add or update tests for the behaviour you changed.
6. Run the relevant test suite and build.
7. Update documentation if the feature, configuration or developer workflow changes.
8. Open a pull request with a clear summary and testing notes.

### Suggested commit style

    feat: add question filters
    fix: handle expired test attempts
    docs: improve setup instructions
    test: cover answer evaluation
    refactor: simplify upload validation

Do not include secrets, database dumps, generated build output or personal data in commits and pull requests.

---

## License

The root package.json currently declares the project license as **ISC**. Check the repository's license file and repository settings for the authoritative license text before redistributing the project.
