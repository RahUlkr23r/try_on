package com.virtualtryon.recommendation.service;

import com.virtualtryon.recommendation.dto.*;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.stereotype.Service;

import java.time.Instant;
import java.util.*;
import java.util.concurrent.TimeUnit;

@Slf4j
@Service
@RequiredArgsConstructor
public class RecommendationEngine {

    private final StringRedisTemplate redisTemplate;

    public RecommendationResponse generateRecommendations(UUID userId, GenerateRequest request) {
        // Check cache first
        String cacheKey = "recommendations:" + request.getJobId();
        String cached = redisTemplate.opsForValue().get(cacheKey);
        // In production, deserialize cached JSON

        // Generate mock recommendations (in production: CLIP embedding → Milvus search → external APIs)
        List<ProductRecommendation> recommendations = new ArrayList<>();
        String[] platforms = {"flipkart", "myntra", "ajio"};
        String[] names = {"Blue Denim Shirt", "Slim Fit Chinos", "Cotton T-Shirt", "Casual Jacket",
                "Printed Kurta", "Formal Blazer", "Sports Polo", "Linen Shirt", "Track Pants", "Hoodie"};

        Random rand = new Random(request.getJobId().hashCode());
        int count = Math.min(request.getLimit(), names.length);

        for (int i = 0; i < count; i++) {
            String platform = platforms[rand.nextInt(platforms.length)];
            double price = 500 + rand.nextInt(3000);
            double originalPrice = price * (1 + rand.nextDouble() * 0.5);

            recommendations.add(ProductRecommendation.builder()
                    .rank(i + 1)
                    .productId(platform + "_sku_" + UUID.randomUUID().toString().substring(0, 8))
                    .name(names[i])
                    .imageUrl("https://placeholder.co/400x500?text=" + names[i].replace(" ", "+"))
                    .platform(platform)
                    .price(price)
                    .originalPrice(originalPrice)
                    .discount((int) ((1 - price / originalPrice) * 100))
                    .affiliateLink("https://affiliate." + platform + ".com/click/" + UUID.randomUUID())
                    .inStock(rand.nextDouble() > 0.1)
                    .rating(3.5 + rand.nextDouble() * 1.5)
                    .reviews(50 + rand.nextInt(500))
                    .similarity(0.7 + rand.nextDouble() * 0.25)
                    .build());
        }

        // Sort by similarity
        recommendations.sort(Comparator.comparingDouble(ProductRecommendation::getSimilarity).reversed());
        for (int i = 0; i < recommendations.size(); i++) recommendations.get(i).setRank(i + 1);

        // Cache for 1 hour
        try {
            redisTemplate.opsForValue().set(cacheKey, "cached", 1, TimeUnit.HOURS);
        } catch (Exception e) {
            log.warn("Redis cache write failed: {}", e.getMessage());
        }

        return RecommendationResponse.builder()
                .queryJobId(request.getJobId())
                .recommendations(recommendations)
                .total(recommendations.size())
                .generatedAt(Instant.now().toString())
                .build();
    }

    public List<ProductRecommendation> getTrending(String period, int limit) {
        // In production: aggregate from MongoDB events collection
        List<ProductRecommendation> trending = new ArrayList<>();
        String[] trendingNames = {"White T-Shirt", "Black Jeans", "Blue Kurta", "Red Dress", "Green Jacket"};
        for (int i = 0; i < Math.min(limit, trendingNames.length); i++) {
            trending.add(ProductRecommendation.builder()
                    .rank(i + 1).productId("trending_" + i).name(trendingNames[i])
                    .imageUrl("https://placeholder.co/400x500?text=" + trendingNames[i].replace(" ", "+"))
                    .platform("catalog").price(999 + i * 200).similarity(0.9 - i * 0.05)
                    .rating(4.5).reviews(1000 + i * 500).inStock(true).build());
        }
        return trending;
    }

    public void recordFeedback(UUID userId, String productId, FeedbackRequest request) {
        log.info("Feedback recorded: user={}, product={}, action={}", userId, productId, request.getAction());
        // In production: save to MongoDB recommendations collection with user_feedback field
    }
}
