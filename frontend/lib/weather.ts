/**
 * Live weather-based food mood helper powered by the free, keyless Open-Meteo API.
 * Strictly optional enhancement: fails silently if unreachable or offline, and never
 * invents restaurant availability, prices, or nutritional claims.
 */

export interface WeatherFoodMood {
  city: string;
  temperatureC: number;
  conditionLabel: string;
  badge: string;
  prompt: string;
}

const CITY_COORDS: Record<string, { lat: number; lng: number }> = {
  Bengaluru: { lat: 12.9716, lng: 77.5946 },
  Mumbai: { lat: 19.076, lng: 72.8777 },
  Delhi: { lat: 28.6139, lng: 77.209 },
  Hyderabad: { lat: 17.385, lng: 78.4867 },
  Pune: { lat: 18.5204, lng: 73.8567 },
  Chennai: { lat: 13.0827, lng: 80.2707 },
};

function isRainyWmoCode(code: number): boolean {
  return (code >= 51 && code <= 67) || (code >= 80 && code <= 82) || (code >= 95 && code <= 99);
}

export async function fetchWeatherFoodMood(
  city: string,
  signal?: AbortSignal,
): Promise<WeatherFoodMood | null> {
  const coords = CITY_COORDS[city];
  if (!coords) return null;

  try {
    const url =
      `https://api.open-meteo.com/v1/forecast?latitude=${coords.lat}&longitude=${coords.lng}` +
      `&current=temperature_2m,weather_code&timezone=Asia%2FKolkata`;
    const res = await fetch(url, { signal, cache: "no-store" });
    if (!res.ok) return null;
    const data = (await res.json()) as {
      current?: { temperature_2m?: number; weather_code?: number };
    };
    const temp = data.current?.temperature_2m;
    const code = data.current?.weather_code ?? 0;
    if (typeof temp !== "number" || Number.isNaN(temp)) return null;

    const roundedTemp = Math.round(temp);
    if (isRainyWmoCode(code)) {
      return {
        city,
        temperatureC: roundedTemp,
        conditionLabel: "Rainy",
        badge: `${roundedTemp}°C · Rainy in ${city}`,
        prompt: `It's rainy (${roundedTemp}°C) in ${city}. Recommend warm comforting dishes or curries open right now matching my profile.`,
      };
    }
    if (roundedTemp >= 32) {
      return {
        city,
        temperatureC: roundedTemp,
        conditionLabel: "Warm",
        badge: `${roundedTemp}°C · Warm in ${city}`,
        prompt: `It's warm (${roundedTemp}°C) in ${city}. Suggest lighter healthy bowls or chilled desserts open right now matching my profile.`,
      };
    }
    if (roundedTemp <= 22) {
      return {
        city,
        temperatureC: roundedTemp,
        conditionLabel: "Cool",
        badge: `${roundedTemp}°C · Cool in ${city}`,
        prompt: `It's cool (${roundedTemp}°C) in ${city}. Recommend hearty biryani, spicy curries, or hot snacks open right now matching my profile.`,
      };
    }
    return {
      city,
      temperatureC: roundedTemp,
      conditionLabel: "Pleasant",
      badge: `${roundedTemp}°C · ${city}`,
      prompt: `It's ${roundedTemp}°C in ${city}. Suggest top-rated open dishes right now matching my profile.`,
    };
  } catch {
    return null;
  }
}
