package com.virtualtryon.admin.dto;

import lombok.*; @Data @Builder @NoArgsConstructor @AllArgsConstructor
public class DashboardStats {
    private long totalUsers; private long activeUsers; private long tryOnsToday;
    private long tryOnsMonth; private double revenueMonth; private long pendingJobs;
    private double avgProcessingTime; private double systemHealth;
}
