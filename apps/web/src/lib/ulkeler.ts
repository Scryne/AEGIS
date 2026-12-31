// Ülke seçimi: ISO 3166-1 alfa-2 kodları; adları Intl'den Türkçe gelir.

const CODES =
  "ad ae af ag al am ao ar at au az ba bb bd be bf bg bh bi bj bn bo br bs bt bw by bz ca cd cf cg ch ci cl cm cn co cr cu cv cy cz de dj dk dm do dz ec ee eg er es et fi fj fm fr ga gb gd ge gh gm gn gq gr gt gw gy hk hn hr ht hu id ie il in iq ir is it jm jo jp ke kg kh ki km kn kp kr kw kz la lb lc li lk lr ls lt lu lv ly ma mc md me mg mh mk ml mm mn mo mr mt mu mv mw mx my mz na ne ng ni nl no np nr nz om pa pe pg ph pk pl ps pt pw py qa ro rs ru rw sa sb sc sd se sg si sk sl sm sn so sr ss st sv sy sz td tg th tj tl tm tn to tr tt tv tw tz ua ug us uy uz va vc ve vg vn vu wf ws xk ye za zm zw ky bm gi im je gg";

const names = new Intl.DisplayNames(["tr"], { type: "region" });

/** ISO ülke kodunu okunur ada çevirir ("tr" → "Türkiye (TR)"); tanınmayan kod olduğu gibi. */
export function countryName(code: string | null): string | null {
  if (!code) return null;
  const upper = code.toUpperCase();
  try {
    const name = names.of(upper);
    return name && name !== upper ? `${name} (${upper})` : upper;
  } catch {
    return upper;
  }
}

export const COUNTRY_OPTIONS: { value: string; label: string }[] = CODES.split(" ")
  .map((value) => ({ value, label: names.of(value.toUpperCase()) ?? value.toUpperCase() }))
  .sort((a, b) => a.label.localeCompare(b.label, "tr"));
