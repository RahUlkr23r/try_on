package com.virtualtryon.tryon;

import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.context.annotation.ComponentScan;

@SpringBootApplication
@ComponentScan(basePackages = {"com.virtualtryon.tryon", "com.virtualtryon.common"})
public class TryOnServiceApplication {
    public static void main(String[] args) {
        SpringApplication.run(TryOnServiceApplication.class, args);
    }
}
