package com.virtualtryon.payment.dto;

import lombok.*; @Data @Builder @NoArgsConstructor @AllArgsConstructor
public class PaymentVerifyResponse {
    private String paymentId; private String status; private long amount; private String plan; private String renewalDate;
}
