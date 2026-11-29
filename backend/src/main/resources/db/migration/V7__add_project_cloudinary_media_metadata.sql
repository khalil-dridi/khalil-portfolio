ALTER TABLE project ADD COLUMN background_image_url VARCHAR(2048) NULL;
ALTER TABLE project ADD COLUMN background_image_public_id VARCHAR(255) NULL;
ALTER TABLE project ADD COLUMN background_image_provider VARCHAR(20) NULL;
ALTER TABLE project ADD COLUMN demo_video_url VARCHAR(2048) NULL;
ALTER TABLE project ADD COLUMN demo_video_public_id VARCHAR(255) NULL;
ALTER TABLE project ADD COLUMN demo_video_provider VARCHAR(20) NULL;

UPDATE project SET background_image_provider = 'LOCAL'
WHERE background_image_path IS NOT NULL;

UPDATE project SET demo_video_provider = 'LOCAL'
WHERE demo_video_path IS NOT NULL;
