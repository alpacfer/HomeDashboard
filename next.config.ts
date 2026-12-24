import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  // This checkout and nothing above it. A worktree sits inside the main folder,
  // and Next.js takes the outermost lockfile it can find for the project root,
  // so a worktree's dev server resolved and watched every other checkout too.
  turbopack: { root: import.meta.dirname },
};

export default nextConfig;
