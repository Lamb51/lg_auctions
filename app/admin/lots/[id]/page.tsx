import { notFound } from "next/navigation";
import { requireAdmin } from "@/lib/admin";
import LotForm from "@/components/LotForm";

export default async function EditLot({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { supabase } = await requireAdmin();
  const { data: lot } = await supabase.from("lots").select("*").eq("id", id).single();
  if (!lot) notFound();
  return (
    <div className="ui">
      <h1 style={{ marginTop: 0, fontFamily: "Georgia, serif" }}>Edit lot {lot.lot_number}</h1>
      <LotForm lot={lot} />
    </div>
  );
}
