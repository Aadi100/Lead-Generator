/** @type {import('next').NextConfig} */
const nextConfig = {
  // Old links keep working: Deals now lives inside Pipeline, Activity inside Reports.
  async redirects() {
    return [
      { source: '/deals', destination: '/pipeline?view=deals', permanent: true },
      { source: '/activity', destination: '/analytics?tab=activity', permanent: true },
    ];
  },
};

export default nextConfig;
