// src/controllers/appointment.controller.js
const AppointmentModel  = require('../models/appointment.model');
const SlotModel         = require('../models/slot.model');
const NotificationService = require('../services/notification.service');
const EmailService      = require('../services/email.service');
const logger            = require('../utils/logger');

const AppointmentController = {

  // POST /appointments  (public — customer)
  async createAppointment(req, res, next) {
    try {
      const { business_id, slot_id, name, phone, email, note } = req.body;

      // 1. Verify slot is available
      const slot = await SlotModel.getSlotById(slot_id);
      if (!slot) return res.status(404).json({ error: 'Slot not found' });
      if (slot.is_booked || slot.is_blocked) {
        return res.status(409).json({ error: 'This time slot is no longer available' });
      }
      if (slot.business_id !== business_id) {
        return res.status(400).json({ error: 'Slot does not belong to this business' });
      }

      // 2. Upsert customer (by email)
      const customer = await AppointmentModel.upsertCustomer({ name, phone, email });

      // 3. Create appointment + mark slot booked (in transaction)
      const appointment = await AppointmentModel.createAppointment({
        business_id,
        customer_id: customer.id,
        slot_id,
        note: note || null,
      });

      // 4. Send push notification to vendor
      await NotificationService.notifyNewBooking(business_id, appointment, customer, slot);

      logger.info(`New appointment created: ${appointment.id} for business ${business_id}`);
      return res.status(201).json({
        message: 'Booking request submitted! The business will confirm shortly.',
        appointment_id: appointment.id,
      });
    } catch (err) {
      next(err);
    }
  },

  // GET /appointments  (vendor)
  async getMyAppointments(req, res, next) {
    try {
      const { status, date } = req.query;
      const appointments = await AppointmentModel.getAppointmentsByBusiness(
        req.business.id,
        { status, date }
      );
      return res.json({ appointments });
    } catch (err) {
      next(err);
    }
  },

  // GET /appointments/:id  (vendor)
  async getAppointment(req, res, next) {
    try {
      const appt = await AppointmentModel.getAppointmentById(req.params.id, req.business.id);
      if (!appt) return res.status(404).json({ error: 'Appointment not found' });
      return res.json({ appointment: appt });
    } catch (err) {
      next(err);
    }
  },

  // PATCH /appointments/:id/accept  (vendor)
  async acceptAppointment(req, res, next) {
    try {
      const { owner_note } = req.body;
      const appt = await AppointmentModel.getAppointmentById(req.params.id, req.business.id);
      if (!appt) return res.status(404).json({ error: 'Appointment not found' });
      if (appt.status !== 'pending') {
        return res.status(409).json({ error: `Appointment is already ${appt.status}` });
      }

      await AppointmentModel.updateStatus(appt.id, 'accepted', owner_note);

      // Send confirmation email to customer
      await EmailService.sendBookingConfirmation({
        customerEmail: appt.customer.email,
        customerName:  appt.customer.name,
        businessName:  req.business.business_name,
        slotDatetime:  appt.slot.slot_datetime,
        ownerNote:     owner_note,
      });

      logger.info(`Appointment ${appt.id} accepted`);
      return res.json({ message: 'Appointment accepted. Confirmation email sent to customer.' });
    } catch (err) {
      next(err);
    }
  },

  // PATCH /appointments/:id/decline  (vendor)
  async declineAppointment(req, res, next) {
    try {
      const { owner_note } = req.body;
      const appt = await AppointmentModel.getAppointmentById(req.params.id, req.business.id);
      if (!appt) return res.status(404).json({ error: 'Appointment not found' });
      if (appt.status !== 'pending') {
        return res.status(409).json({ error: `Appointment is already ${appt.status}` });
      }

      await AppointmentModel.updateStatus(appt.id, 'declined', owner_note);

      // Free up the slot
      await SlotModel.setBooked(appt.slot_id, false);

      // Notify customer via email
      await EmailService.sendBookingDeclined({
        customerEmail: appt.customer.email,
        customerName:  appt.customer.name,
        businessName:  req.business.business_name,
        slotDatetime:  appt.slot.slot_datetime,
        ownerNote:     owner_note,
      });

      logger.info(`Appointment ${appt.id} declined`);
      return res.json({ message: 'Appointment declined.' });
    } catch (err) {
      next(err);
    }
  },
};

module.exports = AppointmentController;
