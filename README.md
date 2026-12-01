# OEPS – Online Examination & Proctoring System

**OEPS (Online Examination & Proctoring System)** is a full-stack academic assessment and live proctoring platform built with React, Node.js, Express, MySQL, Socket.IO, WebRTC, and Docker. It supports MCQ examinations, multi-language coding assessments (Python 3, Java 17, C++ 17) evaluated inside hardened Docker sandboxes, student College ID verification, role-based access control (Admin, Teacher, Student), and real-time audio/video proctoring.

---

## Main Features

- **Role-Based Access Control (RBAC):** Dedicated portals and JWT-protected APIs (`HS256`) for Administrators, Teachers, and Students.
- **College ID Verification Gate:** Student self-registration with password complexity enforcement, magic-byte validated College ID uploads (JPG, PNG, PDF up to 5 MB) stored outside public static directories, and admin review workflows.
- **MCQ & Coding Examinations:** Mixed-format exams featuring configurable MCQs (with optional negative marking) and coding challenges powered by Monaco Editor.
- **Hardened Docker Code Execution:** Untrusted student submissions execute inside ephemeral, air-gapped Alpine Linux containers (`--network none`, read-only rootfs, non-root user, CPU/memory/PID caps, and strict execution timeouts).
- **Sample & Hidden Test Cases:** Students can test against sample cases (`Run Code`), autosave drafts, and submit solutions for backend grading against hidden test cases without exposing hidden inputs or outputs.
- **Live WebRTC Proctoring & Telemetry:** Peer-to-peer WebRTC camera/microphone monitoring coordinated via Socket.IO room signaling (`exam_${examId}`), combined with tab-switch, focus-loss, and fullscreen-exit event logging.
- **Server-Enforced Timers & Safe Archival:** MySQL server-side timestamps enforce exam durations and auto-submission; soft deletion and exam archival preserve historical student attempts, submissions, and graded results.

---

## Role Modules

### 1. Admin Module
- Institutional analytics dashboard (verified students, active teachers, active exams, submission counts).
- Faculty account lifecycle management (create teachers, search, paginate, suspend/reactivate, safe soft deletion).
- Student College ID verification queue with status and date filtering, authenticated document streaming, approval, and rejection with feedback reasons.
- Institution-wide exam overview, safe exam archival, and live proctoring oversight.

### 2. Teacher Module
- Scoped dashboard metrics and student assignment management (`exam_assignments`).
- Exam creation, scheduling windows, status management (`draft`, `scheduled`, `active`, `completed`, `archived`), and safe archival.
- Question bank and exam builder supporting MCQ options and coding problems with allowed languages, starter code, sample test cases, and hidden test cases.
- Live WebRTC candidate camera monitoring grid, suspicious activity log inspection, coding submission review, and graded attempt analytics.

### 3. Student Module
- Self-signup and mandatory College ID verification flow (`VerificationGuard`) prior to exam access.
- Assigned exam dashboard with scheduled window enforcement.
- Exam workspace with camera/microphone preview, Question Palette, MCQ persistence, Monaco Editor (Python 3, Java 17, C++ 17), draft autosave, sample code runs, and final submission.
- Immediate automated MCQ + coding test-case score breakdown upon exam completion.

---

## Technology Stack

| Layer | Technologies |
| :--- | :--- |
| **Frontend** | React 18, Vite 6, Tailwind CSS 3 (Royal Purple `#241044` & Indigo `#7655D9` Light Theme), React Router v7, Axios, `@monaco-editor/react`, `socket.io-client`, Lucide React |
| **Backend** | Node.js, Express.js, Socket.IO v4, `jsonwebtoken`, `bcryptjs`, `helmet`, `cors`, `multer`, `file-type`, `morgan`, `dotenv` |
| **Database** | MySQL 8.0+ (InnoDB engine, 14 relational tables via `mysql2/promise`) |
| **Real-Time Media** | WebRTC (`RTCPeerConnection` with configurable STUN/TURN servers) + Socket.IO signaling |
| **Code Sandbox** | Docker Engine / Docker Desktop (`alpine:3.18` runner with Python 3, OpenJDK 17, GCC/G++ 17) |

---

## System Architecture Overview

```
+-------------------------------------------------------------------+
|                  Presentation Layer (React + Vite)                |
|   Admin Console  |  Teacher Studio  |  Student Exam + Monaco UI   |
+---------------------------------+---------------------------------+
                                  |
          +-----------------------+-----------------------+
          | HTTPS REST (Axios + JWT)                      | Socket.IO (WSS) & WebRTC (P2P SRTP)
          v                                               v
+-----------------------------------+     +-----------------------------------+
|   Application Layer (Express.js)  |     |  Real-Time Proctoring Dispatcher  |
| Auth/RBAC | Exams | Execution API |     |  proctoringSocket.js (Exam Rooms) |
+-----------------+-----------------+     +-----------------+-----------------+
                  |                                         |
      +-----------+-----------+                             |
      |                       |                             |
      v                       v                             v
+-------------+     +-------------------+       +-----------------------+
|  MySQL 8.0  |     |  Docker Sandbox   |       |  proctoring_logs      |
|  (oeps_db)  |     | (oeps-runner img) |       |  & Live Teacher Grid  |
+-------------+     +-------------------+       +-----------------------+
```

---

## Installation & Setup

### Prerequisites
- **Node.js:** v18 or higher
- **MySQL Server:** v8.0+ running on port `3306`
- **Docker Desktop / Engine:** Required for Python, Java, and C++ coding execution

### 1. Clone the Repository
```powershell
git clone https://github.com/Aditya-R-Patil/Online-Examination-Proctoring-System-OEPS-.git
cd Online-Examination-Proctoring-System-OEPS-
```

### 2. Install Dependencies
```powershell
# Backend dependencies
cd server
npm install

# Frontend dependencies
cd ../client
npm install
```

### 3. Environment Configuration
Copy the example environment file and configure your local credentials inside `server/.env` (never commit `.env` to version control):

```powershell
cd server
Copy-Item .env.example .env
```

Edit `server/.env` with your local settings:

| Variable | Description |
| :--- | :--- |
| `PORT`, `NODE_ENV`, `CLIENT_URL` | Express server port (default `5000`), environment mode, and allowed frontend origin (`http://localhost:5173`) |
| `DB_HOST`, `DB_PORT`, `DB_USER`, `DB_PASSWORD`, `DB_NAME` | MySQL connection parameters for `oeps_db` |
| `JWT_SECRET`, `JWT_EXPIRES_IN` | Secret key (minimum 32 random characters recommended) and token expiration |
| `INITIAL_ADMIN_NAME`, `INITIAL_ADMIN_EMAIL`, `INITIAL_ADMIN_PASSWORD` | Credentials used exclusively during initial admin seeding (`seedAdmin.js`) |
| `STUN_SERVERS`, `TURN_SERVER_*` | WebRTC ICE/STUN/TURN configuration |
| `DOCKER_*` | Per-language compile/exec timeouts, memory (`256m`), CPU (`0.5`), PID (`64`), and output limits |

### 4. Database Setup & Migrations
Ensure MySQL 8.0+ is running, then initialize the database schema, run migrations, verify connectivity, and seed the initial admin account:
```powershell
# From server/
npm run db:init
node src/database/migratePhase6.js
node src/scripts/runPhase8Migration.js

# Verify MySQL connection and all 14 tables
npm run db:test

# Seed the initial System Administrator using values from server/.env
npm run seed:admin
```

To securely reset the administrator password later via hidden terminal prompt:
```powershell
npm run reset:admin
```

### 5. Docker Setup for Coding Execution
Start Docker Desktop (Linux container engine), then build the sandbox runner image from the project root:
```powershell
.\server\docker\build-images.ps1
docker images | Select-String "oeps-runner"
```

If Docker Desktop is not running, the backend safely reports Docker unavailability (`503`) instead of executing untrusted code on the host OS.

---

## Running the Application

Start both servers in separate terminals:

**Backend API & Socket.IO Server:**
```powershell
cd server
npm run dev
# Runs at http://localhost:5000 (Health check: http://localhost:5000/api/health)
```

**Frontend Development Server:**
```powershell
cd client
npm run dev
# Runs at http://localhost:5173
```

**Frontend Production Build:**
```powershell
cd client
npm run build
```

---

## Automated Verification Scripts

Backend test suites live in `server/src/scripts/` and can be invoked from `server/` against a running development/test MySQL instance:

```powershell
npm run db:test
npm run test:auth
npm run test:accounts
npm run test:verification
npm run test:dashboards
npm run test:faculty
npm run test:mvp
npm run test:advanced
npm run test:webrtc
npm run test:coding
```

---

## Future Scope

- Automated AI-assisted proctoring heuristics (face presence and multiple-person detection).
- Plagiarism / code similarity analysis across coding submissions.
- Exportable PDF/CSV institutional gradebooks and proctoring audit reports.
- Multi-region TURN server relay support for strict enterprise NAT/firewall environments.
