/** @type {import('next').NextConfig} */
const nextConfig = {
  // Disable default Next.js server since we're using custom server
  images: {
    domains: ['localhost'],
  },
  // Allow custom server
  experimental: {
    serverActions: {
      bodySizeLimit: '10mb',
    },
  },
  webpack: (config, { isServer }) => {
    if (isServer) {
      // Externalize native Node.js modules
      config.externals = config.externals || []
      config.externals.push({
        'bcrypt': 'commonjs bcrypt',
        'sharp': 'commonjs sharp',
      })
    }
    
    // Ignore .map files that may cause issues
    config.ignoreWarnings = [
      { module: /node_modules/ }
    ]
    
    return config
  },
  // Optimize for custom server
  compress: false,
}

module.exports = nextConfig
