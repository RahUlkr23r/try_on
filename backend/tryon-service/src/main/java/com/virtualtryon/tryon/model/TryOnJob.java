package com.virtualtryon.tryon.model;

import lombok.*;
import org.springframework.data.annotation.Id;
import org.springframework.data.mongodb.core.index.CompoundIndex;
import org.springframework.data.mongodb.core.mapping.Document;

import java.time.Instant;
import java.util.List;
import java.util.Map;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
@Document(collection = "tryon_jobs")
@CompoundIndex(name = "user_created", def = "{'userId': 1, 'createdAt': -1}")
@CompoundIndex(name = "status_created", def = "{'status': 1, 'createdAt': -1}")
public class TryOnJob {

    @Id
    private String id;
    private String jobId;
    private String userId;
    private String tenantId;
    private String status; // pending, processing, completed, failed, cancelled

    private InputData input;
    private ProcessingData processing;
    private ResultData result;
    private ErrorData error;
    private Map<String, Object> metadata;

    @Builder.Default
    private Instant createdAt = Instant.now();
    private Instant startedAt;
    private Instant completedAt;

    @Data @Builder @NoArgsConstructor @AllArgsConstructor
    public static class InputData {
        private String imageUrl;
        private String imageS3Key;
        private String clothingItemId;
        private String clothingImageUrl;
    }

    @Data @Builder @NoArgsConstructor @AllArgsConstructor
    public static class ProcessingData {
        private String segmentationMask;
        private List<Map<String, Double>> poseLandmarks;
        private Map<String, Object> clothWarping;
        private long processingTimeMs;
        private String gpuUsed;
    }

    @Data @Builder @NoArgsConstructor @AllArgsConstructor
    public static class ResultData {
        private String imageUrl;
        private String thumbnailUrl;
        private String maskUrl;
        private double confidence;
        private double qualityScore;
    }

    @Data @Builder @NoArgsConstructor @AllArgsConstructor
    public static class ErrorData {
        private String code;
        private String message;
        private String traceback;
    }
}
