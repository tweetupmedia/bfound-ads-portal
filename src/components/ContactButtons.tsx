/** One-tap call, WhatsApp and email for a lead. */
export default function ContactButtons({ phone, email, small = false, waText }: { phone: string | null; email: string | null; small?: boolean; waText?: string }) {
  const cls = `rounded-full border border-line hover:border-ink ${small ? "px-2 py-0.5 text-[11px]" : "px-3 py-1 text-xs"}`;
  const digits = phone?.replace(/[^\d]/g, "");
  if (!phone && !email) return null;
  return (
    <span className="flex flex-wrap gap-1.5">
      {phone && <a href={`tel:${phone}`} className={cls}>Call</a>}
      {digits && <a href={`https://wa.me/${digits}${waText ? `?text=${encodeURIComponent(waText)}` : ""}`} target="_blank" rel="noreferrer" className={cls}>WhatsApp</a>}
      {email && <a href={`mailto:${email}`} className={cls}>Email</a>}
    </span>
  );
}
