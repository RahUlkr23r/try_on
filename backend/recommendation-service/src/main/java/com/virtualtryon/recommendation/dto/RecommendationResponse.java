package com.virtualtryon.recommendation.dto;

import lombok.*; import java.util.List;

@Data @Builder @NoArgsConstructor @AllArgsConstructor
public class RecommendationResponse {
    private String queryJobId;
    private List<ProductRecommendation> recommendations;
    private int total;
    private String generatedAt;
}
