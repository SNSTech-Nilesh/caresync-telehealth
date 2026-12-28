/** Appointment returned by POST /api/appointments on the client. Only the fields the UI reads are typed. */
export interface ConfirmedBooking {
  id?: string;
  bookingCode?: string | null;
  appointmentType?: string;
  meetLink?: string | null;
  scheduledAt: string;
  bookedForName?: string | null;
  relation?: string | null;
  patient?: { name?: string; phoneNumber?: string } | null;
}

/** Doctor profile returned by GET /api/doctor/profile. */
export interface DoctorProfileView {
  id: string;
  fullName: string;
  specialization: string;
  bio?: string | null;
  clinicAddress?: string | null;
  consultationFee?: number;
  slotDurationMinutes?: number;
}
