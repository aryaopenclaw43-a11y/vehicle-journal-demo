const headers = [
  { key: "Content-Security-Policy", value: [
    "default-src 'self'",
    "script-src 'self' 'unsafe-inline'",
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: blob:",
    "font-src 'self' data:",
    "connect-src 'self'",
    "worker-src 'self' blob:",
    "frame-src 'self'",
    "frame-ancestors 'self'",
    "base-uri 'self'",
    "form-action 'self'",
    "object-src 'none'",
  ].join("; ") },
  { key: "X-Frame-Options", value: "SAMEORIGIN" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "no-referrer" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(), payment=(), usb=()" },
];

export default {
  async headers() {
    return [{ source: "/:path*", headers }];
  },
  output: "standalone",
  reactCompiler: true,
  poweredByHeader: false,
  serverExternalPackages: ["pg"],
  experimental: {
    proxyClientMaxBodySize: "26mb",
    cpus: 1,
    webpackBuildWorker: false,
    webpackMemoryOptimizations: true,
  },
};
