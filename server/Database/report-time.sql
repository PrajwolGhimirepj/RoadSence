-- Converts legacy UTC report timestamps to offset-aware Nepal time while preserving instants and unknown dates.
-- Legacy DATETIME2 report values are UTC. Preserve each instant while storing
-- its Nepal local time and explicit offset. Unknown historical dates stay NULL.
SET XACT_ABORT ON;
BEGIN TRANSACTION;

IF EXISTS (SELECT 1 FROM sys.columns
    WHERE object_id = OBJECT_ID(N'dbo.Reports') AND name = 'Created_At'
      AND system_type_id <> TYPE_ID('datetimeoffset'))
BEGIN
    DECLARE @default SYSNAME = (
        SELECT dc.name FROM sys.default_constraints dc
        JOIN sys.columns c ON c.object_id = dc.parent_object_id
            AND c.column_id = dc.parent_column_id
        WHERE c.object_id = OBJECT_ID(N'dbo.Reports') AND c.name = 'Created_At'
    );
    IF @default IS NOT NULL
    BEGIN
        DECLARE @dropDefault NVARCHAR(MAX) = N'ALTER TABLE dbo.Reports DROP CONSTRAINT ' + QUOTENAME(@default);
        EXEC sp_executesql @dropDefault;
    END;
    ALTER TABLE dbo.Reports ALTER COLUMN Created_At DATETIMEOFFSET(7) NULL;
    EXEC(N'UPDATE dbo.Reports SET Created_At = SWITCHOFFSET(Created_At, ''+05:45'');');
    ALTER TABLE dbo.Reports ADD CONSTRAINT DF_Reports_Created_At
        DEFAULT SWITCHOFFSET(SYSDATETIMEOFFSET(), '+05:45') FOR Created_At;
END;

IF EXISTS (SELECT 1 FROM sys.columns
    WHERE object_id = OBJECT_ID(N'dbo.Reports') AND name = 'Reviewed_At'
      AND system_type_id <> TYPE_ID('datetimeoffset'))
BEGIN
    ALTER TABLE dbo.Reports ALTER COLUMN Reviewed_At DATETIMEOFFSET(7) NULL;
    EXEC(N'UPDATE dbo.Reports SET Reviewed_At = SWITCHOFFSET(Reviewed_At, ''+05:45'');');
END;

COMMIT TRANSACTION;
