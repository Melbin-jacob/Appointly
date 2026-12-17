// src/controllers/auth.controller.js
const AuthModel  = require('../models/auth.model');
const { supabase } = require('../config/supabase');
const logger     = require('../utils/logger');
const { generateSlug } = require('../utils/slugify');

const AuthController = {

  // POST /auth/register
  async register(req, res, next) {
    try {
      const { username, email, password, business_name, address, phone } = req.body;

      // 1. Check username not taken
      const taken = await AuthModel.isUsernameTaken(username);
      if (taken) return res.status(409).json({ error: 'Username already taken' });

      // 2. Register with Supabase Auth
      const { data: authData, error: authError } = await supabase.auth.admin.createUser({
        email,
        password,
        email_confirm: true,
      });
      if (authError) throw authError;

      // 3. Create business profile
      const slug = await generateSlug(business_name);
      await AuthModel.createBusinessProfile({
        owner_id: authData.user.id,
        username,
        email,
        business_name,
        address,
        phone: phone || null,
        profile_slug: slug,
      });

      logger.info(`New vendor registered: ${username}`);
      return res.status(201).json({
        message: 'Account created. Your 30-day free trial has started.',
        slug,
      });
    } catch (err) {
      next(err);
    }
  },

  // POST /auth/login
  async login(req, res, next) {
    try {
      const { email, password } = req.body;

      const { data, error } = await supabase.auth.signInWithPassword({ email, password });
      if (error) return res.status(401).json({ error: 'Invalid credentials' });

      const business = await AuthModel.getBusinessByOwnerId(data.user.id);
      if (!business) return res.status(404).json({ error: 'Business profile not found' });

      return res.json({
        access_token:  data.session.access_token,
        refresh_token: data.session.refresh_token,
        expires_at:    data.session.expires_at,
        business: {
          id:                  business.id,
          business_name:       business.business_name,
          username:            business.username,
          profile_slug:        business.profile_slug,
          subscription_status: business.subscription_status,
          trial_ends_at:       business.trial_ends_at,
          logo_url:            business.logo_url,
        },
      });
    } catch (err) {
      next(err);
    }
  },

  // POST /auth/logout
  async logout(req, res, next) {
    try {
      await supabase.auth.admin.signOut(req.user.id);
      return res.json({ message: 'Logged out' });
    } catch (err) {
      next(err);
    }
  },

  // POST /auth/refresh
  async refreshToken(req, res, next) {
    try {
      const { refresh_token } = req.body;
      if (!refresh_token) return res.status(400).json({ error: 'refresh_token required' });

      const { data, error } = await supabase.auth.refreshSession({ refresh_token });
      if (error) return res.status(401).json({ error: 'Invalid refresh token' });

      return res.json({
        access_token:  data.session.access_token,
        refresh_token: data.session.refresh_token,
        expires_at:    data.session.expires_at,
      });
    } catch (err) {
      next(err);
    }
  },

  // POST /auth/forgot-password
  async forgotPassword(req, res, next) {
    try {
      const { email } = req.body;
      await supabase.auth.resetPasswordForEmail(email, {
        redirectTo: `${process.env.WEB_BASE_URL}/reset-password`,
      });
      // Always return success (don't reveal if email exists)
      return res.json({ message: 'If that email exists, a reset link has been sent.' });
    } catch (err) {
      next(err);
    }
  },

  // POST /auth/reset-password
  async resetPassword(req, res, next) {
    try {
      const { token, password } = req.body;
      const { error } = await supabase.auth.updateUser({ password });
      if (error) return res.status(400).json({ error: 'Password reset failed' });
      return res.json({ message: 'Password updated successfully' });
    } catch (err) {
      next(err);
    }
  },
};

module.exports = AuthController;
