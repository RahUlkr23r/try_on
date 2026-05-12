package com.virtualtryon.user.dto;

import lombok.*; @Data @Builder @NoArgsConstructor @AllArgsConstructor
public class SubscriptionResponse {
    private String subscriptionId; private String plan; private String status;
    private double priceInr; private String billingCycleStart; private String billingCycleEnd;
    private boolean autoRenew; private int tryOnsLimit; private int storageGb;
}
