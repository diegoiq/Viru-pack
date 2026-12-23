import { MISIONES_CITIES, type WeatherSnapshot } from '../types/domain';

export async function fetchWeatherByCoords(
  lat: number,
  lon: number,
  label?: string
): Promise<WeatherSnapshot> {
  const url = `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}&current=temperature_2m,relative_humidity_2m,precipitation&timezone=America%2FArgentina%2FBuenos_Aires`;

  const res = await fetch(url);
  if (!res.ok) {
    throw new Error('No se pudo consultar el pronóstico');
  }
  const data = await res.json();
  const current = data.current || {};

  return {
    city: label || `GPS (${lat.toFixed(2)}, ${lon.toFixed(2)})`,
    relativeHumidityPct: Math.round(Number(current.relative_humidity_2m ?? 72)),
    tempC: Number((current.temperature_2m ?? 25).toFixed(1)),
    precipitationMm: Number(current.precipitation ?? 0),
    updatedAt: new Date().toISOString(),
    source: 'pronostico',
  };
}

export async function fetchMisionesWeather(city: string): Promise<WeatherSnapshot> {
  const coords = MISIONES_CITIES[city] || MISIONES_CITIES['Oberá, Misiones'];
  return fetchWeatherByCoords(coords.lat, coords.lon, city);
}

export interface HumidityAdjustment {
  factor: number;
  shrinkagePenaltyPct: number;
  conditionLabel: 'Óptima' | 'Moderada' | 'Alta Humedad';
  recommendation: string;
}

export function getHumidityAdjustment(relativeHumidityPct: number): HumidityAdjustment {
  if (relativeHumidityPct >= 78) {
    return {
      factor: 0.94,
      shrinkagePenaltyPct: 6,
      conditionLabel: 'Alta Humedad',
      recommendation:
        'Humedad ambiente alta en Misiones: mantener lonas cerradas sobre la viruta y subir ligeramente temperatura de termosellado.',
    };
  }
  if (relativeHumidityPct >= 62) {
    return {
      factor: 0.97,
      shrinkagePenaltyPct: 3,
      conditionLabel: 'Moderada',
      recommendation:
        'Humedad moderada: prensado normal; controlar peso de muestra cada 15 paquetes.',
    };
  }
  return {
    factor: 1.0,
    shrinkagePenaltyPct: 0,
    conditionLabel: 'Óptima',
    recommendation:
      'Condición seca óptima para prensado de viruta y termosellado firme.',
  };
}
