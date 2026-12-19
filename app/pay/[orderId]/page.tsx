import { redirect } from "next/navigation";
import { getUserAndProfile } from "@/lib/supabase/server";
import PayOrder from "@/components/PayOrder";

export default async function Pay({ params }: { params: Promise<{ orderId: string }> }) {
  const { orderId } = await params;
  const { user } = await getUserAndProfile();
  if (!user) redirect(`/login?next=/pay/${orderId}`);
  return (
    <div className="panel ui" style={{ maxWidth: 520, margin: "20px auto" }}>
      <h1 style={{ marginTop: 0, fontFamily: "Georgia, serif" }}>Complete payment</h1>
      <PayOrder orderId={orderId} />
    </div>
  );
}
