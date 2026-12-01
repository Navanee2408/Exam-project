# TCE Online Examination System

An academic frontend prototype for an institutional online examination and live candidate monitoring portal modeled for **Thiagarajar College of Engineering (TCE), Madurai, Tamil Nadu**.

> **Academic Project Disclaimer:** This application is an academic project prototype and is not an official, college-authorized TCE examination service.

---

## Key Features

### Authentication & Role-Based Access
- Direct-to-login portal with separate **Student Google Login** (`@student.tce.edu.in` domain validation) and **Admin Login**.
- Protected role-based routing (`ADMIN` and `STUDENT`) with separate layouts and navigation.

### Administrator Portal
- **Compact Dashboard**: Displays Total Students, Total Examinations, Active Examinations, Students Currently Writing Exams, and a quick-action examinations table.
- **Exam Creation & Lifecycle Control**: Configure exam details, duration, total marks, pass percentage, optional negative marking, examination password, and maximum tab switches (default `5`). Attach questions from the Question Bank or create, edit, preview, delete, and reorder MCQs directly inside the exam builder.
- **Explicit Exam Controls**: Save as `Draft`, `Publish Exam`, manually click `Start Exam` (`Live`), `End Exam` (`Completed`), or `Cancel Exam`. Scheduled start times never auto-start exams without explicit Admin confirmation.
- **Live Exam Monitoring & Terminated Student Management**: View live students attending each examination with real-time status badges (`ACTIVE`, `WARNING`, `FINAL WARNING`, `TERMINATED`, `SUBMITTED`, `DISCONNECTED`, `REATTEMPT APPROVED`), inspect chronological event timelines and saved answer snapshots, and **Approve Retry** or **Reject Retry** for terminated attempts while preserving separate attempt histories.
- **Exam-Wise Results & PDF Reports**: View, search, filter, and sort exam-wise results, export CSV, print results, download individual student PDFs, or download a **Complete Examination Results PDF** (A4 landscape with repeating headers and summary statistics, including terminated attempts).

### Student Portal & Examination Interface
- **Student Dashboard**: Displays student profile, all published/live examinations (`WAITING FOR EXAMINATION`, `EXAM LIVE`, `EXAM CLOSED`), completed exams, and previous results.
- **Entry Security**: Password verification modal followed by a mandatory **Fullscreen Mode Required** gate before the exam starts.
- **Distraction-Free Exam Screen**: Live countdown timer, one MCQ at a time, question navigation palette (Answered, Unanswered, Marked for Review), answer auto-save, confirmation modal on submission, and automatic submission upon timer expiry.
- **Tab Switching Enforcement (Max 5)**: Uses `document.visibilitychange` (with separate `window.blur`/`focus` and `fullscreenchange` logging) to issue `Warning 1/5` through `Final Warning 5/5` and automatically terminate the attempt on the 6th detected switch.

---

## Technology Stack

- **Frontend Framework**: React 18 + Vite 7
- **Styling**: Tailwind CSS
- **Routing**: React Router DOM v7
- **HTTP Client**: Axios (API service layer prepared for backend integration)
- **Icons**: Lucide React
- **PDF Generation**: jsPDF + jsPDF-AutoTable
- **Real-Time Ready**: Socket.IO client service bridge (`src/services/socketService.js`)

---

## Installation Instructions

1. **Clone the repository**
   ```bash
   git clone <your-github-repository-url>
   cd <repository-folder>
   ```

2. **Install dependencies**
   ```bash
   npm install
   ```

3. **Configure environment variables**
   ```bash
   cp .env.example .env
   ```
   Update the values in `.env` as needed (see Environment Variables below).

---

## Running the Frontend

- **Start the development server:**
  ```bash
  npm run dev
  ```
  The app runs at `http://localhost:5173/`.

- **Build for production:**
  ```bash
  npm run build
  ```

- **Preview production build:**
  ```bash
  npm run preview
  ```

---

## Environment Variables Configuration

Copy `.env.example` to `.env` (never commit `.env` to Git):

| Variable | Description | Example / Default |
|---|---|---|
| `VITE_API_BASE_URL` | Backend REST API base URL | `http://localhost:5000/api` |
| `VITE_SOCKET_URL` | Socket.IO server URL for live monitoring | `http://localhost:5000` |
| `VITE_GOOGLE_CLIENT_ID` | Google Identity Services OAuth Client ID | `your-tce-google-oauth-client-id.apps.googleusercontent.com` |
| `VITE_ALLOWED_STUDENT_DOMAIN` | Enforced institutional student email domain | `student.tce.edu.in` |
| `VITE_USE_MOCK_API` | `true` for prototype mock mode, `false` for live backend | `true` |

---

## Future Backend Integration (MERN + Socket.IO)

The frontend service layer (`src/services/`) is structured to connect to a **Node.js + Express.js + MongoDB + Socket.IO** backend by setting `VITE_USE_MOCK_API=false`:

1. **Authentication (`src/services/authService.js`)**:
   - `POST /api/auth/google` — Verify Google ID token server-side (`google-auth-library`), enforce `hd === 'student.tce.edu.in'` and `email_verified === true`, and issue an HttpOnly JWT/session.
   - `POST /api/auth/admin/login` — Secure admin password verification and role-based JWT issuance.
2. **Exams, Passwords & Attempts (`src/services/examService.js`)**:
   - `POST /api/student/exams/:examId/verify-password` — Validate exam passwords strictly on the backend.
   - `GET /api/student/exams/:examId/questions` — Serve MCQs with `correctOption` omitted from database projections.
   - `PUT /api/student/attempts/:attemptId/answers` & `POST /api/student/exams/:examId/submit` — Persist answers, validate server-side exam timing, compute results on the backend, and store each attempt separately.
   - `POST /api/admin/attempts/:attemptId/reattempt/approve` & `reject` — Server-enforced retry approvals.
3. **Real-Time Monitoring (`src/services/socketService.js`)**:
   - Connect via `socket.io-client` to `VITE_SOCKET_URL` to stream `exam:activity_event` updates and enforce authoritative backend termination on the 6th tab-switch event.
