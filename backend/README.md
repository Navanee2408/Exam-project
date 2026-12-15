# TCE Online Examination System — Backend API

Backend server foundation built with Node.js, Express.js, Mongoose (MongoDB Atlas), and Socket.IO.

## Structure

```text
backend/
  src/
    config/       # Environment, logger, and MongoDB connection configuration
    controllers/  # Route request handlers
    middleware/   # Error handling, 404, and Zod request validation
    models/       # Mongoose schemas (to be added in next steps)
    routes/       # Express route modules
    services/     # Business logic services
    sockets/      # Socket.IO server initialization and event handlers
    utils/        # Shared error and helper classes
    validators/   # Zod schemas
    app.js        # Express application setup
    server.js     # HTTP server, Socket.IO, and startup lifecycle
  tests/          # Automated API tests (node:test)
  .env.example
  .gitignore
```

## Setup

1. Install dependencies:
   ```bash
   npm install
   ```
2. Create `.env` from `.env.example` and provide real values (`MONGODB_URI`, `JWT_SECRET`, `GOOGLE_CLIENT_ID`).
3. Run in development or production:
   ```bash
   npm run dev
   npm start
   ```
4. Run tests:
   ```bash
   npm test
   ```

## Health Check

`GET /api/health` returns:
```json
{
  "success": true,
  "message": "TCE Exam Portal API is running"
}
```
