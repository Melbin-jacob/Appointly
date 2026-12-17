// src/config/supabase.js
// Service-role client — backend use only, never expose to frontend
const { createClient } = require('@supabase/supabase-js');

const supabase = createClient(
  process.env.SUPABASE_URL,
  process.env.SUPABASE_SERVICE_ROLE_KEY,
  {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
    },
    db: { schema: 'public' },
  }
);

// Helpers for schema-specific queries
const vendorsDB   = () => supabase.schema('vendors');
const customersDB = () => supabase.schema('customers');

module.exports = { supabase, vendorsDB, customersDB };
