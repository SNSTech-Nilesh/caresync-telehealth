/** Paise to a rupee amount, Indian grouping. */
export const rupees = (paise: number | null | undefined) => (paise == null ? '–' : `₹${(paise / 100).toLocaleString('en-IN')}`);

/** Clinic-time date and time for a stored instant. */
export const when = (iso: string) => new Intl.DateTimeFormat('en-IN', { timeZone: 'Asia/Kolkata', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' }).format(new Date(iso));
