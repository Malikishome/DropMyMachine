const supabase = require('../config/db');
const { isAuthRejection } = require('../utils/authErrors');
const { bearerToken } = require('../utils/bearerToken');

const authMiddleware = async (req, res, next) => {
  const authHeader = req.headers.authorization;

  if (!authHeader) {
    return res.status(401).json({ message: 'Authorization header missing' });
  }

  const token = bearerToken(authHeader);

  if (!token) {
    return res.status(401).json({ message: 'Invalid token' });
  }

  try {
    const { data: { user }, error } = await supabase.auth.getUser(token);

    if (error) {
      if (isAuthRejection(error)) {
        return res.status(401).json({ message: 'Invalid token' });
      }
      console.error(error);
      return res.status(503).json({ message: 'Authentication service unavailable. Please try again.' });
    }

    const { data: profile, error: profileError } = await supabase
      .from('profiles')
      .select('role')
      .eq('id', user.id)
      .single();

    if (profileError && profileError.code !== 'PGRST116') {
      console.error(profileError);
      return res.status(500).json({ message: 'Internal server error' });
    }

    if (!profile) {
      return res.status(401).json({ message: 'Invalid token' });
    }

    req.user = { ...user, role: profile.role };
    next();
  } catch (error) {
    console.error(error);
    return res.status(500).json({ message: 'Internal server error' });
  }
};

module.exports = authMiddleware;