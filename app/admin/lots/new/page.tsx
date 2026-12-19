import { requireAdmin } from "@/lib/admin";
import LotForm from "@/components/LotForm";

export default async function NewLot() {
  await requireAdmin();
  return (
    <div className="ui">
      <h1 style={{ marginTop: 0, fontFamily: "Georgia, serif" }}>New lot</h1>
      <LotForm />
    </div>
  );
}
