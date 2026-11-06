export function createEmbeddingCache(createEmbedding, maxEntries = 100) {
  const cache = new Map();

  return async function cachedEmbedding(text) {
    if (cache.has(text)) {
      const value = cache.get(text);
      cache.delete(text);
      cache.set(text, value);
      return value;
    }

    const value = await createEmbedding(text);
    cache.set(text, value);
    if (cache.size > maxEntries) cache.delete(cache.keys().next().value);
    return value;
  };
}
