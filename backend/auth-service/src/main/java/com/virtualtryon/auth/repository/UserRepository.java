package com.virtualtryon.auth.repository;

import com.virtualtryon.auth.entity.User;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.Optional;
import java.util.UUID;

@Repository
public interface UserRepository extends JpaRepository<User, UUID> {
    Optional<User> findByEmailAndIsActiveTrue(String email);
    Optional<User> findByUsernameAndIsActiveTrue(String username);
    Optional<User> findByIdAndIsActiveTrue(UUID id);
    boolean existsByEmail(String email);
    boolean existsByUsername(String username);
}
