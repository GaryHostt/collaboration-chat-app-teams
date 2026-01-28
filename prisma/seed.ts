import { PrismaClient } from '@prisma/client'
import bcrypt from 'bcrypt'

const prisma = new PrismaClient()

async function main() {
  console.log('Seeding database...')

  // Create users
  const hashedPassword = await bcrypt.hash('password123', 10)

  const user1 = await prisma.user.create({
    data: {
      email: 'alice@example.com',
      password: hashedPassword,
      name: 'Alice Johnson',
      status: 'OFFLINE',
    },
  })

  const user2 = await prisma.user.create({
    data: {
      email: 'bob@example.com',
      password: hashedPassword,
      name: 'Bob Smith',
      status: 'OFFLINE',
    },
  })

  const user3 = await prisma.user.create({
    data: {
      email: 'charlie@example.com',
      password: hashedPassword,
      name: 'Charlie Davis',
      status: 'OFFLINE',
    },
  })

  console.log('Created users:', { user1, user2, user3 })

  // Create workspace
  const workspace = await prisma.workspace.create({
    data: {
      name: 'Demo Workspace',
      slug: 'demo-workspace',
    },
  })

  console.log('Created workspace:', workspace)

  // Add users to workspace
  await prisma.workspaceMember.createMany({
    data: [
      { userId: user1.id, workspaceId: workspace.id, role: 'ADMIN' },
      { userId: user2.id, workspaceId: workspace.id, role: 'MEMBER' },
      { userId: user3.id, workspaceId: workspace.id, role: 'MEMBER' },
    ],
  })

  console.log('Added workspace members')

  // Create channels
  const generalChannel = await prisma.channel.create({
    data: {
      workspaceId: workspace.id,
      name: 'general',
      description: 'General discussion channel',
      isPrivate: false,
    },
  })

  const randomChannel = await prisma.channel.create({
    data: {
      workspaceId: workspace.id,
      name: 'random',
      description: 'Random stuff and fun',
      isPrivate: false,
    },
  })

  const privateChannel = await prisma.channel.create({
    data: {
      workspaceId: workspace.id,
      name: 'private-team',
      description: 'Private team discussions',
      isPrivate: true,
    },
  })

  console.log('Created channels:', { generalChannel, randomChannel, privateChannel })

  // Add users to private channel
  await prisma.channelMember.createMany({
    data: [
      { channelId: privateChannel.id, userId: user1.id },
      { channelId: privateChannel.id, userId: user2.id },
      { channelId: privateChannel.id, userId: user3.id },
    ],
  })

  // Create some messages
  const message1 = await prisma.message.create({
    data: {
      channelId: generalChannel.id,
      userId: user1.id,
      content: 'Welcome to the demo workspace! 👋',
      type: 'TEXT',
    },
  })

  const message2 = await prisma.message.create({
    data: {
      channelId: generalChannel.id,
      userId: user2.id,
      content: 'Thanks Alice! Excited to be here.',
      type: 'TEXT',
    },
  })

  // Create a threaded reply
  await prisma.message.create({
    data: {
      channelId: generalChannel.id,
      userId: user3.id,
      parentId: message1.id,
      content: 'This is a threaded reply!',
      type: 'TEXT',
    },
  })

  // Create a system message
  await prisma.message.create({
    data: {
      channelId: generalChannel.id,
      userId: user1.id,
      content: `${user3.name} joined the channel`,
      type: 'SYSTEM_EVENT',
    },
  })

  console.log('Created messages')

  // Create a reaction
  await prisma.reaction.create({
    data: {
      messageId: message1.id,
      userId: user2.id,
      emoji: '👍',
    },
  })

  await prisma.reaction.create({
    data: {
      messageId: message2.id,
      userId: user1.id,
      emoji: '❤️',
    },
  })

  console.log('Created reactions')

  // Create a DM conversation
  const conversation = await prisma.conversation.create({
    data: {
      workspaceId: workspace.id,
      isGroup: false,
    },
  })

  await prisma.conversationMember.createMany({
    data: [
      { conversationId: conversation.id, userId: user1.id },
      { conversationId: conversation.id, userId: user2.id },
    ],
  })

  await prisma.directMessage.create({
    data: {
      conversationId: conversation.id,
      userId: user1.id,
      content: 'Hey Bob, how are you?',
    },
  })

  await prisma.directMessage.create({
    data: {
      conversationId: conversation.id,
      userId: user2.id,
      content: "I'm doing great! How about you?",
    },
  })

  console.log('Created DM conversation')

  console.log('Seeding completed successfully!')
}

main()
  .catch((e) => {
    console.error('Error seeding database:', e)
    process.exit(1)
  })
  .finally(async () => {
    await prisma.$disconnect()
  })
