package com.virtualtryon.recommendation.dto;

import lombok.*;

@Data @Builder @NoArgsConstructor @AllArgsConstructor
public class ProductRecommendation {
    private int rank; private String productId; private String name; private String imageUrl;
    private String platform; private double price; private double originalPrice;
    private int discount; private String affiliateLink; private boolean inStock;
    private double rating; private int reviews; private double similarity;
}
