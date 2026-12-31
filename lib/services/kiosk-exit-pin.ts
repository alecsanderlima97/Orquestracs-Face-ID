import { deleteField, doc, getDocFromServer, updateDoc } from "firebase/firestore";
import { createKioskExitPin, type KioskExitPin } from "@/lib/face-id/kiosk-pin";
import { db } from "@/lib/firebase/client";

// Le sempre do servidor: um PIN criado ou trocado em outro aparelho vale na hora.
export async function getKioskExitPin(companyId: string) {
  const snapshot = await getDocFromServer(doc(db, "companies", companyId));
  return (snapshot.data()?.kioskExitPin as Partial<KioskExitPin> | undefined) || null;
}

export async function saveKioskExitPin(companyId: string, pin: string) {
  await updateDoc(doc(db, "companies", companyId), { kioskExitPin: await createKioskExitPin(pin) });
}

export async function removeKioskExitPin(companyId: string) {
  await updateDoc(doc(db, "companies", companyId), { kioskExitPin: deleteField() });
}
