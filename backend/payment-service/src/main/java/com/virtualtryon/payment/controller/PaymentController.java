package com.virtualtryon.payment.controller;

import com.virtualtryon.common.dto.ApiResponse;
import com.virtualtryon.payment.dto.*;
import com.virtualtryon.payment.service.PaymentService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.Map;
import java.util.UUID;

@RestController
@RequestMapping("/payments")
@RequiredArgsConstructor
@Tag(name = "Payments", description = "Razorpay payment and subscription management")
public class PaymentController {

    private final PaymentService paymentService;

    @PostMapping("/create-order")
    @Operation(summary = "Create Razorpay order")
    public ResponseEntity<ApiResponse<OrderResponse>> createOrder(
            @RequestAttribute("userId") UUID userId,
            @Valid @RequestBody CreateOrderRequest request) {
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(ApiResponse.ok(paymentService.createOrder(userId, request)));
    }

    @PostMapping("/verify")
    @Operation(summary = "Verify Razorpay payment")
    public ResponseEntity<ApiResponse<PaymentVerifyResponse>> verifyPayment(
            @RequestAttribute("userId") UUID userId,
            @Valid @RequestBody VerifyPaymentRequest request) {
        return ResponseEntity.ok(ApiResponse.ok(paymentService.verifyPayment(userId, request)));
    }

    @GetMapping("/invoices")
    @Operation(summary = "Get invoices")
    public ResponseEntity<ApiResponse<List<InvoiceResponse>>> getInvoices(
            @RequestAttribute("userId") UUID userId) {
        return ResponseEntity.ok(ApiResponse.ok(paymentService.getInvoices(userId)));
    }

    @PostMapping("/webhook/razorpay")
    @Operation(summary = "Razorpay webhook receiver")
    public ResponseEntity<Map<String, String>> handleWebhook(
            @RequestBody String payload,
            @RequestHeader("X-Razorpay-Signature") String signature) {
        paymentService.handleWebhook(payload, signature);
        return ResponseEntity.ok(Map.of("status", "ok"));
    }
}
