/* global __dirname */
const { Buffer } = require('node:buffer');
const { existsSync } = require('node:fs');
const path = require('node:path');
// Expo evaluates this on the build host, before embedding public variables.
module.exports = ({ config }) => {
  // What Firebase gives for the Android app, for the notices. EAS passes its path; a local build keeps it here, out of Git.
  const googleServicesFile = process.env.GOOGLE_SERVICES_JSON ?? path.join(__dirname, 'google-services.json');
  if (existsSync(googleServicesFile)) config = { ...config, android: { ...config.android, googleServicesFile } };
  const release = process.env.NHUR_RELEASE === 'production' || process.env.EAS_BUILD_PROFILE === 'production';
  const url = process.env.EXPO_PUBLIC_SUPABASE_URL?.trim();
  const key = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY?.trim();
  if (!release && !url && !key) return config;

  let endpoint;
  try {
    endpoint = new URL(url);
  } catch {
    throw new Error('Configura EXPO_PUBLIC_SUPABASE_URL antes de compilar.');
  }
  const host = endpoint.hostname.toLowerCase().replace(/\.$/, '');
  const local = host === 'localhost' || host.endsWith('.localhost') || host.startsWith('127.') || ['[::1]', '[::]', '0.0.0.0'].includes(host);
  const secure = endpoint.protocol === 'https:' || (!release && local && endpoint.protocol === 'http:');
  if (!secure || (release && local) || endpoint.username || endpoint.password || endpoint.search || endpoint.hash) {
    throw new Error('La URL de Supabase debe ser un endpoint seguro. Producción requiere HTTPS en un host remoto.');
  }
  let publicKey = /^sb_publishable_[a-zA-Z0-9_-]+$/.test(key ?? '');
  if (!publicKey && key?.split('.').length === 3) {
    try {
      const payload = JSON.parse(Buffer.from(key.split('.')[1], 'base64url').toString());
      publicKey = payload.role === 'anon';
    } catch {
      publicKey = false;
    }
  }
  if (!publicKey) throw new Error('EXPO_PUBLIC_SUPABASE_ANON_KEY requiere una clave publicable o una clave anon heredada.');
  if (release) {
    const productionOrigin = process.env.NHUR_PRODUCTION_SUPABASE_ORIGIN?.trim();
    if (endpoint.origin !== productionOrigin || endpoint.pathname !== '/') {
      throw new Error('Producción requiere el origen exacto del proyecto de Supabase en NHUR_PRODUCTION_SUPABASE_ORIGIN.');
    }
    const billingPlan = process.env.NHUR_PRODUCTION_SUPABASE_PLAN;
    if (billingPlan !== 'free' && billingPlan !== 'pro-with-spend-cap') {
      throw new Error('Declara el plan comprobado de producción en NHUR_PRODUCTION_SUPABASE_PLAN: free o pro-with-spend-cap.');
    }
    if ([
      process.env.EXPO_PUBLIC_ENABLE_REALTIME,
      process.env.EXPO_PUBLIC_ENABLE_ANALYTICS,
      process.env.EXPO_PUBLIC_ENABLE_CRASH_REPORTING,
    ].includes('true')) {
      throw new Error('La compilación de producción requiere Realtime, analítica y telemetría de fallos desactivados.');
    }
  }
  return config;
};
