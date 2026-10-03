-- Adds account roles and report review metadata, constraints and indexes without replacing existing records.
-- Additive migration: keep every existing user, report and image URL.
SET XACT_ABORT ON;
BEGIN TRANSACTION;
IF COL_LENGTH('dbo.Users', 'Role') IS NULL
    ALTER TABLE dbo.Users ADD Role VARCHAR(20) NOT NULL
        CONSTRAINT DF_Users_Role DEFAULT 'citizen'
        CONSTRAINT CK_Users_Role CHECK (Role IN ('citizen', 'personnel', 'admin'));
IF COL_LENGTH('dbo.Reports', 'Status') IS NULL
    ALTER TABLE dbo.Reports ADD Status VARCHAR(10) NOT NULL
        CONSTRAINT DF_Reports_Status DEFAULT 'Pending'
        CONSTRAINT CK_Reports_Status CHECK (Status IN ('Pending', 'Verified', 'Rejected'));
IF COL_LENGTH('dbo.Reports', 'Created_At') IS NULL
    -- Historical submission dates are unknown; leave those NULL.
    ALTER TABLE dbo.Reports ADD Created_At DATETIME2 NULL
        CONSTRAINT DF_Reports_Created_At DEFAULT SYSUTCDATETIME();
IF COL_LENGTH('dbo.Reports', 'Reviewed_At') IS NULL
    ALTER TABLE dbo.Reports ADD Reviewed_At DATETIME2 NULL;
IF COL_LENGTH('dbo.Reports', 'Reviewed_By') IS NULL
    ALTER TABLE dbo.Reports ADD Reviewed_By INT NULL
        CONSTRAINT FK_Reports_Reviewer REFERENCES dbo.Users(User_ID) ON DELETE SET NULL;
IF COL_LENGTH('dbo.Reports', 'Revision') IS NULL
    ALTER TABLE dbo.Reports ADD Revision INT NOT NULL CONSTRAINT DF_Reports_Revision DEFAULT 0;
COMMIT TRANSACTION;
