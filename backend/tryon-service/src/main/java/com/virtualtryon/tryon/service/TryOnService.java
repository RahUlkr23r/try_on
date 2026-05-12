package com.virtualtryon.tryon.service;

import com.virtualtryon.common.dto.PagedResponse;
import com.virtualtryon.common.exception.BadRequestException;
import com.virtualtryon.common.exception.ResourceNotFoundException;
import com.virtualtryon.tryon.dto.*;
import com.virtualtryon.tryon.model.TryOnJob;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.data.domain.Sort;
import org.springframework.data.mongodb.core.MongoTemplate;
import org.springframework.data.mongodb.core.query.Criteria;
import org.springframework.data.mongodb.core.query.Query;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.kafka.core.KafkaTemplate;
import org.springframework.stereotype.Service;
import org.springframework.web.multipart.MultipartFile;

import java.time.Instant;
import java.util.*;
import java.util.stream.Collectors;

@Slf4j
@Service
@RequiredArgsConstructor
public class TryOnService {

    private final MongoTemplate mongoTemplate;
    private final JdbcTemplate jdbcTemplate;
    private final KafkaTemplate<String, Object> kafkaTemplate;

    public TryOnJobResponse createJob(UUID userId, UUID tenantId, MultipartFile image, String clothingId, String gender) {
        if (image.isEmpty()) throw new BadRequestException("Image file is required");
        if (image.getSize() > 50 * 1024 * 1024) throw new BadRequestException("File size exceeds 50MB limit");

        String jobId = UUID.randomUUID().toString();

        // TODO: Upload image to S3 and get URL
        String imageS3Key = String.format("uploads/%s/%s.jpg", userId, jobId);

        TryOnJob job = TryOnJob.builder()
                .jobId(jobId)
                .userId(userId.toString())
                .tenantId(tenantId != null ? tenantId.toString() : "default")
                .status("pending")
                .input(TryOnJob.InputData.builder()
                        .imageS3Key(imageS3Key)
                        .clothingItemId(clothingId)
                        .build())
                .createdAt(Instant.now())
                .build();

        mongoTemplate.save(job);

        // Publish to Kafka for AI processing
        Map<String, Object> message = Map.of(
                "job_id", jobId,
                "user_id", userId.toString(),
                "image_s3_key", imageS3Key,
                "clothing_id", clothingId,
                "gender", gender != null ? gender : "unknown"
        );

        try {
            kafkaTemplate.send("tryon.jobs", jobId, message);
            log.info("Job {} published to Kafka", jobId);
        } catch (Exception e) {
            log.warn("Kafka unavailable, job {} will be processed via fallback", jobId, e);
        }

        return TryOnJobResponse.builder()
                .jobId(jobId)
                .status("processing")
                .message("Try-on job queued for processing")
                .estimatedWaitTime(8)
                .build();
    }

    public TryOnJobResponse getJob(UUID userId, String jobId) {
        Query query = new Query(Criteria.where("jobId").is(jobId).and("userId").is(userId.toString()));
        TryOnJob job = mongoTemplate.findOne(query, TryOnJob.class);
        if (job == null) throw new ResourceNotFoundException("Job", jobId);

        var builder = TryOnJobResponse.builder()
                .jobId(job.getJobId())
                .status(job.getStatus())
                .createdAt(job.getCreatedAt() != null ? job.getCreatedAt().toString() : null)
                .completedAt(job.getCompletedAt() != null ? job.getCompletedAt().toString() : null);

        if (job.getResult() != null) {
            builder.resultImageUrl(job.getResult().getImageUrl())
                    .thumbnailUrl(job.getResult().getThumbnailUrl())
                    .qualityScore(job.getResult().getQualityScore())
                    .confidence(job.getResult().getConfidence());
        }
        return builder.build();
    }

    public PagedResponse<TryOnHistoryItem> getHistory(UUID userId, int offset, int limit) {
        Query query = new Query(Criteria.where("userId").is(userId.toString())
                .and("status").is("completed"))
                .with(Sort.by(Sort.Direction.DESC, "createdAt"))
                .skip(offset).limit(limit);

        List<TryOnJob> jobs = mongoTemplate.find(query, TryOnJob.class);
        long total = mongoTemplate.count(
                new Query(Criteria.where("userId").is(userId.toString()).and("status").is("completed")),
                TryOnJob.class);

        List<TryOnHistoryItem> items = jobs.stream().map(j -> TryOnHistoryItem.builder()
                .jobId(j.getJobId())
                .resultImageUrl(j.getResult() != null ? j.getResult().getImageUrl() : null)
                .qualityScore(j.getResult() != null ? j.getResult().getQualityScore() : 0)
                .createdAt(j.getCreatedAt().toString())
                .build()
        ).collect(Collectors.toList());

        return PagedResponse.of(items, total, offset / Math.max(limit, 1), limit);
    }

    public void deleteJob(UUID userId, String jobId) {
        Query query = new Query(Criteria.where("jobId").is(jobId).and("userId").is(userId.toString()));
        mongoTemplate.remove(query, TryOnJob.class);
    }

    public void toggleBookmark(UUID userId, String jobId) {
        // Bookmarks stored in metadata field
        Query query = new Query(Criteria.where("jobId").is(jobId).and("userId").is(userId.toString()));
        TryOnJob job = mongoTemplate.findOne(query, TryOnJob.class);
        if (job == null) throw new ResourceNotFoundException("Job", jobId);

        Map<String, Object> meta = job.getMetadata() != null ? new HashMap<>(job.getMetadata()) : new HashMap<>();
        meta.put("bookmarked", !Boolean.TRUE.equals(meta.get("bookmarked")));
        job.setMetadata(meta);
        mongoTemplate.save(job);
    }

    public PagedResponse<CatalogItemResponse> getCatalog(String category, int page, int limit) {
        String sql = "SELECT * FROM clothing_catalog WHERE is_active = true" +
                (category != null ? " AND category = ?" : "") +
                " ORDER BY created_at DESC LIMIT ? OFFSET ?";

        List<Object> params = new ArrayList<>();
        if (category != null) params.add(category);
        params.add(limit);
        params.add((page - 1) * limit);

        List<CatalogItemResponse> items = jdbcTemplate.query(sql, (rs, i) ->
                CatalogItemResponse.builder()
                        .id(rs.getString("id"))
                        .name(rs.getString("name"))
                        .brand(rs.getString("brand"))
                        .category(rs.getString("category"))
                        .color(rs.getString("color"))
                        .imageUrl(rs.getString("image_url"))
                        .thumbnailUrl(rs.getString("thumbnail_url"))
                        .build(),
                params.toArray()
        );

        String countSql = "SELECT COUNT(*) FROM clothing_catalog WHERE is_active = true" +
                (category != null ? " AND category = '" + category + "'" : "");
        long total = jdbcTemplate.queryForObject(countSql, Long.class);

        return PagedResponse.of(items, total, page, limit);
    }

    public CatalogItemResponse uploadCustomClothing(UUID userId, MultipartFile image, String name, String category) {
        String id = UUID.randomUUID().toString();
        // TODO: Upload to S3
        String imageUrl = String.format("uploads/%s/clothing/%s.jpg", userId, id);

        jdbcTemplate.update(
                "INSERT INTO user_clothing (id, user_id, tenant_id, name, category, image_url) VALUES (?::uuid, ?::uuid, '00000000-0000-0000-0000-000000000001'::uuid, ?, ?, ?)",
                id, userId.toString(), name, category, imageUrl
        );

        return CatalogItemResponse.builder().id(id).name(name).category(category).imageUrl(imageUrl).build();
    }
}
