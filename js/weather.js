// Thời tiết miễn phí từ Open-Meteo (không cần đăng ký, không cần key)
const cache = new Map();

export async function searchCity(name) {
  const url = `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(name)}&count=6&language=vi&format=json`;
  const r = await fetch(url);
  if (!r.ok) throw new Error('Không tìm được thành phố');
  const j = await r.json();
  return (j.results || []).map(x => ({
    name: x.name, lat: x.latitude, lon: x.longitude,
    label: [x.name, x.admin1, x.country].filter(Boolean).join(', '),
  }));
}

// Trả về mảng ngày: {date, tmax, tmin, feels, rain, code, desc, icon}
export async function forecast(loc, days = 16) {
  if (!loc) return [];
  const key = `${loc.lat},${loc.lon}`;
  const hit = cache.get(key);
  if (hit && Date.now() - hit.t < 30 * 60 * 1000) return hit.d;
  const url = `https://api.open-meteo.com/v1/forecast?latitude=${loc.lat}&longitude=${loc.lon}` +
    `&daily=weather_code,temperature_2m_max,temperature_2m_min,apparent_temperature_max,precipitation_probability_max,uv_index_max` +
    `&timezone=auto&forecast_days=${days}`;
  const r = await fetch(url);
  if (!r.ok) throw new Error('Không lấy được thời tiết');
  const j = await r.json();
  const d = j.daily.time.map((date, i) => {
    const code = j.daily.weather_code[i];
    const w = describe(code);
    return {
      date,
      tmax: Math.round(j.daily.temperature_2m_max[i]),
      tmin: Math.round(j.daily.temperature_2m_min[i]),
      feels: Math.round(j.daily.apparent_temperature_max[i]),
      rain: j.daily.precipitation_probability_max?.[i] ?? 0,
      uv: j.daily.uv_index_max?.[i] ?? 0,
      code, desc: w.desc, icon: w.icon,
    };
  });
  cache.set(key, { t: Date.now(), d });
  return d;
}

function describe(code) {
  if (code === 0) return { desc: 'Trời quang', icon: '☀️' };
  if (code <= 2) return { desc: 'Ít mây', icon: '🌤️' };
  if (code === 3) return { desc: 'Nhiều mây', icon: '☁️' };
  if (code <= 48) return { desc: 'Sương mù', icon: '🌫️' };
  if (code <= 57) return { desc: 'Mưa phùn', icon: '🌦️' };
  if (code <= 67) return { desc: 'Mưa', icon: '🌧️' };
  if (code <= 77) return { desc: 'Tuyết', icon: '❄️' };
  if (code <= 82) return { desc: 'Mưa rào', icon: '🌧️' };
  return { desc: 'Dông', icon: '⛈️' };
}

// Đổi nhiệt độ thành "mức" để phối đồ
export function climate(day) {
  if (!day) return { level: 'warm', temp: 27, rain: 0, label: 'Chưa có thời tiết' };
  const t = (day.tmax + day.tmin) / 2 + 2; // nhiệt độ ban ngày khi ra đường
  let level = 'hot';
  if (t < 17) level = 'cold';
  else if (t < 22) level = 'cool';
  else if (t < 28) level = 'warm';
  return { level, temp: Math.round(t), rain: day.rain, uv: day.uv, label: `${day.icon} ${day.tmin}–${day.tmax}°C, ${day.desc}${day.rain >= 40 ? `, ${day.rain}% mưa` : ''}` };
}
