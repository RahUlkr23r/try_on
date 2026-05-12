package com.virtualtryon.payment.dto;

import lombok.*; @Data @Builder @NoArgsConstructor @AllArgsConstructor
public class InvoiceResponse {
    private String id; private String invoiceNumber; private double amount; private double tax;
    private double total; private String status; private String issueDate; private String pdfUrl;
}
