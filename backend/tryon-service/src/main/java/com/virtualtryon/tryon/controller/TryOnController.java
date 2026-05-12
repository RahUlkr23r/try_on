package com.virtualtryon.tryon.controller;

import com.virtualtryon.common.dto.ApiResponse;
import com.virtualtryon.common.dto.PagedResponse;
import com.virtualtryon.tryon.dto.*;
import com.virtualtryon.tryon.service.TryOnService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartFile;

import java.util.UUID;

@RestController
@RequestMapping("/tryon")
@RequiredArgsConstructor
@Tag(name = "Try-On", description = "Virtual try-on processing endpoints")
public class TryOnController {

    private final TryOnService tryOnService;

    @PostMapping(value = "/process", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    @Operation(summary = "Start a new try-on job")
    public ResponseEntity<ApiResponse<TryOnJobResponse>> startTryOn(
            @RequestAttribute("userId") UUID userId,
            @RequestAttribute("tenantId") UUID tenantId,
            @RequestParam("image") MultipartFile image,
            @RequestParam("clothing_id") String clothingId,
            @RequestParam(value = "gender", required = false) String gender) {

        TryOnJobResponse job = tryOnService.createJob(userId, tenantId, image, clothingId, gender);
        return ResponseEntity.status(HttpStatus.ACCEPTED)
                .body(ApiResponse.ok(job, "Try-on job queued for processing"));
    }

    @GetMapping("/jobs/{jobId}")
    @Operation(summary = "Get job status")
    public ResponseEntity<ApiResponse<TryOnJobResponse>> getJobStatus(
            @RequestAttribute("userId") UUID userId,
            @PathVariable String jobId) {
        return ResponseEntity.ok(ApiResponse.ok(tryOnService.getJob(userId, jobId)));
    }

    @GetMapping("/history")
    @Operation(summary = "Get try-on history")
    public ResponseEntity<ApiResponse<PagedResponse<TryOnHistoryItem>>> getHistory(
            @RequestAttribute("userId") UUID userId,
            @RequestParam(defaultValue = "0") int offset,
            @RequestParam(defaultValue = "20") int limit) {
        return ResponseEntity.ok(ApiResponse.ok(tryOnService.getHistory(userId, offset, limit)));
    }

    @DeleteMapping("/history/{jobId}")
    @Operation(summary = "Delete a try-on result")
    public ResponseEntity<ApiResponse<Void>> deleteTryOn(
            @RequestAttribute("userId") UUID userId,
            @PathVariable String jobId) {
        tryOnService.deleteJob(userId, jobId);
        return ResponseEntity.ok(ApiResponse.ok(null, "Deleted"));
    }

    @PostMapping("/results/{jobId}/bookmark")
    @Operation(summary = "Bookmark a try-on result")
    public ResponseEntity<ApiResponse<Void>> bookmark(
            @RequestAttribute("userId") UUID userId,
            @PathVariable String jobId) {
        tryOnService.toggleBookmark(userId, jobId);
        return ResponseEntity.ok(ApiResponse.ok(null, "Bookmark toggled"));
    }

    @GetMapping("/clothing/catalog")
    @Operation(summary = "Browse clothing catalog")
    public ResponseEntity<ApiResponse<PagedResponse<CatalogItemResponse>>> getCatalog(
            @RequestParam(required = false) String category,
            @RequestParam(defaultValue = "1") int page,
            @RequestParam(defaultValue = "20") int limit) {
        return ResponseEntity.ok(ApiResponse.ok(tryOnService.getCatalog(category, page, limit)));
    }

    @PostMapping(value = "/clothing/upload", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    @Operation(summary = "Upload custom clothing")
    public ResponseEntity<ApiResponse<CatalogItemResponse>> uploadClothing(
            @RequestAttribute("userId") UUID userId,
            @RequestParam("image") MultipartFile image,
            @RequestParam("name") String name,
            @RequestParam("category") String category) {
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(ApiResponse.ok(tryOnService.uploadCustomClothing(userId, image, name, category)));
    }
}
