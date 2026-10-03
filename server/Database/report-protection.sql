-- Adds account reporting blocks and a durable submission ledger so deletion cannot bypass rate limits.
SET XACT_ABORT ON;
BEGIN TRANSACTION;
IF COL_LENGTH('dbo.Users', 'Created_At') IS NULL
    -- Existing account ages are unknown; only new accounts get stricter limits.
    ALTER TABLE dbo.Users ADD Created_At DATETIME2 NULL
        CONSTRAINT DF_Users_Created_At DEFAULT SYSUTCDATETIME();
IF COL_LENGTH('dbo.Users', 'Report_Blocked_Until') IS NULL
    ALTER TABLE dbo.Users ADD Report_Blocked_Until DATETIME2 NULL;

-- Keep submission counts even when main's rejection/delete flow removes a report.
IF OBJECT_ID(N'dbo.Report_Submissions', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.Report_Submissions (
        Submission_ID BIGINT IDENTITY PRIMARY KEY,
        User_ID INT NOT NULL REFERENCES dbo.Users(User_ID) ON DELETE CASCADE,
        Created_At DATETIME2 NOT NULL DEFAULT SYSUTCDATETIME()
    );
    CREATE INDEX IX_Report_Submissions_User_Date
        ON dbo.Report_Submissions(User_ID, Created_At);
    INSERT INTO dbo.Report_Submissions(User_ID, Created_At)
        SELECT User_ID, CONVERT(DATETIME2, SWITCHOFFSET(CONVERT(DATETIMEOFFSET, Created_At), '+00:00')) FROM dbo.Reports
        WHERE Created_At > DATEADD(DAY, -1, SYSUTCDATETIME());
END;
COMMIT TRANSACTION;
