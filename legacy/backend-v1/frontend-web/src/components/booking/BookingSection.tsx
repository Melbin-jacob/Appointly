'use client';
// src/components/booking/BookingSection.tsx
import { useState, useEffect } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { motion, AnimatePresence } from 'framer-motion';
import { format, parseISO, addDays, startOfDay, isSameDay, isToday } from 'date-fns';
import { ChevronLeft, ChevronRight, Calendar, User, Phone, Mail, FileText, CheckCircle, Loader2 } from 'lucide-react';
import { getAvailableSlots, createAppointment } from '@/lib/api';
import { useRouter } from 'next/navigation';

const bookingSchema = z.object({
  name:  z.string().min(2, 'Name is required'),
  phone: z.string().min(7, 'Valid phone number required'),
  email: z.string().email('Valid email required'),
  note:  z.string().max(500).optional(),
});
type BookingForm = z.infer<typeof bookingSchema>;

interface Slot {
  id:            string;
  slot_datetime: string;
  duration_mins: number;
}

interface Props {
  business: { id: string; business_name: string; profile_slug: string };
}

// ── Date strip ────────────────────────────────────────────────
function DateStrip({ selected, onSelect }: { selected: Date; onSelect: (d: Date) => void }) {
  const [offset, setOffset] = useState(0);
  const days = Array.from({ length: 7 }, (_, i) => addDays(startOfDay(new Date()), offset * 7 + i));

  return (
    <div className="mb-8">
      <div className="flex items-center justify-between mb-3">
        <h3 className="font-display text-xl font-semibold text-ink">Pick a date</h3>
        <div className="flex gap-1">
          <button
            onClick={() => setOffset(Math.max(0, offset - 1))}
            disabled={offset === 0}
            className="p-1.5 rounded-lg hover:bg-parchment disabled:opacity-30 transition-colors"
          >
            <ChevronLeft size={16} />
          </button>
          <button
            onClick={() => setOffset(offset + 1)}
            className="p-1.5 rounded-lg hover:bg-parchment transition-colors"
          >
            <ChevronRight size={16} />
          </button>
        </div>
      </div>
      <div className="grid grid-cols-7 gap-1.5">
        {days.map((day) => {
          const isSelected = isSameDay(day, selected);
          const today      = isToday(day);
          return (
            <button
              key={day.toISOString()}
              onClick={() => onSelect(day)}
              className={`
                flex flex-col items-center py-3 px-1 rounded-xl transition-all duration-200 text-center
                ${isSelected
                  ? 'bg-ink text-canvas shadow-luxury scale-105'
                  : 'bg-white border border-parchment hover:border-gold/40 hover:bg-gold/5 text-ink'}
              `}
            >
              <span className={`text-[10px] uppercase tracking-wider mb-1 font-mono
                ${isSelected ? 'text-gold' : today ? 'text-gold' : 'text-mist'}`}>
                {format(day, 'EEE')}
              </span>
              <span className="text-sm font-body font-semibold">{format(day, 'd')}</span>
              <span className={`text-[10px] font-mono ${isSelected ? 'text-canvas/60' : 'text-mist/60'}`}>
                {format(day, 'MMM')}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

// ── Slot grid ─────────────────────────────────────────────────
function SlotPicker({
  slots, selected, onSelect, loading,
}: {
  slots: Slot[]; selected: Slot | null; onSelect: (s: Slot) => void; loading: boolean;
}) {
  if (loading) return (
    <div className="flex items-center justify-center py-12">
      <Loader2 className="w-6 h-6 text-gold animate-spin" />
    </div>
  );

  if (slots.length === 0) return (
    <div className="text-center py-12 border-2 border-dashed border-parchment rounded-2xl">
      <Calendar className="w-10 h-10 text-mist/40 mx-auto mb-2" />
      <p className="font-body text-mist font-medium">No available slots on this day</p>
      <p className="font-body text-mist/60 text-sm mt-1">Try selecting a different date</p>
    </div>
  );

  return (
    <div>
      <h3 className="font-display text-xl font-semibold text-ink mb-3">Choose a time</h3>
      <div className="slot-grid">
        {slots.map((slot) => {
          const isSelected = selected?.id === slot.id;
          return (
            <motion.button
              key={slot.id}
              onClick={() => onSelect(slot)}
              whileHover={{ scale: 1.03 }}
              whileTap={{ scale: 0.97 }}
              className={`
                py-3 px-2 rounded-xl text-sm font-body font-medium transition-all duration-200 text-center
                ${isSelected
                  ? 'bg-gold text-ink shadow-gold animate-pulse-gold'
                  : 'bg-white border border-parchment hover:border-gold/50 hover:bg-gold/5 text-ink'}
              `}
            >
              {format(parseISO(slot.slot_datetime), 'h:mm a')}
              <div className={`text-[10px] mt-0.5 font-mono ${isSelected ? 'text-ink/60' : 'text-mist/60'}`}>
                {slot.duration_mins}m
              </div>
            </motion.button>
          );
        })}
      </div>
    </div>
  );
}

// ── Main Component ────────────────────────────────────────────
export default function BookingSection({ business }: Props) {
  const router = useRouter();
  const [selectedDate, setSelectedDate] = useState<Date>(startOfDay(new Date()));
  const [slots, setSlots]               = useState<Slot[]>([]);
  const [slotsLoading, setSlotsLoading] = useState(false);
  const [selectedSlot, setSelectedSlot] = useState<Slot | null>(null);
  const [step, setStep]                 = useState<'slots' | 'form'>('slots');
  const [submitting, setSubmitting]     = useState(false);
  const [success, setSuccess]           = useState(false);

  const { register, handleSubmit, formState: { errors } } = useForm<BookingForm>({
    resolver: zodResolver(bookingSchema),
  });

  // Load slots when date changes
  useEffect(() => {
    setSlotsLoading(true);
    setSelectedSlot(null);
    getAvailableSlots(business.id, format(selectedDate, 'yyyy-MM-dd'))
      .then(setSlots)
      .finally(() => setSlotsLoading(false));
  }, [selectedDate, business.id]);

  const onSubmit = async (data: BookingForm) => {
    if (!selectedSlot) return;
    setSubmitting(true);
    try {
      await createAppointment({
        business_id: business.id,
        slot_id:     selectedSlot.id,
        ...data,
      });
      setSuccess(true);
      setTimeout(() => {
        router.push(`/confirm?business=${encodeURIComponent(business.business_name)}&time=${encodeURIComponent(selectedSlot.slot_datetime)}&name=${encodeURIComponent(data.name)}`);
      }, 1500);
    } catch (err: any) {
      alert(err.message || 'Something went wrong. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <section id="book" className="max-w-3xl mx-auto px-5 py-16 md:py-20">

      {/* Section header */}
      <motion.div
        initial={{ opacity: 0, y: 16 }}
        whileInView={{ opacity: 1, y: 0 }}
        viewport={{ once: true }}
        transition={{ duration: 0.6 }}
        className="mb-10 text-center"
      >
        <div className="inline-flex items-center gap-2 bg-gold/10 border border-gold/20 rounded-full px-4 py-1.5 mb-4">
          <Calendar size={13} className="text-gold" />
          <span className="text-xs font-mono text-gold-dark uppercase tracking-wider">Book your appointment</span>
        </div>
        <h2 className="font-display text-3xl md:text-4xl font-bold text-ink">
          When works for you?
        </h2>
      </motion.div>

      <div className="bg-white rounded-3xl shadow-luxury border border-parchment p-6 md:p-8">

        <AnimatePresence mode="wait">
          {step === 'slots' && (
            <motion.div
              key="slots"
              initial={{ opacity: 0, x: -20 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -20 }}
              transition={{ duration: 0.3 }}
            >
              <DateStrip selected={selectedDate} onSelect={setSelectedDate} />
              <SlotPicker
                slots={slots}
                selected={selectedSlot}
                onSelect={setSelectedSlot}
                loading={slotsLoading}
              />

              {selectedSlot && (
                <motion.div
                  initial={{ opacity: 0, y: 12 }}
                  animate={{ opacity: 1, y: 0 }}
                  className="mt-8"
                >
                  {/* Selected summary */}
                  <div className="bg-ink rounded-2xl p-4 mb-4 flex items-center justify-between">
                    <div>
                      <p className="text-xs font-mono text-gold uppercase tracking-wider mb-0.5">Selected</p>
                      <p className="font-display text-canvas font-semibold">
                        {format(parseISO(selectedSlot.slot_datetime), 'EEEE, MMMM d')}
                      </p>
                      <p className="text-mist-light text-sm font-body">
                        {format(parseISO(selectedSlot.slot_datetime), 'h:mm a')} · {selectedSlot.duration_mins} min
                      </p>
                    </div>
                    <CheckCircle className="text-gold w-8 h-8" />
                  </div>

                  <button
                    onClick={() => setStep('form')}
                    className="btn-gold w-full text-base"
                  >
                    Continue to booking →
                  </button>
                </motion.div>
              )}
            </motion.div>
          )}

          {step === 'form' && (
            <motion.div
              key="form"
              initial={{ opacity: 0, x: 20 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: 20 }}
              transition={{ duration: 0.3 }}
            >
              {/* Back + summary */}
              <div className="flex items-start gap-3 mb-7">
                <button
                  onClick={() => setStep('slots')}
                  className="p-1.5 rounded-lg hover:bg-parchment transition-colors mt-0.5"
                >
                  <ChevronLeft size={18} />
                </button>
                <div>
                  <p className="text-xs font-mono text-mist uppercase tracking-wider">Your appointment</p>
                  <p className="font-display font-semibold text-ink text-lg">
                    {format(parseISO(selectedSlot!.slot_datetime), 'EEEE, MMMM d · h:mm a')}
                  </p>
                  <p className="text-sm text-mist font-body">at {business.business_name}</p>
                </div>
              </div>

              <form onSubmit={handleSubmit(onSubmit)} className="space-y-5">
                {/* Name */}
                <div>
                  <label className="block text-sm font-body font-medium text-ink/70 mb-1.5">
                    <User size={13} className="inline mr-1.5 text-gold" />
                    Full name
                  </label>
                  <input
                    {...register('name')}
                    placeholder="Your full name"
                    className={`input-field ${errors.name ? 'error' : ''}`}
                  />
                  {errors.name && <p className="text-coral text-xs mt-1 font-body">{errors.name.message}</p>}
                </div>

                {/* Phone */}
                <div>
                  <label className="block text-sm font-body font-medium text-ink/70 mb-1.5">
                    <Phone size={13} className="inline mr-1.5 text-gold" />
                    Phone number
                  </label>
                  <input
                    {...register('phone')}
                    type="tel"
                    placeholder="+1 555 000 0000"
                    className={`input-field ${errors.phone ? 'error' : ''}`}
                  />
                  {errors.phone && <p className="text-coral text-xs mt-1 font-body">{errors.phone.message}</p>}
                </div>

                {/* Email */}
                <div>
                  <label className="block text-sm font-body font-medium text-ink/70 mb-1.5">
                    <Mail size={13} className="inline mr-1.5 text-gold" />
                    Email address
                  </label>
                  <input
                    {...register('email')}
                    type="email"
                    placeholder="you@example.com"
                    className={`input-field ${errors.email ? 'error' : ''}`}
                  />
                  {errors.email && <p className="text-coral text-xs mt-1 font-body">{errors.email.message}</p>}
                  <p className="text-xs text-mist/60 font-body mt-1">Confirmation will be sent here</p>
                </div>

                {/* Note */}
                <div>
                  <label className="block text-sm font-body font-medium text-ink/70 mb-1.5">
                    <FileText size={13} className="inline mr-1.5 text-gold" />
                    Note <span className="text-mist/50 font-normal">(optional)</span>
                  </label>
                  <textarea
                    {...register('note')}
                    rows={3}
                    placeholder="Any preferences? e.g. preferred staff member, specific service..."
                    className="input-field resize-none"
                  />
                </div>

                {/* Submit */}
                <motion.button
                  type="submit"
                  disabled={submitting || success}
                  whileHover={{ scale: submitting ? 1 : 1.01 }}
                  whileTap={{ scale: 0.99 }}
                  className="btn-gold w-full flex items-center justify-center gap-2 text-base"
                >
                  {success ? (
                    <><CheckCircle size={18} /> Booking submitted!</>
                  ) : submitting ? (
                    <><Loader2 size={18} className="animate-spin" /> Submitting...</>
                  ) : (
                    'Confirm Booking Request →'
                  )}
                </motion.button>

                <p className="text-center text-xs text-mist/60 font-body">
                  The business will confirm your booking shortly via email
                </p>
              </form>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </section>
  );
}
