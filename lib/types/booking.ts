/** Shapes shared by the API and the screens. Dates arrive as ISO strings. */

export interface DoctorProfileView {
  id: string;
  fullName: string;
  qualifications: string | null;
  registrationNumber: string | null;
  specialization: string;
  bio: string | null;
  clinicName: string | null;
  clinicPhone: string | null;
  clinicAddress: string;
  consultationFee: number;
  slotDurationMinutes: number;
  isOnlineEnabled: boolean;
  isOfflineEnabled: boolean;
  schedules: { dayOfWeek: number; startTime: string; endTime: string }[];
}

export interface TimeSlot {
  time: string;
  isoString: string;
  available: boolean;
}

export type VisitType = 'ONLINE' | 'OFFLINE';
export type VisitStatus = 'SCHEDULED' | 'CHECKED_IN' | 'COMPLETED' | 'CANCELLED' | 'NO_SHOW';

export interface ConfirmedBooking {
  id: string;
  bookingCode: string | null;
  bookedForName: string | null;
  appointmentType: VisitType;
  scheduledAt: string;
  meetLink: string | null;
  tokenNumber: number | null;
  /** A clinic visit whose fee reception still has to collect. */
  feeDue: boolean;
}

/** A time held while the patient pays: in Razorpay's window on the site, or through a link reception sent. */
export interface PendingBooking {
  id: string;
  patientName: string;
  appointmentType: VisitType;
  scheduledAt: string;
  heldUntil: string;
  rupees: number;
  url?: string | null;
  keyId?: string;
  orderId?: string;
  amount?: number;
}

export type BookingState =
  | { state: 'WAITING'; pending: PendingBooking }
  | { state: 'BOOKED'; appointment: ConfirmedBooking }
  | { state: 'REFUNDED' }
  | { state: 'EXPIRED' };

export interface Lead {
  id: string;
  patientName: string;
  accountName: string;
  phoneNumber: string;
  relation: string | null;
  appointmentType: VisitType;
  scheduledAt: string;
  /** The time they chose has gone by. */
  past: boolean;
  chiefComplaint: string | null;
  rupees: number;
  source: 'WEB' | 'WHATSAPP';
  createdAt: string;
  heldUntil: string;
  state: 'PAYING' | 'LINK_SENT' | 'TO_CALL' | 'CALL_LATER' | 'NOT_INTERESTED';
  linkUrl: string | null;
  note: string | null;
  calledAt: string | null;
}

export interface RefundProblem {
  id: string;
  patientName: string;
  phoneNumber: string;
  rupees: number;
  reason: string | null;
  error: string;
  paymentId: string | null;
}

export interface Vitals {
  bloodPressure: string | null;
  heartRate: string | null;
  oxygenSaturation: string | null;
  bodyTemperature: string | null;
  respiratoryRate: string | null;
  height: string | null;
  weight: string | null;
}

export interface PrescriptionMeta {
  id: string;
  number: number;
  status: 'DRAFT' | 'ISSUED';
  issuedAt: string | null;
  revision: number;
  printedAt: string | null;
  medicinesPrintedAt: string | null;
}

export interface Medicine {
  name: string;
  frequency: string;
  timing: string | null;
  duration: string | null;
  note: string | null;
}

export interface PrescriptionFull extends PrescriptionMeta {
  complaints: string | null;
  diagnosis: string | null;
  investigations: string | null;
  advice: string | null;
  followUpDate: string | null;
  items: Medicine[];
}

export interface Visit<P = PrescriptionMeta> extends Vitals {
  id: string;
  bookingCode: string | null;
  bookedForName: string | null;
  relation: string | null;
  gender: string | null;
  dateOfBirth: string | null;
  appointmentType: VisitType;
  scheduledAt: string;
  durationMinutes: number;
  status: VisitStatus;
  tokenNumber: number | null;
  meetLink: string | null;
  chiefComplaint: string | null;
  aiSymptomSummary?: string | null;
  doctorNotes?: string | null;
  feeAmount: number | null;
  paymentMethod: 'CASH' | 'UPI' | 'CARD' | 'RAZORPAY' | null;
  paidAt: string | null;
  /** Online payments only, amounts in paise. */
  payments?: { status: 'PAID' | 'REFUND_DUE' | 'REFUNDING' | 'REFUNDED' | 'REFUND_FAILED'; amount: number }[];
  patientsAhead?: number;
  patient: { id: string; name: string; phoneNumber: string };
  prescription: P | null;
}
