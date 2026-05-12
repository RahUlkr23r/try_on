package com.virtualtryon.admin.dto;

import lombok.*; import java.util.List; import java.util.Map;

@Data @Builder @NoArgsConstructor @AllArgsConstructor
public class RevenueStats {
    private double totalRevenue; private double mrr; private double arpu;
    private int paidUsers; private int freeUsers;
    private List<DailyRevenue> dailyRevenue;
    private Map<String, Integer> planDistribution;

    @Data @Builder @NoArgsConstructor @AllArgsConstructor
    public static class DailyRevenue { private String date; private double amount; private int transactions; }
}
