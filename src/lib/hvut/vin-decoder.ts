export interface DecodedVinInfo {
  vin: string;
  year: string;
  make: string;
  model: string;
  vehicleType?: string;
  gvwr?: string;
  errorCode?: string;
  errorText?: string;
}

const vinCache = new Map<string, DecodedVinInfo>();

/**
 * Decodes a 17-character VIN using the public NHTSA vPIC API
 * (`DecodeVinValuesExtended`) with in-memory caching.
 */
export async function decodeVinNhtsa(rawVin: string): Promise<DecodedVinInfo | null> {
  const vin = rawVin.trim().toUpperCase();
  if (vin.length !== 17) return null;

  const cached = vinCache.get(vin);
  if (cached) return cached;

  try {
    const res = await fetch(
      `https://vpic.nhtsa.dot.gov/api/vehicles/DecodeVinValuesExtended/${encodeURIComponent(vin)}?format=json`
    );
    if (!res.ok) return null;

    const json = (await res.json()) as {
      Results?: Array<Record<string, string | null | undefined>>;
    };
    const row = json.Results?.[0];
    if (!row) return null;

    const info: DecodedVinInfo = {
      vin,
      year: (row.ModelYear || "").trim(),
      make: (row.Make || "").trim(),
      model: (row.Model || "").trim(),
      vehicleType: (row.VehicleType || "").trim() || undefined,
      gvwr: (row.GVWR || "").trim() || undefined,
      errorCode: (row.ErrorCode || "").trim() || undefined,
      errorText: (row.ErrorText || "").trim() || undefined,
    };

    vinCache.set(vin, info);
    return info;
  } catch {
    return null;
  }
}

/**
 * Decodes multiple VINs concurrently (in small batches) and returns a map keyed by VIN.
 */
export async function decodeVinsBatch(vins: string[]): Promise<Record<string, DecodedVinInfo>> {
  const unique = Array.from(
    new Set(vins.map((v) => v.trim().toUpperCase()).filter((v) => v.length === 17))
  );
  const result: Record<string, DecodedVinInfo> = {};

  const CHUNK_SIZE = 5;
  for (let i = 0; i < unique.length; i += CHUNK_SIZE) {
    const chunk = unique.slice(i, i + CHUNK_SIZE);
    const decoded = await Promise.all(chunk.map((v) => decodeVinNhtsa(v)));
    decoded.forEach((item, idx) => {
      if (item) {
        result[chunk[idx]] = item;
      }
    });
  }

  return result;
}
