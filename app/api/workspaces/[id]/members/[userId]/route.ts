import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import prisma from '@/lib/prisma'
import { requireAuth } from '@/lib/auth'

const updateMemberRoleSchema = z.object({
  role: z.enum(['OWNER', 'ADMIN', 'MEMBER']),
})

// PATCH /api/workspaces/[id]/members/[userId] - Update member role
export async function PATCH(
  request: NextRequest,
  { params }: { params: { id: string; userId: string } }
) {
  try {
    const user = await requireAuth()
    const { id: workspaceId, userId: targetUserId } = params

    // Check if requesting user is owner or admin
    const requestingMember = await prisma.workspaceMember.findUnique({
      where: {
        userId_workspaceId: {
          userId: user.userId,
          workspaceId,
        },
      },
    })

    if (!requestingMember) {
      return NextResponse.json(
        { error: 'Not a member of this workspace' },
        { status: 403 }
      )
    }

    if (requestingMember.role !== 'OWNER' && requestingMember.role !== 'ADMIN') {
      return NextResponse.json(
        { error: 'Only workspace owners and admins can change member roles' },
        { status: 403 }
      )
    }

    // Get target member
    const targetMember = await prisma.workspaceMember.findUnique({
      where: {
        userId_workspaceId: {
          userId: targetUserId,
          workspaceId,
        },
      },
    })

    if (!targetMember) {
      return NextResponse.json(
        { error: 'Target user is not a member of this workspace' },
        { status: 404 }
      )
    }

    // Prevent changing own role
    if (user.userId === targetUserId) {
      return NextResponse.json(
        { error: 'You cannot change your own role' },
        { status: 400 }
      )
    }

    const body = await request.json()
    const validation = updateMemberRoleSchema.safeParse(body)

    if (!validation.success) {
      return NextResponse.json(
        { error: 'Validation failed', details: validation.error.errors },
        { status: 400 }
      )
    }

    const { role: newRole } = validation.data

    // Only OWNER can promote to OWNER or demote from OWNER
    if (newRole === 'OWNER' || targetMember.role === 'OWNER') {
      if (requestingMember.role !== 'OWNER') {
        return NextResponse.json(
          { error: 'Only workspace owners can change owner status' },
          { status: 403 }
        )
      }
    }

    // Update the member's role
    const updatedMember = await prisma.workspaceMember.update({
      where: {
        userId_workspaceId: {
          userId: targetUserId,
          workspaceId,
        },
      },
      data: {
        role: newRole,
      },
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

    return NextResponse.json({
      message: 'Member role updated successfully',
      member: {
        ...updatedMember.user,
        role: updatedMember.role,
      },
    })
  } catch (error: any) {
    if (error.message === 'Unauthorized') {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }
    console.error('Error updating member role:', error)
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
}
