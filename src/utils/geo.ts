import * as Location from "expo-location";

// Expo's reverseGeocodeAsync returns free-text address parts (e.g. region:
// "Punjab", city: "Lahore District") straight from the OS geocoder — casing
// and naming don't always line up with our own province/city list, so match
// loosely instead of trusting the raw string outright. We also strip common
// administrative suffixes ("District", "Tehsil", "Cantonment"...) that the OS
// geocoder tacks onto place names but our curated city list never includes —
// leaving those in was the main reason city matches used to fail even when
// the province matched fine.
function normalize(s?: string | null): string {
  return (s ?? "")
    .toLowerCase()
    .replace(/\b(district|division|tehsil|taluka|cantt|cantonment|city|town)\b/g, "")
    .replace(/[^a-z]/g, "");
}

function findClosest(raw: string, options: string[]): string | null {
  const target = normalize(raw);
  if (!target) return null;
  const exact = options.find((o) => normalize(o) === target);
  if (exact) return exact;
  const partial = options.find((o) => target.includes(normalize(o)) || normalize(o).includes(target));
  return partial ?? null;
}

// Display-friendly fallback for when nothing in the curated city list
// matches: strips the same administrative suffixes `normalize` strips for
// matching (so "Sahiwal District" -> "Sahiwal"), but keeps the original
// casing/spacing instead of collapsing it, and keeps only the first
// comma-separated segment (geocoders sometimes hand back "Model Town,
// Lahore" in `name`, and the first segment is the actual place, not the
// city it sits in).
function cleanCityLabel(raw: string): string {
  const firstSegment = raw.split(",")[0] ?? raw;
  return firstSegment
    .replace(/\b(district|division|tehsil|taluka|cantt|cantonment|town|city)\b/gi, "")
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * Resolves a seeker's live GPS fix down to one of our known province/city
 * values, so donors registered with only a province/district (no saved GPS —
 * true for most donors registered before live-location search existed) can
 * still be matched against a "search near me" request. Best-effort only:
 * returns nulls on any failure so the caller can safely fall back to a
 * plain distance-only search.
 *
 * City matching tries every field a geocoder can use to describe "the city"
 * — `city`, `locality`, `subregion`, `district`, `town`, `village`, and the
 * place `name` — against the curated city list, in order, instead of only
 * ever looking at `place.city`. `locality`/`town`/`village` aren't part of
 * expo-location's own TS type (they show up on some Android geocoders and on
 * the Google Reverse Geocoding HTTP API's address_components instead), so
 * they're read defensively off the raw response rather than assumed absent.
 *
 * Matching is no longer gated on the province resolving first: previously,
 * if `place.region`/`place.subregion` didn't line up with our province list,
 * city lookup was skipped entirely and City stayed blank even when one of
 * the candidate fields clearly matched a known city. Now, when the resolved
 * province's own city list doesn't produce a match (or no province matched
 * at all), every province's city list is checked so a confident city match
 * can still fill the field — and imply the province — on its own.
 *
 * If nothing in the curated list matches at all, `city` is now filled with
 * a cleaned-up version of the best raw candidate detected (rather than being
 * left null) — Province, City, and Address Line are meant to come out fully
 * autocompleted from a live-location fix, and a real place name the device
 * just detected is a better default than an empty field the seeker has to
 * fill in by hand. `cityRawGuess` still carries the same raw value alongside
 * it for any caller that wants to flag it as device-detected rather than
 * list-matched.
 */
export async function resolveAreaFromCoords(
  latitude: number,
  longitude: number,
  provinceList: string[],
  locations: Record<string, string[]>
): Promise<{ province: string | null; city: string | null; cityRawGuess: string | null }> {
  try {
    const places = await Location.reverseGeocodeAsync({ latitude, longitude });
    // `locality`/`town`/`village` aren't declared on expo-location's
    // LocationGeocodedAddress type, but some geocoders populate them instead
    // of (or alongside) `city`/`district` — read them defensively.
    const place = places?.[0] as
      | (Location.LocationGeocodedAddress & {
          locality?: string | null;
          town?: string | null;
          village?: string | null;
        })
      | undefined;
    if (!place) return { province: null, city: null, cityRawGuess: null };

    const regionRaw = place.region || place.subregion || "";
    let province = findClosest(regionRaw, provinceList);

    const cityCandidates = [
      place.city,
      place.locality,
      place.subregion,
      place.district,
      place.town,
      place.village,
      place.name,
    ].filter((v): v is string => !!v);

    let city: string | null = null;

    if (province) {
      const cityOptions = locations[province] ?? [];
      for (const candidate of cityCandidates) {
        city = findClosest(candidate, cityOptions);
        if (city) break;
      }
    }

    // No match in the resolved province's own list (or no province resolved
    // at all) — fall back to every province's city list so a confident city
    // match can still fill the field even when the region string itself
    // didn't line up with our province list.
    if (!city) {
      for (const [prov, cityOptions] of Object.entries(locations)) {
        let match: string | null = null;
        for (const candidate of cityCandidates) {
          match = findClosest(candidate, cityOptions);
          if (match) break;
        }
        if (match) {
          city = match;
          if (!province) province = prov;
          break;
        }
      }
    }

    const cityRawGuess = cityCandidates[0] ?? null;

    // Still nothing from the curated list — rather than leaving City blank,
    // fall back to the best raw candidate itself so live location always
    // fills the field.
    if (!city && cityRawGuess) {
      const cleaned = cleanCityLabel(cityRawGuess);
      if (cleaned) city = cleaned;
    }

    return { province, city, cityRawGuess };
  } catch {
    return { province: null, city: null, cityRawGuess: null };
  }
}
