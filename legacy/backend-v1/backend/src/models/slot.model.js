// src/models/slot.model.js
const { vendorsDB } = require('../config/supabase');
const { format, parseISO, startOfDay, endOfDay } = require('date-fns');

const SlotModel = {

  async getSlotById(id) {
    const { data, error } = await vendorsDB()
      .from('time_slots')
      .select('*')
      .eq('id', id)
      .single();
    if (error) return null;
    return data;
  },

  async getMySlots(businessId) {
    const { data, error } = await vendorsDB()
      .from('time_slots')
      .select('*')
      .eq('business_id', businessId)
      .gte('slot_datetime', new Date().toISOString())
      .order('slot_datetime', { ascending: true });
    if (error) throw error;
    return data;
  },

  async getAvailableSlots(businessId, date) {
    let query = vendorsDB()
      .from('time_slots')
      .select('id, slot_datetime, duration_mins')
      .eq('business_id', businessId)
      .eq('is_booked',  false)
      .eq('is_blocked', false)
      .gte('slot_datetime', new Date().toISOString())
      .order('slot_datetime', { ascending: true });

    if (date) {
      const day = new Date(date + 'T00:00:00Z');
      query = query
        .gte('slot_datetime', startOfDay(day).toISOString())
        .lte('slot_datetime', endOfDay(day).toISOString());
    }

    const { data, error } = await query;
    if (error) throw error;
    return data;
  },

  async createSlots(businessId, slots) {
    const rows = slots.map(({ slot_datetime, duration_mins = 30 }) => ({
      business_id: businessId,
      slot_datetime,
      duration_mins,
    }));

    const { data, error } = await vendorsDB()
      .from('time_slots')
      .insert(rows)
      .select();
    if (error) throw error;
    return data;
  },

  async deleteSlot(id, businessId) {
    const { error } = await vendorsDB()
      .from('time_slots')
      .delete()
      .eq('id', id)
      .eq('business_id', businessId)
      .eq('is_booked', false); // can't delete booked slots
    if (error) throw error;
  },

  async toggleBlock(id, businessId) {
    const { data: slot } = await vendorsDB()
      .from('time_slots')
      .select('is_blocked')
      .eq('id', id)
      .eq('business_id', businessId)
      .single();

    if (!slot) throw new Error('Slot not found');

    const { data, error } = await vendorsDB()
      .from('time_slots')
      .update({ is_blocked: !slot.is_blocked })
      .eq('id', id)
      .select()
      .single();
    if (error) throw error;
    return data;
  },

  async setBooked(id, booked) {
    await vendorsDB()
      .from('time_slots')
      .update({ is_booked: booked })
      .eq('id', id);
  },
};

module.exports = SlotModel;
