import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import prisma from '@/lib/prisma'
import { requireAuth } from '@/lib/auth'

const updateChannelSchema = z.object({
  name: z.string().min(1, 'Channel name is required').max(50, 'Channel name too long'),
  description: z.string().optional(),
})

// PATCH /api/channels/[id] - Update channel (name, description)
export async function PATCH(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const user = await requireAuth()
    const { id: channelId } = params

    // Get the channel and its workspace
    const channel = await prisma.channel.findUnique({
      where: { id: channelId },
      select: {
        workspaceId: true,
        name: true,
      },
    })

    if (!channel) {
      return NextResponse.json({ error: 'Channel not found' }, { status: 404 })
    }

    // Check if user is admin or owner of the workspace
    const member = await prisma.workspaceMember.findUnique({
      where: {
        userId_workspaceId: {
          userId: user.userId,
          workspaceId: channel.workspaceId,
        },
      },
    })

    if (!member || (member.role !== 'OWNER' && member.role !== 'ADMIN')) {
      return NextResponse.json(
        { error: 'Insufficient permissions to rename channel' },
        { status: 403 }
      )
    }

    const body = await request.json()
    const validation = updateChannelSchema.safeParse(body)

    if (!validation.success) {
      return NextResponse.json(
        { error: 'Validation failed', details: validation.error.errors },
        { status: 400 }
      )
    }

    const { name, description } = validation.data

    const updatedChannel = await prisma.channel.update({
      where: { id: channelId },
      data: {
        name,
        ...(description !== undefined && { description }),
      },
    })

    return NextResponse.json({ channel: updatedChannel })
  } catch (error: any) {
    if (error.message === 'Unauthorized') {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }
    console.error('Error updating channel:', error)
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
}
