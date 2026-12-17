// src/controllers/slot.controller.js
const SlotModel = require('../models/slot.model');
const logger    = require('../utils/logger');

const SlotController = {

  async getMySlots(req, res, next) {
    try {
      const slots = await SlotModel.getMySlots(req.business.id);
      return res.json({ slots });
    } catch (err) { next(err); }
  },

  // Public — available slots for booking page
  async getAvailableSlots(req, res, next) {
    try {
      const slots = await SlotModel.getAvailableSlots(req.params.businessId, req.query.date);
      return res.json({ slots });
    } catch (err) { next(err); }
  },

  async createSlots(req, res, next) {
    try {
      const { slots } = req.body;
      const created = await SlotModel.createSlots(req.business.id, slots);
      logger.info(`${created.length} slots created for business ${req.business.id}`);
      return res.status(201).json({ slots: created });
    } catch (err) { next(err); }
  },

  async deleteSlot(req, res, next) {
    try {
      await SlotModel.deleteSlot(req.params.id, req.business.id);
      return res.json({ message: 'Slot deleted' });
    } catch (err) { next(err); }
  },

  async toggleBlock(req, res, next) {
    try {
      const slot = await SlotModel.toggleBlock(req.params.id, req.business.id);
      return res.json({ slot });
    } catch (err) { next(err); }
  },
};

module.exports = SlotController;
