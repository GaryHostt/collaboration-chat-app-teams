import { NextRequest, NextResponse } from 'next/server'
import prisma from '@/lib/prisma'
import { requireAuth } from '@/lib/auth'

// GET /api/channels/[id]/messages - Get messages for a channel
export async function GET(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const user = await requireAuth()
    const { id: channelId } = params
    const { searchParams } = new URL(request.url)
    
    const cursor = searchParams.get('cursor') // Message ID for pagination
    const limit = parseInt(searchParams.get('limit') || '50', 10)
    const parentId = searchParams.get('parentId') // For threaded replies

    // Get channel and check access
    const channel = await prisma.channel.findUnique({
      where: { id: channelId },
      include: {
        workspace: {
          include: {
            members: {
              where: {
                userId: user.userId,
              },
            },
          },
        },
        members: {
          where: {
            userId: user.userId,
          },
        },
      },
    })

    if (!channel) {
      return NextResponse.json({ error: 'Channel not found' }, { status: 404 })
    }

    // Check access: must be workspace member, and if private channel, must be channel member
    if (channel.workspace.members.length === 0) {
      return NextResponse.json(
        { error: 'Not a member of this workspace' },
        { status: 403 }
      )
    }

    if (channel.isPrivate && channel.members.length === 0) {
      return NextResponse.json(
        { error: 'Not a member of this private channel' },
        { status: 403 }
      )
    }

    // Build query
    const whereClause: any = {
      channelId,
      isDeleted: false,
    }

    if (parentId) {
      whereClause.parentId = parentId
    } else {
      // Only get top-level messages (not replies)
      whereClause.parentId = null
    }

    if (cursor) {
      whereClause.createdAt = {
        lt: (await prisma.message.findUnique({ where: { id: cursor } }))?.createdAt,
      }
    }

    // Fetch messages
    const messages = await prisma.message.findMany({
      where: whereClause,
      take: limit,
      orderBy: {
        createdAt: 'desc',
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
              select: {
                id: true,
                name: true,
              },
            },
          },
        },
        attachments: true,
        _count: {
          select: {
            replies: true,
          },
        },
      },
    })

    // Group reactions by emoji
    const formattedMessages = messages.map((msg) => {
      const reactionGroups = msg.reactions.reduce((acc, reaction) => {
        if (!acc[reaction.emoji]) {
          acc[reaction.emoji] = {
            emoji: reaction.emoji,
            count: 0,
            users: [],
          }
        }
        acc[reaction.emoji].count++
        acc[reaction.emoji].users.push(reaction.user.name)
        return acc
      }, {} as Record<string, { emoji: string; count: number; users: string[] }>)

      return {
        id: msg.id,
        channelId: msg.channelId,
        userId: msg.userId,
        userName: msg.user.name,
        userAvatar: msg.user.avatarUrl,
        parentId: msg.parentId,
        content: msg.content,
        type: msg.type,
        isEdited: msg.isEdited,
        createdAt: msg.createdAt.toISOString(),
        updatedAt: msg.updatedAt.toISOString(),
        reactions: Object.values(reactionGroups),
        attachments: msg.attachments,
        replyCount: msg._count.replies,
      }
    })

    // Reverse to get chronological order
    formattedMessages.reverse()

    return NextResponse.json({
      messages: formattedMessages,
      hasMore: messages.length === limit,
      nextCursor: messages.length > 0 ? messages[messages.length - 1].id : null,
    })
  } catch (error: any) {
    if (error.message === 'Unauthorized') {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }
    console.error('Error fetching messages:', error)
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
}
