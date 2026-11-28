ALTER TABLE profile
    ADD COLUMN resume_public_id VARCHAR(255) NULL,
    ADD COLUMN resume_resource_type VARCHAR(20) NULL,
    ADD COLUMN resume_original_filename VARCHAR(255) NULL;
