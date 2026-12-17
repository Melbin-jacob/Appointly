// src/middleware/authenticate.js
const { supabase } = require('../config/supabase');
const AuthModel    = require('../models/auth.model');

const authenticate = async (req, res, next) => {
  try {
    const authHeader = req.headers.authorization;
    if (!authHeader?.startsWith('Bearer ')) {
      return res.status(401).json({ error: 'Missing or invalid Authorization header' });
    }

    const token = authHeader.split(' ')[1];

    // Verify JWT with Supabase
    const { data: { user }, error } = await supabase.auth.getUser(token);
    if (error || !user) return res.status(401).json({ error: 'Invalid or expired token' });

    // Attach user + business to request
    const business = await AuthModel.getBusinessByOwnerId(user.id);
    if (!business) return res.status(404).json({ error: 'Business profile not found' });

    req.user     = user;
    req.business = business;
    next();
  } catch (err) {
    return res.status(401).json({ error: 'Authentication failed' });
  }
};

module.exports = { authenticate };
