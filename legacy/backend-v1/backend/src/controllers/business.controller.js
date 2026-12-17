// src/controllers/business.controller.js
const { vendorsDB, supabase } = require('../config/supabase');
const logger = require('../utils/logger');

const BusinessController = {

  // GET /businesses/me
  async getMyBusiness(req, res, next) {
    try {
      return res.json(req.business);
    } catch (err) { next(err); }
  },

  // PUT /businesses/me
  async updateBusiness(req, res, next) {
    try {
      const allowed = ['business_name', 'address', 'phone', 'description',
                       'show_pricing_tab', 'pricing_info', 'google_maps_link'];
      const updates = {};
      allowed.forEach((k) => { if (req.body[k] !== undefined) updates[k] = req.body[k]; });

      const { data, error } = await vendorsDB()
        .from('businesses')
        .update(updates)
        .eq('id', req.business.id)
        .select()
        .single();

      if (error) throw error;
      logger.info(`Business ${req.business.id} updated`);
      return res.json(data);
    } catch (err) { next(err); }
  },

  // POST /businesses/me/logo
  async uploadLogo(req, res, next) {
    try {
      if (!req.file) return res.status(400).json({ error: 'No file uploaded' });

      const ext      = req.file.originalname.split('.').pop();
      const filename = `${req.business.id}/logo.${ext}`;

      // Upload to Supabase Storage
      const { error: uploadError } = await supabase.storage
        .from('business-logos')
        .upload(filename, req.file.buffer, {
          contentType: req.file.mimetype,
          upsert:      true,
        });

      if (uploadError) throw uploadError;

      const { data: { publicUrl } } = supabase.storage
        .from('business-logos')
        .getPublicUrl(filename);

      await vendorsDB()
        .from('businesses')
        .update({ logo_url: publicUrl })
        .eq('id', req.business.id);

      logger.info(`Logo uploaded for business ${req.business.id}`);
      return res.json({ logo_url: publicUrl });
    } catch (err) { next(err); }
  },

  // GET /businesses/:slug/public  (customer-facing)
  async getPublicProfile(req, res, next) {
    try {
      const { data, error } = await vendorsDB()
        .from('businesses')
        .select('id, business_name, address, phone, description, logo_url, avg_rating, total_reviews, show_pricing_tab, pricing_info, google_maps_link, profile_slug')
        .eq('profile_slug', req.params.slug)
        .eq('is_active', true)
        .single();

      if (error || !data) return res.status(404).json({ error: 'Business not found' });

      // Check if active (not restricted)
      if (data.subscription_status === 'restricted') {
        return res.status(402).json({ error: 'This business is currently unavailable for booking' });
      }

      return res.json(data);
    } catch (err) { next(err); }
  },
};

module.exports = BusinessController;


// ─────────────────────────────────────────────────────────────
// src/controllers/notification.controller.js
// ─────────────────────────────────────────────────────────────
const { vendorsDB: vDB } = require('../config/supabase');

const NotificationController = {

  async getMyNotifications(req, res, next) {
    try {
      const { data, error } = await vDB()
        .from('notifications')
        .select('*')
        .eq('business_id', req.business.id)
        .order('created_at', { ascending: false })
        .limit(50);
      if (error) throw error;
      return res.json({ notifications: data });
    } catch (err) { next(err); }
  },

  async markRead(req, res, next) {
    try {
      await vDB()
        .from('notifications')
        .update({ is_read: true })
        .eq('id', req.params.id)
        .eq('business_id', req.business.id);
      return res.json({ message: 'Marked as read' });
    } catch (err) { next(err); }
  },

  async markAllRead(req, res, next) {
    try {
      await vDB()
        .from('notifications')
        .update({ is_read: true })
        .eq('business_id', req.business.id)
        .eq('is_read', false);
      return res.json({ message: 'All notifications marked as read' });
    } catch (err) { next(err); }
  },

  async registerPushToken(req, res, next) {
    try {
      const { expo_token, device_type = 'mobile' } = req.body;
      await vDB()
        .from('push_tokens')
        .upsert(
          { business_id: req.business.id, expo_token, device_type },
          { onConflict: 'business_id,expo_token' }
        );
      return res.json({ message: 'Push token registered' });
    } catch (err) { next(err); }
  },
};

module.exports = { BusinessController, NotificationController };
