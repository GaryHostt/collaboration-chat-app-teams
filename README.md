# Real-time Team Communication Platform

A modern, self-contained team communication platform built with Next.js, Socket.io, Prisma, and SQLite. Deploy everything with a single Docker Compose command.

## Screenshots

### Main Chat Interface
![Chat Interface](./public/screenshot-1.png)

### Channel Management
![Channel Management](./public/screenshot-2.png)

## Features

- 🏢 **Multi-tenant Workspaces**: Create and manage multiple workspaces
- 💬 **Channels & Threads**: Public/private channels with threaded conversations
- 📨 **Direct Messaging**: 1v1 and group conversations
- ⚡ **Real-time Updates**: WebSocket-powered instant messaging
- 👥 **Presence System**: See who's online with typing indicators
- 📎 **File Sharing**: Upload and share images and documents
- ✨ **Rich Messaging**: Markdown support, emoji reactions, and link previews
- 🔍 **Full-text Search**: Find messages across all channels
- 🔔 **Notifications**: Track unread messages and mentions
- 🔒 **Secure**: JWT authentication with role-based permissions

## Tech Stack

- **Frontend**: Next.js 14 (App Router), React 18, TailwindCSS, Radix UI
- **Real-time**: Socket.io with custom server
- **Backend**: Next.js API Routes
- **Database**: SQLite with Prisma ORM
- **State Management**: Zustand
- **Authentication**: JWT with bcrypt
- **Deployment**: Docker + Docker Compose

## Quick Start

### Demo Credentials

After seeding the database, you can log in with these demo accounts:

| Email | Password | Role | Workspace |
|-------|----------|------|-----------|
| alice@example.com | password123 | Admin | Demo Workspace |
| bob@example.com | password123 | Member | Demo Workspace |
| charlie@example.com | password123 | Member | Demo Workspace |

**Alice** is an administrator who can manage channels and workspace settings.
**Bob** is a regular user with standard member permissions.

Or simply **register a new account** - a workspace will be created automatically for you!

### Development

1. **Install dependencies**:
```bash
npm install
```

2. **Set up environment**:
```bash
cp .env.example .env
# Edit .env with your configuration
```

3. **Initialize database**:
```bash
npm run prisma:generate
npm run prisma:migrate
npm run prisma:seed
```

4. **Start development server**:
```bash
npm run dev
```

Open [http://localhost:3000](http://localhost:3000)

### Production (Docker)

1. **Build and run with Docker Compose**:
```bash
docker-compose up -d
```

2. **Access the application**:
Open [http://localhost:3000](http://localhost:3000)

3. **View logs**:
```bash
docker-compose logs -f
```

4. **Stop the application**:
```bash
docker-compose down
```

## Project Structure

```
cursor-chat-app/
├── app/                    # Next.js app directory
│   ├── api/               # API routes
│   ├── (auth)/            # Authentication pages
│   └── (workspace)/       # Workspace pages
├── components/            # React components
│   ├── auth/             # Authentication components
│   ├── layout/           # Layout components
│   ├── channel/          # Channel components
│   ├── message/          # Message components
│   └── workspace/        # Workspace components
├── lib/                   # Utility libraries
│   ├── prisma.ts         # Prisma client
│   ├── auth.ts           # Authentication utilities
│   └── socket/           # Socket.io handlers
├── hooks/                 # Custom React hooks
├── store/                 # Zustand state management
├── types/                 # TypeScript type definitions
├── prisma/               # Database schema and migrations
├── scripts/              # Utility scripts
├── server.ts             # Custom Next.js + Socket.io server
└── docker-compose.yml    # Docker deployment config
```

## Environment Variables

| Variable | Description | Default |
|----------|-------------|---------|
| `DATABASE_URL` | SQLite database connection string | `file:./dev.db?journal_mode=WAL&busy_timeout=5000` |
| `JWT_SECRET` | Secret key for JWT tokens | Required |
| `NODE_ENV` | Environment mode | `development` |
| `PORT` | Server port | `3000` |
| `MAX_FILE_SIZE` | Max file upload size (bytes) | `10485760` (10MB) |
| `UPLOAD_DIR` | File upload directory | `./uploads` |

## Database Management

- **Generate Prisma Client**: `npm run prisma:generate`
- **Create Migration**: `npm run prisma:migrate`
- **Open Prisma Studio**: `npm run prisma:studio`
- **Seed Database**: `npm run prisma:seed`

## Architecture

### Custom Server (server.ts)

The application uses a custom Node.js server that hosts both Next.js and Socket.io on the same HTTP server. This avoids conflicts with Next.js App Router and enables real-time WebSocket communication.

### SQLite with WAL Mode

SQLite runs in Write-Ahead Logging (WAL) mode for better concurrency. The Prisma client includes retry middleware to handle concurrent writes gracefully.

### State Management

Zustand manages global state for:
- Active workspace and channel
- Real-time messages
- Online users and presence
- Unread counts and notifications

### Real-time Events

Socket.io handles real-time events:
- New messages and edits
- Reactions and deletions
- Typing indicators
- User presence updates
- Channel and workspace changes

## Security

- Password hashing with bcrypt
- JWT authentication with HTTP-only cookies
- Input validation with Zod
- SQL injection prevention via Prisma
- XSS prevention with DOMPurify
- File upload validation
- Workspace isolation
- Rate limiting on API routes

## Performance

- Virtualized message lists (react-virtuoso)
- Optimistic UI updates
- Message pagination
- Image lazy loading and thumbnails
- SQLite indexes on foreign keys
- Gzip compression

## License

MIT
