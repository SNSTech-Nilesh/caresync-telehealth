import { NextRequest, NextResponse } from 'next/server';
import { clearSession, handle, requireUser } from '@/lib/auth/session';
import { deletePatientAccount, patientDataSummary } from '@/lib/services/account-service';

/** What would be deleted, so the patient can see it before confirming. */
export async function GET(req: NextRequest) {
  return handle('Account summary', async () => {
    const user = await requireUser(req, 'PATIENT');
    return NextResponse.json(await patientDataSummary(user.id));
  });
}

/** Deletes the signed-in patient's account and every record of it, then signs them out. */
export async function DELETE(req: NextRequest) {
  return handle('Account delete', async () => {
    const user = await requireUser(req, 'PATIENT');
    await deletePatientAccount(user.id);
    return clearSession(NextResponse.json({ success: true }));
  });
}
