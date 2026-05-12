package com.virtualtryon.payment.dto;

import jakarta.validation.constraints.NotBlank;
import lombok.Data;

@Data
public class CreateOrderRequest {
    @NotBlank private String planId;
    private String promoCode;
}
