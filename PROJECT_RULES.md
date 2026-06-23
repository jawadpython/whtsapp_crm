# Project: WhatsApp Lead CRM

> **Full schema & architecture reference:** see [SCHEMA.md](./SCHEMA.md) — database tables, Prisma schema, API routes, enums, env vars, deployment, and risks. Always update SCHEMA.md when design changes.

## Objective
Create a production-ready CRM that connects to WhatsApp Business through whatsapp-web.js and automatically stores leads.

## Tech Stack
- Backend: Node.js 22 + Express
- Database: SQLite (local dev) / MySQL 8 (production VPS optional)
- Frontend: Bootstrap 5
- Authentication: JWT
- ORM: Prisma
- Process Manager: PM2
- OS: Ubuntu 24.04

## Architecture
/src
  /controllers
  /services
  /repositories
  /middleware
  /routes
  /models
  /utils
/public
/views
/prisma

## Code Standards
- Use ES Modules
- No duplicated code
- No business logic inside routes
- Use services layer
- Use repository layer
- Use async/await
- No callback hell
- Use environment variables
- Add error handling everywhere

## Security
- Password hashing with bcrypt
- Helmet
- Input validation with Zod
- SQL injection protection

## Database Tables

users
leads
messages
labels
activities

## Features

### Authentication
- Login
- Logout
- Admin users

### WhatsApp
- QR authentication
- Session persistence
- Auto reconnect
- Incoming message listener

### Leads
- Auto create lead
- Assign status:
  - New
  - Contacted
  - Proposal Sent
  - Won
  - Lost

### Dashboard
- Total leads
- New leads
- Conversion rate
- Recent activity

## Logging
- Winston logger
- Error logs
- Activity logs

## Documentation
- README.md
- Installation guide
- Deployment guide

## Quality Requirements
- No placeholder code
- No TODO comments
- No mock implementations
- Application must run after installation