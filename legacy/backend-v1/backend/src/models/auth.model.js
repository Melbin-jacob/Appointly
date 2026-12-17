// src/models/auth.model.js
const { vendorsDB } = require('../config/supabase');

const AuthModel = {
  async isUsernameTaken(username) {
    const { data } = await vendorsDB()
      .from('businesses')
      .select('id')
      .eq('username', username)
      .maybeSingle();
    return !!data;
  },

  async createBusinessProfile({ owner_id, username, email, business_name, address, phone, profile_slug }) {
    const { data, error } = await vendorsDB()
      .from('businesses')
      .insert({ owner_id, username, email, business_name, address, phone, profile_slug })
      .select()
      .single();
    if (error) throw error;
    return data;
  },

  async getBusinessByOwnerId(ownerId) {
    const { data, error } = await vendorsDB()
      .from('businesses')
      .select('*')
      .eq('owner_id', ownerId)
      .single();
    if (error) return null;
    return data;
  },
};

module.exports = AuthModel;
