package com.virtualtryon.admin.controller;

import com.virtualtryon.common.dto.ApiResponse;
import com.virtualtryon.admin.dto.*;
import com.virtualtryon.admin.service.AdminDashboardService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.UUID;

@RestController
@RequestMapping("/admin")
@RequiredArgsConstructor
@Tag(name = "Admin", description = "Admin dashboard and management")
public class AdminController {

    private final AdminDashboardService dashboardService;

    @GetMapping("/dashboard")
    @Operation(summary = "Get dashboard stats")
    public ResponseEntity<ApiResponse<DashboardStats>> getStats() {
        return ResponseEntity.ok(ApiResponse.ok(dashboardService.getDashboardStats()));
    }

    @GetMapping("/users")
    @Operation(summary = "List all users (admin)")
    public ResponseEntity<ApiResponse<List<AdminUserView>>> listUsers(
            @RequestParam(defaultValue = "1") int page,
            @RequestParam(defaultValue = "20") int limit,
            @RequestParam(required = false) String search) {
        return ResponseEntity.ok(ApiResponse.ok(dashboardService.listUsers(page, limit, search)));
    }

    @PutMapping("/users/{userId}/status")
    @Operation(summary = "Ban/unban user")
    public ResponseEntity<ApiResponse<Void>> updateUserStatus(
            @PathVariable UUID userId,
            @RequestBody UserStatusUpdate update) {
        dashboardService.updateUserStatus(userId, update);
        return ResponseEntity.ok(ApiResponse.ok(null, "User status updated"));
    }

    @GetMapping("/audit-logs")
    @Operation(summary = "Get audit logs")
    public ResponseEntity<ApiResponse<List<AuditLogEntry>>> getAuditLogs(
            @RequestParam(defaultValue = "1") int page,
            @RequestParam(defaultValue = "50") int limit) {
        return ResponseEntity.ok(ApiResponse.ok(dashboardService.getAuditLogs(page, limit)));
    }

    @GetMapping("/revenue")
    @Operation(summary = "Get revenue analytics")
    public ResponseEntity<ApiResponse<RevenueStats>> getRevenue(
            @RequestParam(defaultValue = "30") int days) {
        return ResponseEntity.ok(ApiResponse.ok(dashboardService.getRevenueStats(days)));
    }
}
