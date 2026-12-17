// src/models/appointment.model.js
const { customersDB, vendorsDB, supabase } = require('../config/supabase');

const AppointmentModel = {

  // Upsert customer by email
  async upsertCustomer({ name, phone, email }) {
    // Try to find existing
    const { data: existing } = await customersDB()
      .from('customers')
      .select('*')
      .eq('email', email)
      .maybeSingle();

    if (existing) {
      // Update name/phone in case they changed
      const { data } = await customersDB()
        .from('customers')
        .update({ name, phone })
        .eq('id', existing.id)
        .select()
        .single();
      return data;
    }

    // Create new
    const { data, error } = await customersDB()
      .from('customers')
      .insert({ name, phone, email })
      .select()
      .single();
    if (error) throw error;
    return data;
  },

  // Create appointment + mark slot booked atomically
  async createAppointment({ business_id, customer_id, slot_id, note }) {
    // Mark slot as booked
    const { error: slotError } = await vendorsDB()
      .from('time_slots')
      .update({ is_booked: true })
      .eq('id', slot_id)
      .eq('is_booked', false) // optimistic lock — fail if already booked
      .eq('is_blocked', false);

    if (slotError) throw new Error('Slot is no longer available');

    // Create appointment
    const { data, error } = await customersDB()
      .from('appointments')
      .insert({ business_id, customer_id, slot_id, note, status: 'pending' })
      .select()
      .single();

    if (error) {
      // Rollback slot
      await vendorsDB().from('time_slots').update({ is_booked: false }).eq('id', slot_id);
      throw error;
    }

    return data;
  },

  // Get appointments for a business (with customer + slot joined in app layer)
  async getAppointmentsByBusiness(businessId, { status, date } = {}) {
    let query = customersDB()
      .from('appointments')
      .select('*')
      .eq('business_id', businessId)
      .order('created_at', { ascending: false });

    if (status) query = query.eq('status', status);

    const { data: appointments, error } = await query;
    if (error) throw error;

    // Enrich with customer and slot data
    return Promise.all(appointments.map((appt) => enrichAppointment(appt)));
  },

  async getAppointmentById(id, businessId) {
    const { data, error } = await customersDB()
      .from('appointments')
      .select('*')
      .eq('id', id)
      .eq('business_id', businessId)
      .single();
    if (error || !data) return null;
    return enrichAppointment(data);
  },

  async updateStatus(id, status, ownerNote) {
    const update = { status };
    if (ownerNote !== undefined) update.owner_note = ownerNote;

    const { error } = await customersDB()
      .from('appointments')
      .update(update)
      .eq('id', id);
    if (error) throw error;
  },
};

// Fetch customer and slot for an appointment
async function enrichAppointment(appt) {
  const [{ data: customer }, { data: slot }] = await Promise.all([
    customersDB().from('customers').select('*').eq('id', appt.customer_id).single(),
    vendorsDB().from('time_slots').select('*').eq('id', appt.slot_id).single(),
  ]);
  return { ...appt, customer, slot };
}

module.exports = AppointmentModel;
