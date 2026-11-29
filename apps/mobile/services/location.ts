import * as Location from "expo-location";
import { Platform } from "react-native";

export interface ExactLocationResult {
  coords: { latitude: number; longitude: number };
  address: string;
}

function formatNativePlace(p: Location.LocationGeocodedAddress): string {
  if (p.formattedAddress && p.formattedAddress.trim().length > 0) {
    return p.formattedAddress.trim();
  }
  const parts = [
    p.name,
    p.streetNumber,
    p.street,
    p.district || p.subregion,
    p.city,
    p.postalCode,
  ].filter((v): v is string => Boolean(v && v.trim()));

  // Deduplicate adjacent identical tokens (e.g. name === street)
  const deduped: string[] = [];
  for (const part of parts) {
    if (!deduped.some((d) => d.toLowerCase() === part.toLowerCase())) {
      deduped.push(part);
    }
  }
  return deduped.join(", ");
}

async function reverseGeocodeNominatim(lat: number, lon: number): Promise<string | null> {
  try {
    const res = await fetch(
      `https://nominatim.openstreetmap.org/reverse?lat=${lat}&lon=${lon}&format=json&addressdetails=1`,
      { headers: { Accept: "application/json" } }
    );
    if (!res.ok) return null;
    const data = await res.json();
    if (typeof data?.display_name === "string" && data.display_name.trim()) {
      return data.display_name.trim();
    }
  } catch {
    // Fall back to coordinates string if reverse geocoder is unreachable
  }
  return null;
}

export async function detectExactLocation(): Promise<ExactLocationResult> {
  const { status } = await Location.requestForegroundPermissionsAsync();
  if (status !== "granted") {
    throw new Error("Location permission was denied. Please allow location access in your browser or device settings.");
  }

  const pos = await Location.getCurrentPositionAsync({
    accuracy: Location.Accuracy.High,
  });

  const { latitude, longitude } = pos.coords;
  let address = "";

  if (Platform.OS !== "web") {
    try {
      const places = await Location.reverseGeocodeAsync({ latitude, longitude });
      if (places.length > 0) {
        address = formatNativePlace(places[0]);
      }
    } catch {
      // Fallback to Nominatim below
    }
  }

  if (!address || address.split(",").length < 2) {
    const osmAddress = await reverseGeocodeNominatim(latitude, longitude);
    if (osmAddress) {
      address = osmAddress;
    }
  }

  if (!address) {
    address = `${latitude.toFixed(5)}, ${longitude.toFixed(5)}`;
  }

  return {
    coords: { latitude, longitude },
    address,
  };
}
