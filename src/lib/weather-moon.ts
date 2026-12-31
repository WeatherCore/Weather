// src/lib/weather-moon.ts
// 湖南天气（open-meteo，免费无 key，浏览器直连）与月相（纯本地天文近似，不走网络）。
// 所有纯函数可单测；fetch 包装带超时与 sessionStorage 15 分钟缓存，失败安静返回 null。

export interface HunanCity {
  id: string;
  name: string;
  latitude: number;
  longitude: number;
}

export const HUNAN_CITIES: HunanCity[] = [
  { id: 'changsha', name: '长沙', latitude: 28.2282, longitude: 112.9388 },
  { id: 'zhuzhou', name: '株洲', latitude: 27.8274, longitude: 113.1339 },
  { id: 'xiangtan', name: '湘潭', latitude: 27.8297, longitude: 112.944 },
  { id: 'yueyang', name: '岳阳', latitude: 29.3571, longitude: 113.1287 },
  { id: 'hengyang', name: '衡阳', latitude: 26.8932, longitude: 112.5719 },
  { id: 'changde', name: '常德', latitude: 29.0317, longitude: 111.6985 },
];

export function cityById(id?: string | null): HunanCity {
  return HUNAN_CITIES.find((c) => c.id === id) ?? HUNAN_CITIES[0];
}

export type WeatherKind = 'clear' | 'cloudy' | 'fog' | 'rain' | 'snow' | 'storm';

export interface WeatherReading {
  cityId: string;
  cityName: string;
  temperature: number;
  weatherCode: number;
  label: string;
  kind: WeatherKind;
  windSpeed: number;
  isDay: boolean;
  fetchedAt: number;
}

export interface MoonReading {
  /** 月龄比例 0..1（0 新月，0.5 满月）。 */
  phase: number;
  /** 被照亮比例 0..1。 */
  illumination: number;
  phaseIndex: number;
  name: string;
  isFull: boolean;
  /** 满月前后给湖图水位的一点点抬升（px，0..8）。 */
  waterLiftPx: number;
  ageDays: number;
}

const SYNODIC = 29.530588853;
const NEW_MOON_EPOCH_MS = Date.UTC(2000, 0, 6, 18, 14, 0);

const PHASE_NAMES: Array<{ max: number; name: string }> = [
  { max: 0.03, name: '新月' },
  { max: 0.22, name: '娥眉月' },
  { max: 0.28, name: '上弦月' },
  { max: 0.47, name: '盈凸月' },
  { max: 0.53, name: '满月' },
  { max: 0.72, name: '亏凸月' },
  { max: 0.78, name: '下弦月' },
  { max: 0.97, name: '残月' },
  { max: 1.01, name: '新月' },
];

export function computeMoon(nowMs: number = Date.now()): MoonReading {
  const days = (nowMs - NEW_MOON_EPOCH_MS) / 86400000;
  const ageDays = ((days % SYNODIC) + SYNODIC) % SYNODIC;
  const phase = ageDays / SYNODIC;
  const illumination = Math.max(0, Math.min(1, (1 - Math.cos(2 * Math.PI * phase)) / 2));
  const phaseIndex = Math.floor(phase * 8) % 8;
  const name = PHASE_NAMES.find((p) => phase <= p.max)?.name ?? '新月';
  const isFull = illumination >= 0.96 || (phase >= 0.475 && phase <= 0.525);
  // 满月时水位涨一点：峰值 +8px，随盈凸程度平滑回落，新月至弦月之间很小。
  const waterLiftPx = Math.round(Math.max(0, (illumination - 0.55) / 0.45) * 8 * 10) / 10;
  return { phase, illumination, phaseIndex, name, isFull, waterLiftPx, ageDays };
}

/** 生成月相圆盘的 SVG 内部字符串（只有数值，不含外部输入），供天气读数与 moon 命令复用。 */
export function moonDiscInnerSvg(moon: MoonReading): string {
  const r = 10;
  const cx = 12;
  const cy = 12;
  const cos = Math.cos(2 * Math.PI * moon.phase); // +1 新月暗面在右，0 半圆，-1 满月全亮
  // 北半球视角：盈月亮面在右，亏月亮面在左。
  const litRight = moon.phase <= 0.5;
  const rx = Math.abs(cos) * r;
  // 外弧从顶到底：亮面半圆方向由 litRight 决定
  const outerSweep = litRight ? 1 : 0;
  // 晨昏线椭圆弧回顶部：sweep 根据明暗交界弯向决定
  const terminatorSweep = cos > 0 ? (litRight ? 1 : 0) : (litRight ? 0 : 1);
  const brightD = `M${cx} ${cy - r} A${r} ${r} 0 0 ${outerSweep} ${cx} ${cy + r} A${rx.toFixed(2)} ${r} 0 0 ${terminatorSweep} ${cx} ${cy - r} Z`;
  return [
    `<circle cx="${cx}" cy="${cy}" r="${r}" fill="rgba(15,32,52,.55)" stroke="rgba(233,240,248,.65)" stroke-width="1"/>`,
    `<path d="${brightD}" fill="#e9f0f8"/>`,
  ].join('');
}

export function weatherCodeInfo(code: number): { label: string; kind: WeatherKind } {
  if (code === 0) return { label: '晴', kind: 'clear' };
  if (code === 1) return { label: '大致晴', kind: 'clear' };
  if (code === 2) return { label: '局部多云', kind: 'cloudy' };
  if (code === 3) return { label: '阴', kind: 'cloudy' };
  if (code === 45 || code === 48) return { label: '雾', kind: 'fog' };
  if (code >= 51 && code <= 55) return { label: '毛毛雨', kind: 'rain' };
  if (code === 56 || code === 57) return { label: '冻毛毛雨', kind: 'rain' };
  if (code === 61) return { label: '小雨', kind: 'rain' };
  if (code === 63) return { label: '中雨', kind: 'rain' };
  if (code === 65) return { label: '大雨', kind: 'rain' };
  if (code === 66 || code === 67) return { label: '冻雨', kind: 'rain' };
  if (code === 71) return { label: '小雪', kind: 'snow' };
  if (code === 73) return { label: '中雪', kind: 'snow' };
  if (code === 75 || code === 77) return { label: '大雪', kind: 'snow' };
  if (code >= 80 && code <= 82) return { label: code === 80 ? '小阵雨' : code === 81 ? '阵雨' : '强阵雨', kind: 'rain' };
  if (code === 85 || code === 86) return { label: '阵雪', kind: 'snow' };
  if (code === 95) return { label: '雷阵雨', kind: 'storm' };
  if (code === 96 || code === 99) return { label: '雷雨伴冰雹', kind: 'storm' };
  return { label: '多云', kind: 'cloudy' };
}

export function buildOpenMeteoUrl(city: HunanCity): string {
  const params = new URLSearchParams({
    latitude: String(city.latitude),
    longitude: String(city.longitude),
    current: 'temperature_2m,weather_code,wind_speed_10m,is_day',
    timezone: 'Asia/Shanghai',
    forecast_days: '1',
  });
  return `https://api.open-meteo.com/v1/forecast?${params.toString()}`;
}

export function parseOpenMeteo(json: unknown, city: HunanCity, nowMs: number = Date.now()): WeatherReading | null {
  if (!json || typeof json !== 'object') return null;
  const current = (json as { current?: Record<string, unknown> }).current;
  if (!current) return null;
  const temperature = Number(current.temperature_2m);
  const weatherCode = Number(current.weather_code);
  const windSpeed = Number(current.wind_speed_10m);
  if (!Number.isFinite(temperature) || !Number.isFinite(weatherCode)) return null;
  const info = weatherCodeInfo(weatherCode);
  return {
    cityId: city.id,
    cityName: city.name,
    temperature: Math.round(temperature),
    weatherCode,
    label: info.label,
    kind: info.kind,
    windSpeed: Number.isFinite(windSpeed) ? Math.round(windSpeed) : 0,
    isDay: Number(current.is_day) !== 0,
    fetchedAt: nowMs,
  };
}

export function formatLakeWeatherLine(reading: WeatherReading | null, moon: MoonReading): string {
  if (!reading) return '';
  return `此刻湖南${reading.cityName !== '长沙' ? `·${reading.cityName}` : ''} · ${reading.label} ${reading.temperature}°C · ${moon.name}`;
}

export const WEATHER_CACHE_PREFIX = 'liyenia-weather-cache-v1:';
const WEATHER_TTL = 15 * 60 * 1000;

/**
 * 拉取 open-meteo 当前天气：15 分钟内优先用 sessionStorage 缓存；超时 8 秒；失败返回 null，不抛异常。
 * force = true 时跳过缓存重取（仍写缓存）。
 */
export async function fetchLakeWeather(cityId?: string | null, opts: { force?: boolean } = {}): Promise<WeatherReading | null> {
  if (typeof window === 'undefined' || typeof fetch !== 'function') return null;
  const city = cityById(cityId);
  const key = WEATHER_CACHE_PREFIX + city.id;
  if (!opts.force) {
    try {
      const raw = sessionStorage.getItem(key);
      if (raw) {
        const cached = JSON.parse(raw) as WeatherReading;
        if (cached && cached.cityId === city.id && Number.isFinite(cached.fetchedAt) && Date.now() - cached.fetchedAt < WEATHER_TTL && Number.isFinite(cached.temperature)) {
          return cached;
        }
      }
    } catch {}
  }
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), 8000);
  try {
    const res = await fetch(buildOpenMeteoUrl(city), { signal: controller.signal, credentials: 'omit', referrerPolicy: 'no-referrer' });
    if (!res.ok) return null;
    const json = await res.json();
    const reading = parseOpenMeteo(json, city);
    if (!reading) return null;
    try { sessionStorage.setItem(key, JSON.stringify(reading)); } catch {}
    return reading;
  } catch {
    return null;
  } finally {
    window.clearTimeout(timer);
  }
}
