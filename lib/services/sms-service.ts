/**
 * India SMS Service (Fast2SMS / MSG91)
 * Handles OTP delivery and appointment alerts for Doctors and Patients.
 */

interface SendSmsParams {
  phoneNumber: string; // e.g. "9876543210" or "+919876543210"
  message: string;
}

export async function sendIndiaSms({ phoneNumber, message }: SendSmsParams): Promise<{ success: boolean; messageId?: string }> {
  // Normalize phone number (remove +91 or spaces for Indian SMS gateways)
  const cleanNumber = phoneNumber.replace(/\D/g, '').slice(-10);
  const fast2SmsKey = process.env.FAST2SMS_API_KEY;

  console.log(`\n================== [INDIA SMS OUTBOUND] ==================`);
  console.log(`To: +91 ${cleanNumber}`);
  console.log(`Message:\n${message}`);
  console.log(`==========================================================\n`);

  if (fast2SmsKey && fast2SmsKey.length > 5) {
    try {
      const response = await fetch('https://www.fast2sms.com/dev/bulkV2', {
        method: 'POST',
        headers: {
          'authorization': fast2SmsKey,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          route: 'q', // Quick SMS route (zero DLT delay for development)
          message: message,
          language: 'english',
          flash: 0,
          numbers: cleanNumber,
        }),
      });

      const data = await response.json();
      return { success: data.return === true, messageId: data.request_id };
    } catch (error) {
      console.error('[SMS Error] Failed to send via Fast2SMS:', error);
      return { success: false };
    }
  }

  // Simulated success for local development
  return { success: true, messageId: `sim_${Date.now()}` };
}

export async function sendOtpSms(phoneNumber: string, otp: string) {
  const clinicName = process.env.NEXT_PUBLIC_CLINIC_NAME || 'CareSync Clinic';
  const message = `Your login verification code for ${clinicName} is: ${otp}. Valid for 10 minutes. Do not share this with anyone.`;
  return sendIndiaSms({ phoneNumber, message });
}

export async function sendAppointmentAlerts({
  patientPhone,
  patientName,
  doctorPhone,
  doctorName,
  appointmentType,
  scheduledTime,
  meetLink,
  clinicAddress,
  chiefComplaint,
}: {
  patientPhone: string;
  patientName: string;
  doctorPhone: string;
  doctorName: string;
  appointmentType: 'ONLINE' | 'OFFLINE';
  scheduledTime: string;
  meetLink?: string | null;
  clinicAddress?: string | null;
  chiefComplaint?: string | null;
}) {
  const clinicName = process.env.NEXT_PUBLIC_CLINIC_NAME || 'CareSync Clinic';

  // 1. Message to Patient
  const patientMessage =
    appointmentType === 'ONLINE'
      ? `Dear ${patientName}, your ONLINE consultation with ${doctorName} is confirmed for ${scheduledTime}.\nJoin Video Call: ${meetLink}\n- ${clinicName}`
      : `Dear ${patientName}, your IN-CLINIC appointment with ${doctorName} is confirmed for ${scheduledTime}.\nClinic Address: ${clinicAddress}\n- ${clinicName}`;

  await sendIndiaSms({ phoneNumber: patientPhone, message: patientMessage });

  // 2. Alert to Doctor
  const doctorMessage =
    appointmentType === 'ONLINE'
      ? `Dr. ${doctorName}, new ONLINE appointment booked by ${patientName} for ${scheduledTime}.\nReason: ${chiefComplaint || 'Consultation'}\nJoin Link: ${meetLink}`
      : `Dr. ${doctorName}, new IN-CLINIC visit booked by ${patientName} for ${scheduledTime}.\nReason: ${chiefComplaint || 'Consultation'}`;

  await sendIndiaSms({ phoneNumber: doctorPhone, message: doctorMessage });
}
