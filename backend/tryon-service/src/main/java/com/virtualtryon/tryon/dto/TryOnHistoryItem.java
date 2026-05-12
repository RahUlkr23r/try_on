package com.virtualtryon.tryon.dto;

import lombok.*; @Data @Builder @NoArgsConstructor @AllArgsConstructor
public class TryOnHistoryItem {
    private String jobId; private String clothingName; private String clothingImageUrl;
    private String resultImageUrl; private String createdAt; private double qualityScore;
    private boolean isBookmarked;
}
