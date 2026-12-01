package com.leadflow.web;

import org.springframework.http.ResponseEntity;
import org.springframework.stereotype.Controller;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.ResponseBody;

import java.util.Map;

/**
 * Production: Spring Boot also serves the built React app (from classpath:/static).
 * Deep links such as /leads/5 are client-side routes, so they are forwarded to index.html.
 * The list mirrors the routes in frontend/src/App.tsx.
 */
@Controller
public class SpaController {

    @GetMapping({"/login", "/leads", "/leads/{id}", "/pipeline", "/follow-ups", "/projects", "/messages", "/messages/{id}"})
    public String app() {
        return "forward:/index.html";
    }

    /** Unauthenticated liveness check for the hosting platform. */
    @GetMapping("/api/health")
    @ResponseBody
    public ResponseEntity<Map<String, String>> health() {
        return ResponseEntity.ok(Map.of("status", "ok"));
    }
}
