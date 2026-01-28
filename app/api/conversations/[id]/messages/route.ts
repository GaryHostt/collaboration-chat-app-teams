import { NextRequest, NextResponse } from 'next/server'
import prisma from '@/lib/prisma'
import { requireAuth } from '@/lib/auth'

// GET /api/conversations/[id]/messages - Get messages for a conversation
export async function GET(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const user = await requireAuth()
    const { id: conversationId } = params
    const { searchParams } = new URL(request.url)
    
    const cursor = searchParams.get('cursor')
    const limit = parseInt(searchParams.get('limit') || '50', 10)

    // Check if user is member of conversation
    const member = await prisma.conversationMember.findUnique({
      where: {
        conversationId_userId: {
          conversationId,
          userId: user.userId,
        },
      },
    })

    if (!member) {
      return NextResponse.json(
        { error: 'Not a member of this conversation' },
        { status: 403 }
      )
    }

    // Build query
    const whereClause: any = {
      conversationId,
      isDeleted: false,
    }

    if (cursor) {
      whereClause.createdAt = {
        lt: (await prisma.directMessage.findUnique({ where: { id: cursor } }))?.createdAt,
      }
    }

    // Fetch messages
    const messages = await prisma.directMessage.findMany({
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
        attachments: true,
      },
    })

    const formattedMessages = messages.map((msg) => ({
      id: msg.id,
      conversationId: msg.conversationId,
      userId: msg.userId,
      userName: msg.user.name,
      userAvatar: msg.user.avatarUrl,
      content: msg.content,
      isEdited: msg.isEdited,
      createdAt: msg.createdAt.toISOString(),
      updatedAt: msg.updatedAt.toISOString(),
      attachments: msg.attachments,
    }))

    // Reverse to get chronological order
    formattedMessages.reverse()

    // Update last read timestamp
    await prisma.conversationMember.update({
      where: {
        conversationId_userId: {
          conversationId,
          userId: user.userId,
        },
      },
      data: {
        lastReadAt: new Date(),
      },
    })

    return NextResponse.json({
      messages: formattedMessages,
      hasMore: messages.length === limit,
      nextCursor: messages.length > 0 ? messages[messages.length - 1].id : null,
    })
  } catch (error: any) {
    if (error.message === 'Unauthorized') {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }
    console.error('Error fetching DM messages:', error)
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
}
