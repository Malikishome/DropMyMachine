const express = require('express');
const router = express.Router();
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
    // The profiles row is created by the on_auth_user_created trigger (migration 009)
    const { data, error } = await createAuthClient().auth.signUp({
      email,
      password,
      options: { data: { role, full_name } },
    });

    if (error) {
      return res.status(400).json({ message: error.message });
    }

    res.json({ user: data.user, session: data.session });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Internal server error' });
  }
});

module.exports = router;