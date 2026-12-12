const express = require('express');
const router = express.Router();
const supabase = require('../config/db');
const createAuthClient = require('../config/authClient');
const { isAuthRejection, AUTH_UNAVAILABLE_MESSAGE } = require('../utils/authErrors');

const VALID_ROLES = ['operator', 'location_owner'];


router.post('/login', async (req, res) => {
  const { email, password } = req.body;

  try {
    const { data, error } = await createAuthClient().auth.signInWithPassword({
      email,
      password,
    });

    if (error) {
      if (isAuthRejection(error)) {
        return res.status(401).json({ message: 'Invalid credentials' });
      }
      console.error(error);
      return res.status(503).json({ message: AUTH_UNAVAILABLE_MESSAGE });
    }

    res.json({ user: data.user, session: data.session });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Internal server error' });
  }
});

router.post('/signup', async (req, res) => {
  const { email, password, role, full_name } = req.body;

  if (!email || !password || !full_name) {
    return res.status(400).json({ message: 'Email, password, and full name are required' });
  }

  if (!VALID_ROLES.includes(role)) {
    return res.status(400).json({ message: 'Invalid role' });
  }

  try {
    const { data, error } = await createAuthClient().auth.signUp({
      email,
      password,
    })

    if (error) {
      return res.status(400).json({ message: error.message });
    }

    // This will save roles and the full names to the profiles table
    const  { error: profileError } = await supabase.from('profiles').insert({
      id: data.user.id,
      role,
      full_name,
    });

    if (profileError) {
      return res.status(400).json({ message: profileError.message });
    }

    res.json({ user: data.user, session: data.session });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Internal server error' });
  }
});

module.exports = router;