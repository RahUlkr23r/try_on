package com.virtualtryon.user.controller;

import com.virtualtryon.common.dto.ApiResponse;
import com.virtualtryon.user.dto.*;
import com.virtualtryon.user.service.UserProfileService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.UUID;

@RestController
@RequestMapping("/users")
@RequiredArgsConstructor
@Tag(name = "Users", description = "User profile and subscription management")
public class UserController {

    private final UserProfileService userProfileService;

    @GetMapping("/me")
    @Operation(summary = "Get current user profile")
    public ResponseEntity<ApiResponse<UserProfileResponse>> getProfile(@RequestAttribute("userId") UUID userId) {
        return ResponseEntity.ok(ApiResponse.ok(userProfileService.getProfile(userId)));
    }

    @PutMapping("/me")
    @Operation(summary = "Update user profile")
    public ResponseEntity<ApiResponse<UserProfileResponse>> updateProfile(
            @RequestAttribute("userId") UUID userId,
            @Valid @RequestBody UpdateProfileRequest request) {
        return ResponseEntity.ok(ApiResponse.ok(userProfileService.updateProfile(userId, request)));
    }

    @GetMapping("/me/subscription")
    @Operation(summary = "Get subscription details")
    public ResponseEntity<ApiResponse<SubscriptionResponse>> getSubscription(@RequestAttribute("userId") UUID userId) {
        return ResponseEntity.ok(ApiResponse.ok(userProfileService.getSubscription(userId)));
    }

    @GetMapping("/me/usage")
    @Operation(summary = "Get usage statistics")
    public ResponseEntity<ApiResponse<UsageResponse>> getUsage(@RequestAttribute("userId") UUID userId) {
        return ResponseEntity.ok(ApiResponse.ok(userProfileService.getUsage(userId)));
    }

    @DeleteMapping("/me")
    @Operation(summary = "Soft-delete user account")
    public ResponseEntity<ApiResponse<Void>> deleteAccount(@RequestAttribute("userId") UUID userId) {
        userProfileService.softDelete(userId);
        return ResponseEntity.ok(ApiResponse.ok(null, "Account deleted successfully"));
    }
}
