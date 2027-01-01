// Oturum içindeki bir kayıt bulunamadığında menü yerinde kalır.

import Link from "next/link";

import { Baslik } from "@/components/baslik";

export default function SectionNotFound() {
  return (
    <div className="page">
      <Baslik
        baslik="Sayfa bulunamadı"
        aciklama="Bağlantı eskimiş ya da kayıt kaldırılmış olabilir. Panelden devam edebilirsiniz."
        dugmeler={
          <Link href="/dashboard" className="btn-primary">
            Panele dön
          </Link>
        }
      />
    </div>
  );
}
