package com.virtualtryon.recommendation.controller;

import com.virtualtryon.common.dto.ApiResponse;
import com.virtualtryon.recommendation.dto.*;
import com.virtualtryon.recommendation.service.RecommendationEngine;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.UUID;

@RestController
@RequestMapping("/recommendations")
@RequiredArgsConstructor
@Tag(name = "Recommendations", description = "Product recommendation engine")
public class RecommendationController {

    private final RecommendationEngine engine;

    @PostMapping("/generate")
    @Operation(summary = "Generate product recommendations from try-on result")
    public ResponseEntity<ApiResponse<RecommendationResponse>> generate(
            @RequestAttribute("userId") UUID userId,
            @RequestBody GenerateRequest request) {
        return ResponseEntity.ok(ApiResponse.ok(engine.generateRecommendations(userId, request)));
    }

    @GetMapping("/trending")
    @Operation(summary = "Get trending items")
    public ResponseEntity<ApiResponse<List<ProductRecommendation>>> trending(
            @RequestParam(defaultValue = "week") String period,
            @RequestParam(defaultValue = "20") int limit) {
        return ResponseEntity.ok(ApiResponse.ok(engine.getTrending(period, limit)));
    }

    @PostMapping("/{productId}/feedback")
    @Operation(summary = "Submit recommendation feedback")
    public ResponseEntity<ApiResponse<Void>> feedback(
            @RequestAttribute("userId") UUID userId,
            @PathVariable String productId,
            @RequestBody FeedbackRequest request) {
        engine.recordFeedback(userId, productId, request);
        return ResponseEntity.ok(ApiResponse.ok(null, "Feedback recorded"));
    }
}
