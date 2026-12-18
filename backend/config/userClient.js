const { createClient } = require('@supabase/supabase-js');

// Storage policies key off auth.uid(), so Storage calls must carry the caller's JWT.
function userClient(token) {
  return createClient(process.env.SUPABASE_URL, process.env.SUPABASE_ANON_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { headers: { Authorization: `Bearer ${token}` } },
  });
}

module.exports = userClient;
