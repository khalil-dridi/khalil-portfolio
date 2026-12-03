SET @sql = (
    SELECT IF(
                   COUNT(*) = 0,
                   'ALTER TABLE profile ADD COLUMN profile_image_url VARCHAR(2048) NULL',
                   'SELECT 1'
           )
    FROM INFORMATION_SCHEMA.COLUMNS
    WHERE TABLE_SCHEMA = DATABASE()
      AND TABLE_NAME = 'profile'
      AND COLUMN_NAME = 'profile_image_url'
);

PREPARE stmt FROM @sql;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;


-- Add profile_image_public_id if missing
SET @sql = (
    SELECT IF(
                   COUNT(*) = 0,
                   'ALTER TABLE profile ADD COLUMN profile_image_public_id VARCHAR(255) NULL',
                   'SELECT 1'
           )
    FROM INFORMATION_SCHEMA.COLUMNS
    WHERE TABLE_SCHEMA = DATABASE()
      AND TABLE_NAME = 'profile'
      AND COLUMN_NAME = 'profile_image_public_id'
);

PREPARE stmt FROM @sql;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;


-- Add profile_image_resource_type if missing
SET @sql = (
    SELECT IF(
                   COUNT(*) = 0,
                   'ALTER TABLE profile ADD COLUMN profile_image_resource_type VARCHAR(20) NULL',
                   'SELECT 1'
           )
    FROM INFORMATION_SCHEMA.COLUMNS
    WHERE TABLE_SCHEMA = DATABASE()
      AND TABLE_NAME = 'profile'
      AND COLUMN_NAME = 'profile_image_resource_type'
);

PREPARE stmt FROM @sql;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;