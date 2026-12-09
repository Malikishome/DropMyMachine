const { createClient } = require('@supabase/supabase-js');

// signInWithPassword and signUp keep the session on the client that ran them, so each
// call gets its own client and the shared one in db.js never holds a user.
function createAuthClient() {
  return createClient(process.env.SUPABASE_URL, process.env.SUPABASE_ANON_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

module.exports = createAuthClient;
