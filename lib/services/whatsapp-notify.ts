/**
 * Shared WhatsApp outbound notification helper for consultation summaries.
 * Used when an appointment is marked COMPLETED or when AI Meet notes are saved & sent.
 */

import type { Prisma } from '@prisma/client';

/** An appointment loaded with its patient and doctor relations. */
export type AppointmentWithRelations = Prisma.AppointmentGetPayload<{ include: { patient: true; doctor: true } }>;

export async function notifyWhatsAppPatientSummary(appointment: AppointmentWithRelations): Promise<boolean> {
  const phone = appointment.patient?.phoneNumber;
  if (!phone || appointment.source !== 'WHATSAPP') return false;

  const vitalsLines = [
    appointment.bloodPressure && `• Blood Pressure: ${appointment.bloodPressure}`,
    appointment.heartRate && `• Heart Rate: ${appointment.heartRate}`,
    appointment.oxygenSaturation && `• Oxygen Saturation: ${appointment.oxygenSaturation}`,
    appointment.bodyTemperature && `• Temperature: ${appointment.bodyTemperature}`,
    appointment.respiratoryRate && `• Respiratory Rate: ${appointment.respiratoryRate}`,
    appointment.height && `• Height: ${appointment.height}`,
    appointment.weight && `• Weight: ${appointment.weight}`,
  ].filter(Boolean);

  if (vitalsLines.length === 0 && !appointment.doctorNotes) return false;

  const bookingCode = appointment.bookingCode || appointment.id.slice(0, 7).toUpperCase();
  const patientDisplayName = appointment.bookedForName || appointment.patient?.name || 'Patient';
  const sections: string[] = [
    `🩺 *Consultation Summary — CareSync Clinic*`,
    `━━━━━━━━━━━━━━━━━━━━`,
    `🆔 *Booking ID:* ${bookingCode}`,
    `👤 *Patient:* ${patientDisplayName}`,
    `👩‍⚕️ *Doctor:* ${appointment.doctor?.fullName || 'Dr. Priya Sharma, MD'}`,
  ];

  if (vitalsLines.length > 0) {
    sections.push(`\n📋 *Basic Information (Vitals)*\n${vitalsLines.join('\n')}`);
  }
  if (appointment.doctorNotes) {
    sections.push(`\n📝 *Consultation & Clinical Notes*\n${appointment.doctorNotes}`);
  }
  sections.push(`━━━━━━━━━━━━━━━━━━━━\n_Thank you for visiting CareSync Health & Telehealth Clinic._`);

  const message = sections.join('\n');

  // 1. Try local Baileys WhatsApp Runner bridge
  try {
    const runnerPort = process.env.WHATSAPP_RUNNER_PORT || '3001';
    const res = await fetch(`http://127.0.0.1:${runnerPort}/send`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ to: phone, message }),
      signal: AbortSignal.timeout(4000),
    });
    if (res.ok) return true;
  } catch (_) {}

  // 2. Fallback to Meta WhatsApp Cloud API if configured
  const phoneNumberId = process.env.WHATSAPP_PHONE_NUMBER_ID;
  const accessToken = process.env.WHATSAPP_ACCESS_TOKEN;
  if (phoneNumberId && accessToken) {
    try {
      const res = await fetch(`https://graph.facebook.com/v21.0/${phoneNumberId}/messages`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${accessToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          messaging_product: 'whatsapp',
          to: phone,
          text: { body: message },
        }),
      });
      if (res.ok) return true;
    } catch (_) {}
  }

  return false;
}
