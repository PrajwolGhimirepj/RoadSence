-- Adds a detection timestamp so undated legacy rejections can expire without inventing a review date.
-- Undated legacy rejections get a retention clock without inventing a review date.
IF COL_LENGTH('dbo.Reports', 'Rejection_Detected_At') IS NULL
    ALTER TABLE dbo.Reports ADD Rejection_Detected_At DATETIMEOFFSET(7) NULL;
