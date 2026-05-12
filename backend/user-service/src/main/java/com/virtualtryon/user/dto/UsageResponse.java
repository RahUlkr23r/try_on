package com.virtualtryon.user.dto;

import lombok.*; @Data @Builder @NoArgsConstructor @AllArgsConstructor
public class UsageResponse {
    private PeriodInfo period; private ResourceUsage tryOns; private ResourceUsage storage; private ResourceUsage apiCalls;

    @Data @Builder @NoArgsConstructor @AllArgsConstructor
    public static class PeriodInfo { private String start; private String end; private int daysRemaining; }

    @Data @Builder @NoArgsConstructor @AllArgsConstructor
    public static class ResourceUsage { private int used; private int limit; private double percentage; }
}
