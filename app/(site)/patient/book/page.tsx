import { redirect } from 'next/navigation';

// Booking lives on the home page; this keeps old links and WhatsApp messages working.
export default function Page() {
  redirect('/#book');
}
