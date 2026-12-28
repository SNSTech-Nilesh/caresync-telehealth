import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/db/prisma';
import { notifyWhatsAppPatientSummary } from '@/lib/services/whatsapp-notify';
import { isDate } from '@/lib/clinic-time';
import { ApiError, handle, readJson, requireDoctor } from '@/lib/auth/session';

/** Saves the doctor's prescription for a visit. `issue: true` finishes the visit and sends it to reception. */
export async function PUT(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  return handle('Prescription PUT', async () => {
    const { doctor } = await requireDoctor(req);
    const { id } = await params;
    const body = await readJson(req);
    const issue = body.issue === true;

    if (!(await prisma.appointment.count({ where: { id, doctorId: doctor.id } }))) throw new ApiError('Visit not found.', 404);

    const text = (v: unknown, max = 2000) => (typeof v === 'string' && v.trim() ? v.trim().slice(0, max) : null);
    const rows: unknown[] = Array.isArray(body.items) ? body.items.slice(0, 40) : [];
    const items = rows
      .map((r) => (r ?? {}) as Record<string, unknown>)
      .filter((r) => text(r.name))
      .map((r, position) => ({
        position,
        name: text(r.name, 160)!,
        frequency: text(r.frequency, 60) ?? '',
        timing: text(r.timing, 60),
        duration: text(r.duration, 60),
        note: text(r.note, 200),
      }));
    if (issue) {
      const missing = items.find((i) => !i.frequency || i.frequency === '0-0-0');
      if (missing) throw new ApiError(`Set when to take ${missing.name}.`);
      if (!items.length && !text(body.advice) && !text(body.investigations)) {
        throw new ApiError('Add a medicine, a test or some advice before sending.');
      }
    }
    const followUpDate = text(body.followUpDate);
    if (followUpDate && !isDate(followUpDate)) throw new ApiError('Choose a valid follow-up date.');

    const fields = {
      complaints: text(body.complaints),
      diagnosis: text(body.diagnosis),
      investigations: text(body.investigations),
      advice: text(body.advice),
      followUpDate,
      ...(issue
        ? {
            status: 'ISSUED',
            issuedAt: new Date(),
            // A changed prescription has to be printed again.
            printedAt: null,
            medicinesPrintedAt: null,
          }
        : {}),
    };

    const { prescription, wasOpen } = await prisma.$transaction(async (tx) => {
      // Locked, so reception cannot cancel the visit and a second save cannot run until this one is done.
      await tx.$queryRaw`SELECT id FROM "Appointment" WHERE id = ${id} FOR UPDATE`;
      const visit = await tx.appointment.findUniqueOrThrow({ where: { id }, include: { prescription: true } });
      if (visit.status === 'CANCELLED' || visit.status === 'NO_SHOW') {
        throw new ApiError('This visit was cancelled or missed, so it cannot have a prescription.');
      }
      const existing = visit.prescription;
      if (existing?.status === 'ISSUED' && !issue) {
        throw new ApiError('This prescription was already sent. Send it again to replace it.');
      }
      const revision = existing?.status === 'ISSUED' ? existing.revision + 1 : 0;
      // Not an upsert: that uses up a prescription number on every save.
      const saved = existing
        ? await tx.prescription.update({ where: { id: existing.id }, data: { ...fields, revision } })
        : await tx.prescription.create({ data: { appointmentId: id, doctorId: doctor.id, patientId: visit.patientId, ...fields } });
      await tx.prescriptionItem.deleteMany({ where: { prescriptionId: saved.id } });
      if (items.length) {
        await tx.prescriptionItem.createMany({ data: items.map((i) => ({ ...i, prescriptionId: saved.id })) });
      }
      if (issue) await tx.appointment.update({ where: { id }, data: { status: 'COMPLETED' } });
      return { prescription: saved, wasOpen: visit.status !== 'COMPLETED' };
    });

    if (issue && wasOpen) {
      const full = await prisma.appointment.findUnique({ where: { id }, include: { patient: true, doctor: true } });
      if (full) await notifyWhatsAppPatientSummary(full);
    }
    return NextResponse.json({ success: true, prescription });
  });
}
