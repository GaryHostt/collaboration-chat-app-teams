import { NextRequest, NextResponse } from 'next/server'
import prisma from '@/lib/prisma'
import { requireAuth } from '@/lib/auth'

// GET /api/conversations - List user's conversations
export async function GET(request: NextRequest) {
  try {
    const user = await requireAuth()
    const { searchParams } = new URL(request.url)
    const workspaceId = searchParams.get('workspaceId')

    if (!workspaceId) {
      return NextResponse.json(
        { error: 'workspaceId is required' },
        { status: 400 }
      )
    }

    // Get conversations for user in workspace
    const conversations = await prisma.conversation.findMany({
      where: {
        workspaceId,
        members: {
          some: {
            userId: user.userId,
          },
        },
      },
      include: {
        members: {
          include: {
            user: {
              select: {
                id: true,
                name: true,
                avatarUrl: true,
                status: true,
              },
            },
          },
        },
        messages: {
          take: 1,
          orderBy: {
            createdAt: 'desc',
          },
          include: {
            user: {
              select: {
                id: true,
                name: true,
              },
            },
          },
        },
        _count: {
          select: {
            messages: true,
          },
        },
      },
      orderBy: {
        updatedAt: 'desc',
      },
    })

    // Format conversations
    const formattedConversations = conversations.map((conv) => {
      const otherMembers = conv.members.filter(m => m.userId !== user.userId)
      const lastMessage = conv.messages[0]

      return {
        id: conv.id,
        workspaceId: conv.workspaceId,
        isGroup: conv.isGroup,
        name: conv.name || otherMembers.map(m => m.user.name).join(', '),
        members: conv.members.map(m => ({
          id: m.user.id,
          name: m.user.name,
          avatarUrl: m.user.avatarUrl,
          status: m.user.status,
        })),
        lastMessage: lastMessage ? {
          content: lastMessage.content,
          createdAt: lastMessage.createdAt.toISOString(),
          userName: lastMessage.user.name,
        } : null,
        messageCount: conv._count.messages,
        updatedAt: conv.updatedAt.toISOString(),
      }
    })

    return NextResponse.json({ conversations: formattedConversations })
  } catch (error: any) {
    if (error.message === 'Unauthorized') {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }
    console.error('Error fetching conversations:', error)
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
}

// POST /api/conversations - Create new DM conversation
export async function POST(request: NextRequest) {
  try {
    const user = await requireAuth()
    const body = await request.json()
    const { workspaceId, userIds, isGroup, name } = body

    if (!workspaceId || !userIds || !Array.isArray(userIds)) {
      return NextResponse.json(
        { error: 'workspaceId and userIds are required' },
        { status: 400 }
      )
    }

    // For 1-on-1, check if conversation already exists
    if (!isGroup && userIds.length === 1) {
      const existingConversation = await prisma.conversation.findFirst({
        where: {
          workspaceId,
          isGroup: false,
          members: {
            every: {
              userId: {
                in: [user.userId, userIds[0]],
              },
            },
          },
        },
        include: {
          members: {
            include: {
              user: {
                select: {
                  id: true,
                  name: true,
                  avatarUrl: true,
                  status: true,
                },
              },
            },
          },
        },
      })

      if (existingConversation) {
        return NextResponse.json({ conversation: existingConversation })
      }
    }

    // Create new conversation
    const conversation = await prisma.conversation.create({
      data: {
        workspaceId,
        isGroup: isGroup || false,
        name: isGroup ? name : null,
        members: {
          create: [
            { userId: user.userId },
            ...userIds.map((id: string) => ({ userId: id })),
          ],
        },
      },
      include: {
        members: {
          include: {
            user: {
              select: {
                id: true,
                name: true,
                avatarUrl: true,
                status: true,
              },
            },
          },
        },
      },
    })

    return NextResponse.json({ conversation }, { status: 201 })
  } catch (error: any) {
    if (error.message === 'Unauthorized') {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }
    console.error('Error creating conversation:', error)
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
}
