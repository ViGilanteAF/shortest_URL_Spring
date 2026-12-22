package com.vigilanteaf.shortesturl.shorturl;

import java.time.Duration;
import java.util.Optional;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.stereotype.Component;


@Component
public class ShortestUrlCache {

    private final StringRedisTemplate redisTemplate;
    private final ShortestUrlProperties properties;
    private final boolean cacheEnabled;

    public ShortestUrlCache(
        StringRedisTemplate redisTemplate,
        ShortestUrlProperties properties,
        @Value("${shortest-url.cache-enabled:true}") boolean cacheEnabled
    ) {
        this.redisTemplate = redisTemplate;
        this.properties = properties;
        this.cacheEnabled = cacheEnabled;
    }

    public Optional<String> findOriginalUrl(String key) {
        if (!cacheEnabled) {
            return Optional.empty();
        }
        return Optional.ofNullable(redisTemplate.opsForValue().get(key));
    }

    public void saveOriginalUrl(String key, String originalUrl) {
        if (!cacheEnabled) {
            return;
        }
        Duration ttl = Duration.ofSeconds(properties.cacheTtlSeconds());
        redisTemplate.opsForValue().set(key, originalUrl, ttl);
    }
}
