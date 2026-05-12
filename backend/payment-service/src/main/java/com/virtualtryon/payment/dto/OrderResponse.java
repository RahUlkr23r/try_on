package com.virtualtryon.payment.dto;

import lombok.*; @Data @Builder @NoArgsConstructor @AllArgsConstructor
public class OrderResponse {
    private String orderId; private long amount; private String currency;
    private String status; private String razorpayOrderId; private String expiresAt;
}
