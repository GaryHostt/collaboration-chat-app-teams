import { Server as HTTPServer } from 'http'
import { Server as SocketIOServer } from 'socket.io'
import type {
  ServerToClientEvents,
  ClientToServerEvents,
  InterServerEvents,
  SocketData,
  MessageEvent,
} from '@/types/socket'
import { verifyToken } from '@/lib/auth'
import prisma from '@/lib/prisma'

let io: SocketIOServer<
  ClientToServerEvents,
  ServerToClientEvents,
  InterServerEvents,
  SocketData
> | null = null

// Track user connections (userId -> Set of socket IDs)
const userConnections = new Map<string, Set<string>>()

// Track typing indicators per channel (channelId -> Set of userIds)
const typingUsers = new Map<string, Set<string>>()

export function initializeSocket(httpServer: HTTPServer) {
  io = new SocketIOServer<
    ClientToServerEvents,
    ServerToClientEvents,
    InterServerEvents,
    SocketData
  >(httpServer, {
    cors: {
      origin: process.env.NODE_ENV === 'production' ? false : ['http://localhost:3000'],
      credentials: true,
    },
  })

  // Authentication middleware
  io.use(async (socket, next) => {
    try {
      const token = socket.handshake.auth.token

      if (!token) {
        console.log('❌ Socket auth failed: No token provided')
        return next(new Error('Authentication token required'))
      }

      console.log('🔑 Attempting to verify token:', token.substring(0, 20) + '...')
      const payload = verifyToken(token)
      
      if (!payload) {
        console.log('❌ Socket auth failed: Token verification returned null')
        console.log('Token was:', token.substring(0, 50) + '...')
        return next(new Error('Invalid token'))
      }
      
      console.log('✅ Socket auth successful for user:', payload.name)

      // Attach user data to socket
      socket.data = {
        userId: payload.userId,
        email: payload.email,
        name: payload.name,
      }

      next()
    } catch (error) {
      next(new Error('Authentication failed'))
    }
  })

  io.on('connection', async (socket) => {
    const { userId, name } = socket.data

    console.log(`User connected: ${name} (${userId})`)

    // Track connection
    if (!userConnections.has(userId)) {
      userConnections.set(userId, new Set())
    }
    userConnections.get(userId)!.add(socket.id)

    // Update user status to online
    await prisma.user.update({
      where: { id: userId },
      data: { status: 'ONLINE', lastSeen: new Date() },
    })

    // Broadcast presence update to all workspaces the user is in
    const workspaces = await prisma.workspaceMember.findMany({
      where: { userId },
      select: { workspaceId: true },
    })

    workspaces.forEach(({ workspaceId }: { workspaceId: string }) => {
      io!.to(`workspace:${workspaceId}`).emit('presence:update', {
        userId,
        status: 'ONLINE',
      })
    })

    // Handle room joining
    socket.on('room:join', (room) => {
      socket.join(room)
      console.log(`${name} joined room: ${room}`)
    })

    socket.on('room:leave', (room) => {
      socket.leave(room)
      console.log(`${name} left room: ${room}`)
    })

    // Handle message sending
    socket.on('message:send', async (data, callback) => {
      try {
        // Create message in database
        const message = await prisma.message.create({
          data: {
            channelId: data.channelId,
            userId,
            content: data.content,
            parentId: data.parentId,
            type: data.type || 'TEXT',
          },
          include: {
            user: {
              select: {
                id: true,
                name: true,
                avatarUrl: true,
              },
            },
            reactions: {
              include: {
                user: {
                  select: { id: true, name: true },
                },
              },
            },
            attachments: true,
          },
        })

        // Format message for broadcast
        const messageEvent: MessageEvent = {
          id: message.id,
          channelId: message.channelId,
          userId: message.userId,
          userName: message.user.name,
          userAvatar: message.user.avatarUrl || undefined,
          parentId: message.parentId || undefined,
          content: message.content,
          type: message.type as 'TEXT' | 'IMAGE' | 'FILE' | 'SYSTEM_EVENT',
          isEdited: message.isEdited,
          createdAt: message.createdAt.toISOString(),
          updatedAt: message.updatedAt.toISOString(),
          reactions: [],
          attachments: message.attachments.map((a: any) => ({
            id: a.id,
            filename: a.filename,
            originalName: a.originalName,
            mimeType: a.mimeType,
            size: a.size,
            url: a.url,
            thumbnailUrl: a.thumbnailUrl || undefined,
          })),
        }

        // Broadcast to channel
        io!.to(`channel:${data.channelId}`).emit('message:new', messageEvent)

        // Send success response
        callback({ success: true, message: messageEvent })
      } catch (error) {
        console.error('Error sending message:', error)
        callback({ success: false, error: 'Failed to send message' })
      }
    })

    // Handle message editing
    socket.on('message:edit', async (data) => {
      try {
        const message = await prisma.message.update({
          where: { id: data.messageId },
          data: {
            content: data.content,
            isEdited: true,
            updatedAt: new Date(),
          },
          include: {
            user: {
              select: { id: true, name: true, avatarUrl: true },
            },
            reactions: true,
            attachments: true,
          },
        })

        const messageEvent: MessageEvent = {
          id: message.id,
          channelId: message.channelId,
          userId: message.userId,
          userName: message.user.name,
          userAvatar: message.user.avatarUrl || undefined,
          parentId: message.parentId || undefined,
          content: message.content,
          type: message.type as 'TEXT' | 'IMAGE' | 'FILE' | 'SYSTEM_EVENT',
          isEdited: message.isEdited,
          createdAt: message.createdAt.toISOString(),
          updatedAt: message.updatedAt.toISOString(),
        }

        io!.to(`channel:${data.channelId}`).emit('message:update', messageEvent)
      } catch (error) {
        console.error('Error editing message:', error)
      }
    })

    // Handle message deletion
    socket.on('message:delete', async (messageId) => {
      try {
        const message = await prisma.message.findUnique({
          where: { id: messageId },
          select: { channelId: true, userId: true },
        })

        if (!message || message.userId !== userId) {
          return
        }

        await prisma.message.update({
          where: { id: messageId },
          data: { isDeleted: true, content: '[deleted]' },
        })

        io!.to(`channel:${message.channelId}`).emit('message:delete', {
          messageId,
          channelId: message.channelId,
        })
      } catch (error) {
        console.error('Error deleting message:', error)
      }
    })

    // Handle reactions
    socket.on('message:react', async (data) => {
      try {
        // Check if reaction already exists
        const existing = await prisma.reaction.findUnique({
          where: {
            messageId_userId_emoji: {
              messageId: data.messageId,
              userId,
              emoji: data.emoji,
            },
          },
        })

        if (existing) {
          // Remove reaction
          await prisma.reaction.delete({
            where: { id: existing.id },
          })

          io!.to(`channel:${data.channelId}`).emit('message:reaction', {
            messageId: data.messageId,
            channelId: data.channelId,
            userId,
            userName: name,
            emoji: data.emoji,
            action: 'remove',
          })
        } else {
          // Add reaction
          await prisma.reaction.create({
            data: {
              messageId: data.messageId,
              userId,
              emoji: data.emoji,
            },
          })

          io!.to(`channel:${data.channelId}`).emit('message:reaction', {
            messageId: data.messageId,
            channelId: data.channelId,
            userId,
            userName: name,
            emoji: data.emoji,
            action: 'add',
          })
        }
      } catch (error) {
        console.error('Error handling reaction:', error)
      }
    })

    // Handle typing indicators
    socket.on('typing:start', (channelId) => {
      if (!typingUsers.has(channelId)) {
        typingUsers.set(channelId, new Set())
      }
      typingUsers.get(channelId)!.add(userId)

      socket.to(`channel:${channelId}`).emit('typing:start', {
        channelId,
        userId,
        userName: name,
      })

      // Auto-stop typing after 3 seconds
      setTimeout(() => {
        const stillTyping = typingUsers.get(channelId)?.has(userId)
        if (stillTyping) {
          typingUsers.get(channelId)?.delete(userId)
          socket.to(`channel:${channelId}`).emit('typing:stop', {
            channelId,
            userId,
            userName: name,
          })
        }
      }, 3000)
    })

    socket.on('typing:stop', (channelId) => {
      typingUsers.get(channelId)?.delete(userId)
      socket.to(`channel:${channelId}`).emit('typing:stop', {
        channelId,
        userId,
        userName: name,
      })
    })

    // Handle presence updates
    socket.on('presence:update', async (status) => {
      try {
        await prisma.user.update({
          where: { id: userId },
          data: { status, lastSeen: new Date() },
        })

        const workspaces = await prisma.workspaceMember.findMany({
          where: { userId },
          select: { workspaceId: true },
        })

        workspaces.forEach(({ workspaceId }: { workspaceId: string }) => {
          io!.to(`workspace:${workspaceId}`).emit('presence:update', {
            userId,
            status,
          })
        })
      } catch (error) {
        console.error('Error updating presence:', error)
      }
    })

    // Handle DM sending
    socket.on('dm:send', async (data, callback) => {
      try {
        const dm = await prisma.directMessage.create({
          data: {
            conversationId: data.conversationId,
            userId,
            content: data.content,
          },
          include: {
            user: {
              select: { id: true, name: true, avatarUrl: true },
            },
            attachments: true,
          },
        })

        const dmEvent = {
          id: dm.id,
          conversationId: dm.conversationId,
          userId: dm.userId,
          userName: dm.user.name,
          userAvatar: dm.user.avatarUrl || undefined,
          content: dm.content,
          isEdited: dm.isEdited,
          createdAt: dm.createdAt.toISOString(),
          updatedAt: dm.updatedAt.toISOString(),
          attachments: dm.attachments.map((a: any) => ({
            id: a.id,
            filename: a.filename,
            originalName: a.originalName,
            mimeType: a.mimeType,
            size: a.size,
            url: a.url,
            thumbnailUrl: a.thumbnailUrl || undefined,
          })),
        }

        io!.to(`conversation:${data.conversationId}`).emit('dm:new', dmEvent)
        callback({ success: true, message: dmEvent })
      } catch (error) {
        console.error('Error sending DM:', error)
        callback({ success: false, error: 'Failed to send message' })
      }
    })

    // Handle disconnection
    socket.on('disconnect', async () => {
      console.log(`User disconnected: ${name} (${userId})`)

      // Remove socket from user connections
      const connections = userConnections.get(userId)
      if (connections) {
        connections.delete(socket.id)

        // If user has no more connections, mark as offline after grace period
        if (connections.size === 0) {
          setTimeout(async () => {
            const stillConnected = userConnections.get(userId)?.size || 0
            if (stillConnected === 0) {
              await prisma.user.update({
                where: { id: userId },
                data: { status: 'OFFLINE', lastSeen: new Date() },
              })

              const workspaces = await prisma.workspaceMember.findMany({
                where: { userId },
                select: { workspaceId: true },
              })

              workspaces.forEach(({ workspaceId }: { workspaceId: string }) => {
                io!.to(`workspace:${workspaceId}`).emit('presence:update', {
                  userId,
                  status: 'OFFLINE',
                })
              })

              userConnections.delete(userId)
            }
          }, 30000) // 30-second grace period
        }
      }
    })
  })

  console.log('Socket.io server initialized')
  return io
}

export function getIO() {
  if (!io) {
    throw new Error('Socket.io not initialized')
  }
  return io
}
