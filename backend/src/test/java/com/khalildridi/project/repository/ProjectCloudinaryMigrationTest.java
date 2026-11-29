package com.khalildridi.project.repository;

import org.junit.jupiter.api.Test;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.datasource.embedded.EmbeddedDatabaseBuilder;
import org.springframework.jdbc.datasource.embedded.EmbeddedDatabaseType;

import java.nio.file.Files;
import java.nio.file.Path;

import static org.junit.jupiter.api.Assertions.assertEquals;

class ProjectCloudinaryMigrationTest {
    @Test void v7AddsNullableMetadataAndBackfillsLocalProvidersWithoutChangingPaths() throws Exception {
        var database = new EmbeddedDatabaseBuilder().setType(EmbeddedDatabaseType.H2).build();
        try {
            JdbcTemplate jdbc = new JdbcTemplate(database);
            jdbc.execute("CREATE TABLE project (id BIGINT PRIMARY KEY, background_image_path VARCHAR(500), demo_video_path VARCHAR(500))");
            jdbc.update("INSERT INTO project VALUES (1, ?, ?)", "old.jpg", "old.mp4");
            jdbc.update("INSERT INTO project VALUES (2, NULL, NULL)");

            String migration = Files.readString(Path.of("src/main/resources/db/migration/V7__add_project_cloudinary_media_metadata.sql"));
            for (String statement : migration.split(";")) if (!statement.isBlank()) jdbc.execute(statement.trim());

            assertEquals("old.jpg", jdbc.queryForObject("SELECT background_image_path FROM project WHERE id=1", String.class));
            assertEquals("old.mp4", jdbc.queryForObject("SELECT demo_video_path FROM project WHERE id=1", String.class));
            assertEquals("LOCAL", jdbc.queryForObject("SELECT background_image_provider FROM project WHERE id=1", String.class));
            assertEquals("LOCAL", jdbc.queryForObject("SELECT demo_video_provider FROM project WHERE id=1", String.class));
            assertEquals(null, jdbc.queryForObject("SELECT background_image_url FROM project WHERE id=1", String.class));
            assertEquals(null, jdbc.queryForObject("SELECT background_image_provider FROM project WHERE id=2", String.class));
        } finally {
            database.shutdown();
        }
    }
}
