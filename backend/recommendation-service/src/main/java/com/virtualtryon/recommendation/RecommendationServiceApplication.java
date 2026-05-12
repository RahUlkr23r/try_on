package com.virtualtryon.recommendation;

import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.context.annotation.ComponentScan;

@SpringBootApplication
@ComponentScan(basePackages = {"com.virtualtryon.recommendation", "com.virtualtryon.common"})
public class RecommendationServiceApplication {
    public static void main(String[] args) { SpringApplication.run(RecommendationServiceApplication.class, args); }
}
