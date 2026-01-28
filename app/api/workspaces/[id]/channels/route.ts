import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import prisma from '@/lib/prisma'
import { requireAuth } from '@/lib/auth'

const createChannelSchema = z.object({
  name: z.string().min(1, 'Channel name is required').max(50),
  description: z.string().optional(),
  isPrivate: z.boolean().default(false),
})

// GET /api/workspaces/[id]/channels - Get all channels in a workspace
export async function GET(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const user = await requireAuth()
    const { id: workspaceId } = params

    // Check if user is a member of the workspace
    const membership = await prisma.workspaceMember.findUnique({
      where: {
        userId_workspaceId: {
          userId: user.userId,
          workspaceId,
        },
      },
    })

    if (!membership) {
      return NextResponse.json({ error: 'Not a member of this workspace' }, { status: 403 })
    }

    // Get all channels the user has access to
    const channels = await prisma.channel.findMany({
      where: {
        workspaceId,
        OR: [
          { isPrivate: false },
          {
            isPrivate: true,
            members: {
              some: {
                userId: user.userId,
              },
            },
          },
        ],
      },
      include: {
        _count: {
          select: {
            members: true,
            messages: true,
          },
        },
      },
      orderBy: {
        createdAt: 'asc',
      },
    })

    return NextResponse.json({ channels })
  } catch (error: any) {
    if (error.message === 'Unauthorized') {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }
    console.error('Error fetching channels:', error)
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
}

// POST /api/workspaces/[id]/channels - Create a new channel
export async function POST(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const user = await requireAuth()
    const { id: workspaceId } = params

    // Check if user is a member of the workspace
    const membership = await prisma.workspaceMember.findUnique({
      where: {
        userId_workspaceId: {
          userId: user.userId,
          workspaceId,
        },
      },
    })

    if (!membership) {
      return NextResponse.json({ error: 'Not a member of this workspace' }, { status: 403 })
    }

    // Only OWNER and ADMIN can create channels
    if (membership.role === 'MEMBER') {
      return NextResponse.json(
        { error: 'Only workspace owners and admins can create channels' },
        { status: 403 }
      )
    }

    const body = await request.json()
    const validation = createChannelSchema.safeParse(body)

    if (!validation.success) {
      return NextResponse.json(
        { error: 'Validation failed', details: validation.error.errors },
        { status: 400 }
      )
    }

    const { name, description, isPrivate } = validation.data

    // Check if channel name already exists in workspace
    const existingChannel = await prisma.channel.findFirst({
      where: {
        workspaceId,
        name: name.toLowerCase(),
      },
    })

    if (existingChannel) {
      return NextResponse.json(
        { error: 'A channel with this name already exists' },
        { status: 409 }
      )
    }

    // Create the channel
    const channel = await prisma.channel.create({
      data: {
        name: name.toLowerCase(),
        description,
        isPrivate,
        workspaceId,
        members: {
          create: {
            userId: user.userId, // Creator is automatically added
          },
        },
      },
      include: {
        _count: {
          select: {
            members: true,
            messages: true,
          },
        },
      },
    })

    // If it's a public channel, add all workspace members
    if (!isPrivate) {
      const allMembers = await prisma.workspaceMember.findMany({
        where: { workspaceId },
        select: { userId: true },
      })

      await prisma.channelMember.createMany({
        data: allMembers
          .filter((m) => m.userId !== user.userId) // Don't add creator again
          .map((m) => ({
            channelId: channel.id,
            userId: m.userId,
          })),
        skipDuplicates: true,
      })
    }

    return NextResponse.json({ channel }, { status: 201 })
  } catch (error: any) {
    if (error.message === 'Unauthorized') {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }
    console.error('Error creating channel:', error)
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
}
