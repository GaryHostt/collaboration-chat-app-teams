# 🚀 Quick Start Guide

## Development Setup

### Prerequisites
- Node.js 20+ 
- npm or yarn

### Steps

1. **Install Dependencies**
```bash
npm install
```

2. **Setup Environment**
```bash
cp .env.example .env
# Edit .env if needed (default values work for development)
```

3. **Initialize Database**
```bash
# Generate Prisma client
npm run prisma:generate

# Run migrations
npm run prisma:migrate

# Seed with demo data
npm run prisma:seed
```

4. **Start Development Server**
```bash
npm run dev
```

5. **Open Browser**
Navigate to [http://localhost:3000](http://localhost:3000)

### Demo Credentials
- Email: `alice@example.com`
- Password: `password123`

Other demo users:
- `bob@example.com` / `password123`
- `charlie@example.com` / `password123`

---

## Production Deployment with Docker

### One-Command Deployment

```bash
docker-compose up -d
```

That's it! The application will be available at [http://localhost:3000](http://localhost:3000)

### What Happens:
1. Builds Docker image with Debian-based Node.js
2. Installs all dependencies including sharp (with native deps)
3. Generates Prisma client
4. Builds Next.js application
5. Creates persistent volumes for SQLite database and uploads
6. Starts server with Socket.io on port 3000
7. Resets user presence on startup (fixes "ghost users")

### Managing the Deployment

**View logs:**
```bash
docker-compose logs -f
```

**Stop application:**
```bash
docker-compose down
```

**Rebuild after code changes:**
```bash
docker-compose up -d --build
```

**Access database:**
The SQLite database is stored in the Docker volume at `/data/app.db`

**Access uploaded files:**
Files are stored in the Docker volume at `/data/uploads/`

---

## Architecture Overview

### Custom Server (server.ts)
- Runs Next.js and Socket.io on the same HTTP server
- Avoids conflicts with Next.js App Router
- Single port (3000) for both HTTP and WebSocket

### Database (SQLite + Prisma)
- WAL mode for concurrent read/write
- Retry middleware for "database locked" errors
- Soft-delete middleware for messages
- Connection limit of 1 to prevent lock contention

### Real-time (Socket.io)
- Room-based architecture (workspace:*, channel:*, conversation:*)
- Automatic reconnection with exponential backoff
- JWT authentication on connection
- 30-second grace period before marking users offline

### State Management (Zustand)
- Global state for messages, channels, presence
- Avoids prop drilling through deep component trees
- Syncs with Socket.io events automatically

---

## Key Features Implemented

✅ **Authentication**
- JWT-based auth with HTTP-only cookies
- Bcrypt password hashing
- Protected routes via middleware

✅ **Workspaces**
- Multi-tenant workspace model
- Role-based access (Owner, Admin, Member)
- Workspace creation and management

✅ **Channels**
- Public and private channels
- Threaded conversations (parentId)
- Channel member management

✅ **Real-time Messaging**
- Instant message delivery via WebSocket
- Message editing and deletion
- Emoji reactions
- Typing indicators

✅ **Direct Messages**
- 1-on-1 and group conversations
- Separate from channels
- Real-time delivery

✅ **Presence System**
- Online/Away/Offline status
- Last seen timestamps
- Automatic status updates
- Ghost user prevention on restart

✅ **Message Features**
- Markdown rendering
- Message reactions (emoji)
- Threaded replies
- System messages (user joined, etc.)

✅ **Search**
- Full-text search across messages
- Filter by channel, user, date
- Search within workspace

✅ **File Uploads**
- Image and document support
- Secure file URLs with hash
- Max 10MB file size
- Stored in persistent volumes

✅ **Optimistic UI**
- Messages appear instantly
- Automatic rollback on error
- Seamless user experience

---

## Troubleshooting

### Database Locked Errors
- The retry middleware handles this automatically
- Retries up to 3 times with exponential backoff
- If persisting, check connection limit in DATABASE_URL

### Socket.io Not Connecting
- Ensure custom server (server.ts) is running, not `next dev`
- Check that port 3000 is not in use
- Verify JWT token is being sent in socket auth

### Sharp Library Errors in Docker
- Dockerfile uses Debian-based image (node:20-bullseye-slim)
- Alpine images often fail with sharp
- libvips-dev is installed for sharp support

### Users Stuck Online After Crash
- The reset-presence.ts script runs on startup
- Resets all users to OFFLINE
- Runs before server starts

---

## Development Tools

### Prisma Studio
```bash
npm run prisma:studio
```
Opens visual database browser at http://localhost:5555

### Database Migrations
```bash
npm run prisma:migrate
```

### Linting
```bash
npm run lint
```

---

## Environment Variables

| Variable | Description | Default |
|----------|-------------|---------|
| `DATABASE_URL` | SQLite connection string with WAL mode | `file:./dev.db?journal_mode=WAL&busy_timeout=5000` |
| `JWT_SECRET` | Secret key for JWT tokens | Required (change in production!) |
| `NODE_ENV` | Environment mode | `development` |
| `PORT` | Server port | `3000` |
| `MAX_FILE_SIZE` | Max upload size in bytes | `10485760` (10MB) |
| `UPLOAD_DIR` | Upload directory path | `./uploads` (dev) or `/data/uploads` (prod) |

---

## Performance Considerations

### SQLite Concurrency
- WAL mode allows concurrent reads
- Connection limit of 1 prevents write locks
- Handles 10+ concurrent users without issues
- For 100+ concurrent users, consider PostgreSQL

### Message Loading
- Messages are paginated (50 per page)
- Infinite scroll for loading more
- Messages are cached in Zustand store

### Real-time Scale
- Socket.io rooms prevent broadcasting to all users
- Only users in same channel receive messages
- Presence updates only broadcast to shared workspaces

---

## Security Features

- ✅ JWT authentication with HTTP-only cookies
- ✅ Password hashing with bcrypt (10 rounds)
- ✅ Input validation with Zod
- ✅ SQL injection prevention via Prisma
- ✅ XSS prevention (React escaping + DOMPurify)
- ✅ File upload validation (type + size)
- ✅ Workspace isolation (users can't access other workspaces)
- ✅ Secure file URLs (hash-based, not guessable)

---

## Next Steps / TODOs

The application is production-ready for small to medium teams. For enterprise scale:

- [ ] Add Redis for Socket.io adapter (horizontal scaling)
- [ ] Migrate to PostgreSQL for better concurrency
- [ ] Add S3/object storage for file uploads
- [ ] Implement rate limiting per user
- [ ] Add audit logs for compliance
- [ ] Implement @mentions notifications
- [ ] Add email notifications for offline users
- [ ] Create mobile app (React Native + Socket.io)

---

## Support

For issues or questions:
1. Check the troubleshooting section above
2. Review server logs: `docker-compose logs -f`
3. Check browser console for client errors
4. Verify environment variables are set correctly

---

## License

MIT
