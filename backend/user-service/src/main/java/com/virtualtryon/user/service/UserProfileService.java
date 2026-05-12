package com.virtualtryon.user.service;

import com.virtualtryon.common.exception.ResourceNotFoundException;
import com.virtualtryon.user.dto.*;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDate;
import java.time.temporal.ChronoUnit;
import java.util.Map;
import java.util.UUID;

@Slf4j
@Service
@RequiredArgsConstructor
public class UserProfileService {

    private final JdbcTemplate jdbcTemplate;

    public UserProfileResponse getProfile(UUID userId) {
        return jdbcTemplate.queryForObject(
                "SELECT u.*, COALESCE(sp.slug, 'free') as tier FROM users u " +
                "LEFT JOIN user_subscriptions us ON u.id = us.user_id AND us.status = 'active' " +
                "LEFT JOIN subscription_plans sp ON us.plan_id = sp.id " +
                "WHERE u.id = ? AND u.is_active = true",
                (rs, i) -> UserProfileResponse.builder()
                        .id(rs.getString("id"))
                        .email(rs.getString("email"))
                        .username(rs.getString("username"))
                        .firstName(rs.getString("first_name"))
                        .lastName(rs.getString("last_name"))
                        .phone(rs.getString("phone"))
                        .profileImageUrl(rs.getString("profile_image_url"))
                        .bio(rs.getString("bio"))
                        .gender(rs.getString("gender"))
                        .subscriptionTier(rs.getString("tier"))
                        .createdAt(rs.getString("created_at"))
                        .build(),
                userId
        );
    }

    @Transactional
    public UserProfileResponse updateProfile(UUID userId, UpdateProfileRequest req) {
        int updated = jdbcTemplate.update(
                "UPDATE users SET first_name = COALESCE(?, first_name), last_name = COALESCE(?, last_name), " +
                "phone = COALESCE(?, phone), profile_image_url = COALESCE(?, profile_image_url), " +
                "bio = COALESCE(?, bio), gender = COALESCE(?, gender), updated_at = CURRENT_TIMESTAMP " +
                "WHERE id = ? AND is_active = true",
                req.getFirstName(), req.getLastName(), req.getPhone(),
                req.getProfileImageUrl(), req.getBio(), req.getGender(), userId
        );
        if (updated == 0) throw new ResourceNotFoundException("User", userId.toString());
        return getProfile(userId);
    }

    public SubscriptionResponse getSubscription(UUID userId) {
        try {
            return jdbcTemplate.queryForObject(
                    "SELECT us.*, sp.name as plan_name, sp.slug, sp.price_inr, sp.try_ons_per_month, sp.storage_gb " +
                    "FROM user_subscriptions us JOIN subscription_plans sp ON us.plan_id = sp.id " +
                    "WHERE us.user_id = ? AND us.status = 'active'",
                    (rs, i) -> SubscriptionResponse.builder()
                            .subscriptionId(rs.getString("id"))
                            .plan(rs.getString("slug"))
                            .status(rs.getString("status"))
                            .priceInr(rs.getDouble("price_inr"))
                            .autoRenew(rs.getBoolean("auto_renew"))
                            .tryOnsLimit(rs.getInt("try_ons_per_month"))
                            .storageGb(rs.getInt("storage_gb"))
                            .build(),
                    userId
            );
        } catch (Exception e) {
            return SubscriptionResponse.builder().plan("free").status("active")
                    .priceInr(0).tryOnsLimit(5).storageGb(1).autoRenew(false).build();
        }
    }

    public UsageResponse getUsage(UUID userId) {
        LocalDate now = LocalDate.now();
        LocalDate start = now.withDayOfMonth(1);
        LocalDate end = start.plusMonths(1).minusDays(1);
        long daysRemaining = ChronoUnit.DAYS.between(now, end);

        try {
            Map<String, Object> row = jdbcTemplate.queryForMap(
                    "SELECT try_ons_used, try_ons_limit, storage_used_mb, storage_limit_mb, api_calls_used, api_calls_limit " +
                    "FROM usage_tracking WHERE user_id = ? AND period_start = ?", userId, start
            );
            int tryOnsUsed = ((Number) row.get("try_ons_used")).intValue();
            int tryOnsLimit = ((Number) row.get("try_ons_limit")).intValue();
            double storageUsed = ((Number) row.get("storage_used_mb")).doubleValue();
            double storageLimit = ((Number) row.get("storage_limit_mb")).doubleValue();
            int apiUsed = ((Number) row.get("api_calls_used")).intValue();
            int apiLimit = ((Number) row.get("api_calls_limit")).intValue();

            return UsageResponse.builder()
                    .period(UsageResponse.PeriodInfo.builder().start(start.toString()).end(end.toString()).daysRemaining((int) daysRemaining).build())
                    .tryOns(UsageResponse.ResourceUsage.builder().used(tryOnsUsed).limit(tryOnsLimit).percentage(tryOnsLimit > 0 ? (double) tryOnsUsed / tryOnsLimit * 100 : 0).build())
                    .storage(UsageResponse.ResourceUsage.builder().used((int) storageUsed).limit((int) storageLimit).percentage(storageLimit > 0 ? storageUsed / storageLimit * 100 : 0).build())
                    .apiCalls(UsageResponse.ResourceUsage.builder().used(apiUsed).limit(apiLimit).percentage(apiLimit > 0 ? (double) apiUsed / apiLimit * 100 : 0).build())
                    .build();
        } catch (Exception e) {
            return UsageResponse.builder()
                    .period(UsageResponse.PeriodInfo.builder().start(start.toString()).end(end.toString()).daysRemaining((int) daysRemaining).build())
                    .tryOns(UsageResponse.ResourceUsage.builder().used(0).limit(5).percentage(0).build())
                    .storage(UsageResponse.ResourceUsage.builder().used(0).limit(1024).percentage(0).build())
                    .apiCalls(UsageResponse.ResourceUsage.builder().used(0).limit(1000).percentage(0).build())
                    .build();
        }
    }

    @Transactional
    public void softDelete(UUID userId) {
        jdbcTemplate.update("UPDATE users SET is_active = false, deleted_at = CURRENT_TIMESTAMP WHERE id = ?", userId);
    }
}
