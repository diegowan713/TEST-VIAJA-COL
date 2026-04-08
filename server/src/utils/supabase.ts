// ============================================================
// Supabase Client Configuration
// ============================================================

import { createClient } from '@supabase/supabase-js';

const supabaseUrl = process.env.SUPABASE_URL!;
const supabaseAnonKey = process.env.SUPABASE_ANON_KEY!;
const supabaseServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY!;

// Cliente público (respeta RLS)
export const supabase = createClient(supabaseUrl, supabaseAnonKey);

// Cliente con service role (bypassa RLS) — solo para operaciones del sistema
export const supabaseAdmin = createClient(supabaseUrl, supabaseServiceKey);

// Cliente autenticado con token del usuario
export function getAuthenticatedClient(accessToken: string) {
  return createClient(supabaseUrl, supabaseAnonKey, {
    global: {
      headers: { Authorization: `Bearer ${accessToken}` },
    },
  });
}
