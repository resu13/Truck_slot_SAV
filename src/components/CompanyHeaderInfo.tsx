import Image from "next/image";

const COMPANY_INFO = {
  address: "Route côtière 111, km 10 600 — Quartier industriel Aïn Sebaâ, 20 590 Casablanca, Maroc",
  capital: "Société Anonyme au capital de 100 000 000,00 MAD",
  registration: "R.C. Casablanca : 63 401 · Patente : 306 53 392",
  identifiers: "I.F. : 01900292 · C.N.S.S. : 2159813 · I.C.E. : 001529444000046",
  telephone: "+212 522 350 750 / 522 350 053 / 522 350 462",
  fax: "+212 522 355 448",
  email: "man@sefamar.ma",
  website: "www.manmaroc.ma",
};

export function CompanyLogo() {
  return (
    <Image
      src="/man-logo.webp"
      alt="MAN Truck & Bus"
      width={120}
      height={80}
      priority
      className="h-10 w-[72px] shrink-0 rounded bg-white p-1 object-contain"
    />
  );
}

export function CompanyFooter() {
  return (
    <footer className="border-t border-slate-200 bg-white px-4 py-8 text-xs leading-relaxed text-slate-600 sm:text-sm">
      <div className="mx-auto grid max-w-6xl gap-x-8 gap-y-3 sm:grid-cols-2 lg:grid-cols-3">
        <div>
          <h2 className="mb-1 font-semibold text-slate-800">TruckSlot SAV · MAN Truck &amp; Bus</h2>
          <p>{COMPANY_INFO.address}</p>
        </div>
        <div>
          <p>{COMPANY_INFO.capital}</p>
          <p>{COMPANY_INFO.registration}</p>
          <p>{COMPANY_INFO.identifiers}</p>
        </div>
        <div>
          <p>Tél. : {COMPANY_INFO.telephone}</p>
          <p>Fax : {COMPANY_INFO.fax}</p>
          <p>
            <a className="underline underline-offset-2 hover:text-[#1e3a5f]" href={`mailto:${COMPANY_INFO.email}`}>
              {COMPANY_INFO.email}
            </a>
            {" · "}
            <a className="underline underline-offset-2 hover:text-[#1e3a5f]" href={`https://${COMPANY_INFO.website}`}>
              {COMPANY_INFO.website}
            </a>
          </p>
        </div>
      </div>
    </footer>
  );
}
