/** Dias entre duas datas ISO (yyyy-mm-dd), em UTC, para não sofrer com fuso horário. */
export function diasEntre(deIso: string, ateIso: string): number {
  const utc = (iso: string) => {
    const [a, m, d] = iso.slice(0, 10).split("-").map(Number);
    return Date.UTC(a!, m! - 1, d!);
  };
  return Math.round((utc(ateIso) - utc(deIso)) / 86_400_000);
}
