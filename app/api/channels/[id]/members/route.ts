import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import prisma from '@/lib/prisma'
import { requireAuth } from '@/lib/auth'

const manageMemberSchema = z.object({
  userId: z.string(),
  action: z.enum(['add', 'remove']),
})

// GET /api/channels/[id]/members - Get all members of a channel
export async function GET(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const user = await requireAuth()
    const { id: channelId } = params

    // Check if user has access to this channel
    const channel = await prisma.channel.findUnique({
      where: { id: channelId },
      include: {
        members: {
          where: { userId: user.userId },
        },
      },
    })

    if (!channel) {
      return NextResponse.json({ error: 'Channel not found' }, { status: 404 })
    }

    if (channel.isPrivate && channel.members.length === 0) {
      return NextResponse.json({ error: 'Access denied' }, { status: 403 })
    }

    // Get all members
    const members = await prisma.channelMember.findMany({
      where: { channelId },
      include: {
        user: {
          select: {
            id: true,
            name: true,
            email: true,
            avatarUrl: true,
            status: true,
          },
        },
      },
    })

    return NextResponse.json({ members: members.map((m) => m.user) })
  } catch (error: any) {
    if (error.message === 'Unauthorized') {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }
    console.error('Error fetching channel members:', error)
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
}

// POST /api/channels/[id]/members - Add or remove members
export async function POST(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const user = await requireAuth()
    const { id: channelId } = params

    const body = await request.json()
    const validation = manageMemberSchema.safeParse(body)

    if (!validation.success) {
      return NextResponse.json(
        { error: 'Validation failed', details: validation.error.errors },
        { status: 400 }
      )
    }

    const { userId: targetUserId, action } = validation.data

    // Get channel with workspace info
    const channel = await prisma.channel.findUnique({
      where: { id: channelId },
      include: {
        workspace: {
          include: {
            members: {
              where: { userId: user.userId },
            },
          },
        },
      },
    })

    if (!channel) {
      return NextResponse.json({ error: 'Channel not found' }, { status: 404 })
    }

    // Check if user is workspace admin/owner or channel member (for private channels)
    const workspaceMembership = channel.workspace.members[0]
    
    if (!workspaceMembership) {
      return NextResponse.json({ error: 'Not a member of this workspace' }, { status: 403 })
    }

    const canManageMembers = workspaceMembership.role === 'OWNER' || workspaceMembership.role === 'ADMIN'

    if (!canManageMembers && channel.isPrivate) {
      // For private channels, check if user is a member
      const channelMembership = await prisma.channelMember.findUnique({
        where: {
          channelId_userId: {
            channelId,
            userId: user.userId,
          },
        },
      })

      if (!channelMembership) {
        return NextResponse.json(
          { error: 'Only workspace admins or channel members can manage private channel members' },
          { status: 403 }
        )
      }
    }

    // Check if target user is in the workspace
    const targetWorkspaceMembership = await prisma.workspaceMember.findUnique({
      where: {
        userId_workspaceId: {
          userId: targetUserId,
          workspaceId: channel.workspaceId,
        },
      },
    })

    if (!targetWorkspaceMembership) {
      return NextResponse.json(
        { error: 'User is not a member of this workspace' },
        { status: 400 }
      )
    }

    if (action === 'add') {
      // Add user to channel
      const existingMember = await prisma.channelMember.findUnique({
        where: {
          channelId_userId: {
            channelId,
            userId: targetUserId,
          },
        },
      })

      if (existingMember) {
        return NextResponse.json({ error: 'User is already a member' }, { status: 409 })
      }

      await prisma.channelMember.create({
        data: {
          channelId,
          userId: targetUserId,
        },
      })

      return NextResponse.json({ message: 'Member added successfully' })
    } else {
      // Remove user from channel
      const existingMember = await prisma.channelMember.findUnique({
        where: {
          channelId_userId: {
            channelId,
            userId: targetUserId,
          },
        },
      })

      if (!existingMember) {
        return NextResponse.json({ error: 'User is not a member' }, { status: 404 })
      }

      await prisma.channelMember.delete({
        where: {
          channelId_userId: {
            channelId,
            userId: targetUserId,
          },
        },
      })

      return NextResponse.json({ message: 'Member removed successfully' })
    }
  } catch (error: any) {
    if (error.message === 'Unauthorized') {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }
    console.error('Error managing channel members:', error)
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
}
