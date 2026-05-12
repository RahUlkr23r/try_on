package com.virtualtryon.tryon.dto;

import lombok.*; @Data @Builder @NoArgsConstructor @AllArgsConstructor
public class TryOnJobResponse {
    private String jobId; private String status; private String message;
    private int estimatedWaitTime; private String resultImageUrl;
    private String thumbnailUrl; private double qualityScore; private double confidence;
    private String createdAt; private String completedAt;
}
