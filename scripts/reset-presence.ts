import prisma from '../lib/prisma'

async function resetPresence() {
  console.log('Resetting user presence...')
  
  try {
    const result = await prisma.user.updateMany({
      data: {
        status: 'OFFLINE',
        lastSeen: new Date(),
      },
    })
    
    console.log(`Reset ${result.count} users to OFFLINE status`)
  } catch (error) {
    console.error('Error resetting presence:', error)
    // Don't exit with error - allow server to start anyway
  }
}

resetPresence()
  .then(() => {
    console.log('Presence reset completed')
    process.exit(0)
  })
  .catch((error) => {
    console.error('Fatal error:', error)
    process.exit(1)
  })
