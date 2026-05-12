package com.virtualtryon.payment.service;

import com.virtualtryon.common.exception.BadRequestException;
import com.virtualtryon.payment.dto.*;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.*;

@Slf4j
@Service
@RequiredArgsConstructor
public class PaymentService {

    private final JdbcTemplate jdbcTemplate;

    @Value("${razorpay.key-id:rzp_test_dummy}")
    private String razorpayKeyId;

    @Value("${razorpay.key-secret:dummy_secret}")
    private String razorpayKeySecret;

    @Value("${razorpay.webhook-secret:webhook_secret}")
    private String webhookSecret;

    private static final UUID DEFAULT_TENANT = UUID.fromString("00000000-0000-0000-0000-000000000001");

    @Transactional
    public OrderResponse createOrder(UUID userId, CreateOrderRequest request) {
        // Get plan details
        Map<String, Object> plan = jdbcTemplate.queryForMap(
                "SELECT * FROM subscription_plans WHERE slug = ? AND is_active = true", request.getPlanId()
        );

        long amountPaise = ((Number) plan.get("price_inr")).longValue() * 100;
        String orderId = UUID.randomUUID().toString();
        String razorpayOrderId = "order_" + orderId.substring(0, 14); // Simulated

        // Apply promo code if present
        if (request.getPromoCode() != null && !request.getPromoCode().isEmpty()) {
            try {
                Map<String, Object> promo = jdbcTemplate.queryForMap(
                        "SELECT * FROM promotions WHERE code = ? AND is_active = true AND valid_from <= NOW() AND valid_until >= NOW()",
                        request.getPromoCode()
                );
                String discountType = (String) promo.get("discount_type");
                double discountValue = ((Number) promo.get("discount_value")).doubleValue();

                if ("percentage".equals(discountType)) {
                    amountPaise = (long) (amountPaise * (1 - discountValue / 100));
                } else {
                    amountPaise = Math.max(0, amountPaise - (long) (discountValue * 100));
                }
                log.info("Applied promo code: {} → discount to {} paise", request.getPromoCode(), amountPaise);
            } catch (Exception e) {
                log.warn("Invalid promo code: {}", request.getPromoCode());
            }
        }

        // Store payment record
        jdbcTemplate.update(
                "INSERT INTO payments (id, user_id, tenant_id, razorpay_order_id, amount_paise, currency, status) " +
                "VALUES (?::uuid, ?::uuid, ?::uuid, ?, ?, 'INR', 'pending')",
                orderId, userId.toString(), DEFAULT_TENANT.toString(), razorpayOrderId, amountPaise
        );

        return OrderResponse.builder()
                .orderId(orderId)
                .amount(amountPaise)
                .currency("INR")
                .status("created")
                .razorpayOrderId(razorpayOrderId)
                .expiresAt(Instant.now().plus(30, ChronoUnit.MINUTES).toString())
                .build();
    }

    @Transactional
    public PaymentVerifyResponse verifyPayment(UUID userId, VerifyPaymentRequest request) {
        // Verify signature (HMAC SHA256)
        String generatedSignature = generateSignature(
                request.getRazorpayOrderId() + "|" + request.getRazorpayPaymentId(),
                razorpayKeySecret
        );

        if (!generatedSignature.equals(request.getRazorpaySignature())) {
            throw new BadRequestException("Invalid payment signature");
        }

        // Update payment status
        jdbcTemplate.update(
                "UPDATE payments SET status = 'captured', razorpay_payment_id = ?, captured_at = NOW(), updated_at = NOW() " +
                "WHERE razorpay_order_id = ? AND user_id = ?::uuid",
                request.getRazorpayPaymentId(), request.getRazorpayOrderId(), userId.toString()
        );

        // Activate subscription (using the first available plan for simplicity)
        jdbcTemplate.update(
                "INSERT INTO user_subscriptions (user_id, plan_id, tenant_id, status, started_at, renewal_date) " +
                "VALUES (?::uuid, (SELECT plan_id FROM payments p JOIN subscription_plans sp ON true WHERE p.razorpay_order_id = ? LIMIT 1), " +
                "?::uuid, 'active', NOW(), NOW() + INTERVAL '30 days') " +
                "ON CONFLICT (user_id, tenant_id) DO UPDATE SET status = 'active', renewal_date = NOW() + INTERVAL '30 days', updated_at = NOW()",
                userId.toString(), request.getRazorpayOrderId(), DEFAULT_TENANT.toString()
        );

        return PaymentVerifyResponse.builder()
                .paymentId(request.getRazorpayPaymentId())
                .status("captured")
                .plan("pro")
                .renewalDate(Instant.now().plus(30, ChronoUnit.DAYS).toString())
                .build();
    }

    public List<InvoiceResponse> getInvoices(UUID userId) {
        return jdbcTemplate.query(
                "SELECT * FROM invoices WHERE user_id = ?::uuid ORDER BY created_at DESC LIMIT 20",
                (rs, i) -> InvoiceResponse.builder()
                        .id(rs.getString("id"))
                        .invoiceNumber(rs.getString("invoice_number"))
                        .amount(rs.getDouble("amount_inr"))
                        .tax(rs.getDouble("tax_amount"))
                        .total(rs.getDouble("total_amount"))
                        .status(rs.getString("status"))
                        .issueDate(rs.getString("issue_date"))
                        .pdfUrl(rs.getString("pdf_url"))
                        .build(),
                userId.toString()
        );
    }

    public void handleWebhook(String payload, String signature) {
        String computed = generateSignature(payload, webhookSecret);
        if (!computed.equals(signature)) {
            log.warn("Invalid webhook signature");
            throw new BadRequestException("Invalid webhook signature");
        }
        log.info("Razorpay webhook received and verified");
        // TODO: Parse event and handle payment.captured, subscription.activated, etc.
    }

    private String generateSignature(String data, String secret) {
        try {
            Mac mac = Mac.getInstance("HmacSHA256");
            mac.init(new SecretKeySpec(secret.getBytes(), "HmacSHA256"));
            byte[] hash = mac.doFinal(data.getBytes());
            return HexFormat.of().formatHex(hash);
        } catch (Exception e) {
            throw new RuntimeException("HMAC generation failed", e);
        }
    }
}
