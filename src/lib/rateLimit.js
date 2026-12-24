// Límite de peticiones en memoria (ventana fija). Suficiente para una instancia;
// si se escala a varios procesos habría que moverlo a Redis o similar.
const buckets = new Map();

export function rateLimit(key, limit, windowMs) {
  const now = Date.now();

  if (buckets.size > 5000) {
    for (const [k, v] of buckets) {
      if (now > v.reset) buckets.delete(k);
    }
  }

  const entry = buckets.get(key);
  if (!entry || now > entry.reset) {
    buckets.set(key, { count: 1, reset: now + windowMs });
    return true;
  }

  entry.count += 1;
  return entry.count <= limit;
}
