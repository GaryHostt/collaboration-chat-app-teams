import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import prisma from '@/lib/prisma'
import { requireAuth } from '@/lib/auth'

const searchSchema = z.object({
  query: z.string().min(1, 'Search query is required'),
  workspaceId: z.string(),
  channelId: z.string().optional(),
  userId: z.string().optional(),
  limit: z.number().int().positive().max(100).default(20),
})

// GET /api/search - Search messages
export async function GET(request: NextRequest) {
  try {
    const user = await requireAuth()
    const { searchParams } = new URL(request.url)

    const params = {
      query: searchParams.get('query') || '',
      workspaceId: searchParams.get('workspaceId') || '',
      channelId: searchParams.get('channelId') || undefined,
      userId: searchParams.get('userId') || undefined,
      limit: parseInt(searchParams.get('limit') || '20', 10),
    }

    const validation = searchSchema.safeParse(params)

    if (!validation.success) {
      return NextResponse.json(
        { error: 'Validation failed', details: validation.error.errors },
        { status: 400 }
      )
    }

    const { query, workspaceId, channelId, userId, limit } = validation.data

    // Check workspace membership
    const member = await prisma.workspaceMember.findUnique({
      where: {
        userId_workspaceId: {
          userId: user.userId,
          workspaceId,
        },
      },
    })

    if (!member) {
      return NextResponse.json(
        { error: 'Not a member of this workspace' },
        { status: 403 }
      )
    }

    // Build search query
    const whereClause: any = {
      channel: {
        workspaceId,
      },
      content: {
        contains: query,
        mode: 'insensitive',
      },
      isDeleted: false,
    }

    if (channelId) {
      whereClause.channelId = channelId
    }

    if (userId) {
      whereClause.userId = userId
    }

    // Search messages
    const results = await prisma.message.findMany({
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
        channel: {
          select: {
            id: true,
            name: true,
          },
        },
      },
    })

    const formattedResults = results.map((msg) => ({
      id: msg.id,
      content: msg.content,
      createdAt: msg.createdAt.toISOString(),
      user: msg.user,
      channel: msg.channel,
    }))

    return NextResponse.json({
      results: formattedResults,
      count: results.length,
      query,
    })
  } catch (error: any) {
    if (error.message === 'Unauthorized') {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }
    console.error('Search error:', error)
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
}
