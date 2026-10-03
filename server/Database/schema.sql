-- Current schema, including the additive resolved-report upgrade for existing databases.
SET XACT_ABORT ON;
BEGIN TRANSACTION;
IF OBJECT_ID(N'dbo.Users', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.Users (
        User_ID INT IDENTITY(1,1) NOT NULL CONSTRAINT PK_Users PRIMARY KEY,
        UserName NVARCHAR(100) NOT NULL,
        Email VARCHAR(254) NOT NULL CONSTRAINT UQ_Users_Email UNIQUE,
        Password VARCHAR(255) NOT NULL,
        Profile_Image NVARCHAR(2048) NULL,
        Role VARCHAR(20) NOT NULL CONSTRAINT DF_Users_Role DEFAULT 'citizen'
            CONSTRAINT CK_Users_Role CHECK (Role IN ('citizen', 'personnel', 'admin')),
        Created_At DATETIME2 NULL CONSTRAINT DF_Users_Created_At DEFAULT SYSUTCDATETIME(),
        Report_Blocked_Until DATETIME2 NULL
    );
END;
IF OBJECT_ID(N'dbo.Reports', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.Reports (
        Report_ID INT IDENTITY(1,1) NOT NULL CONSTRAINT PK_Reports PRIMARY KEY,
        User_ID INT NOT NULL,
        Latitude DECIMAL(9,6) NOT NULL,
        Longitude DECIMAL(9,6) NOT NULL,
        Description NVARCHAR(2000) NOT NULL,
        Severity NVARCHAR(20) NOT NULL,
        Condition_Type NVARCHAR(255) NOT NULL,
        Image_Link NVARCHAR(2048) NULL,
        Status VARCHAR(10) NOT NULL CONSTRAINT DF_Reports_Status DEFAULT 'Pending'
            CONSTRAINT CK_Reports_Status CHECK (Status IN ('Pending', 'Verified', 'Rejected', 'Resolved')),
        Created_At DATETIMEOFFSET(7) NULL CONSTRAINT DF_Reports_Created_At
            DEFAULT SWITCHOFFSET(SYSDATETIMEOFFSET(), '+05:45'),
        Reviewed_At DATETIMEOFFSET(7) NULL,
        Resolved_At DATETIMEOFFSET(7) NULL,
        Reviewed_By INT NULL,
        Revision INT NOT NULL CONSTRAINT DF_Reports_Revision DEFAULT 0,
        Master_Report_ID INT NULL,
        Rejection_Detected_At DATETIMEOFFSET(7) NULL,
        CONSTRAINT FK_Reports_Users FOREIGN KEY (User_ID) REFERENCES dbo.Users(User_ID),
        CONSTRAINT FK_Reports_Reviewer FOREIGN KEY (Reviewed_By) REFERENCES dbo.Users(User_ID) ON DELETE SET NULL,
        CONSTRAINT FK_Reports_Master FOREIGN KEY (Master_Report_ID) REFERENCES dbo.Reports(Report_ID),
        CONSTRAINT CK_Reports_Master CHECK (Master_Report_ID <> Report_ID),
        CONSTRAINT CK_Reports_Latitude CHECK (Latitude BETWEEN -90 AND 90),
        CONSTRAINT CK_Reports_Longitude CHECK (Longitude BETWEEN -180 AND 180),
        CONSTRAINT CK_Reports_Description CHECK (LEN(LTRIM(RTRIM(Description))) > 0),
        CONSTRAINT CK_Reports_Severity CHECK (Severity IN ('Low', 'Moderate', 'High')),
        CONSTRAINT CK_Reports_Condition CHECK (LEN(LTRIM(RTRIM(Condition_Type))) > 0)
    );
    CREATE INDEX IX_Reports_User_Date ON dbo.Reports(User_ID, Created_At);
    CREATE INDEX IX_Reports_Master ON dbo.Reports(Master_Report_ID);
END;
IF COL_LENGTH('dbo.Reports', 'Resolved_At') IS NULL
BEGIN
    ALTER TABLE dbo.Reports ADD Resolved_At DATETIMEOFFSET(7) NULL;
    ALTER TABLE dbo.Reports DROP CONSTRAINT CK_Reports_Status;
    ALTER TABLE dbo.Reports WITH CHECK ADD CONSTRAINT CK_Reports_Status
        CHECK (Status IN ('Pending', 'Verified', 'Rejected', 'Resolved'));
END;
IF OBJECT_ID(N'dbo.Signup_Challenges', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.Signup_Challenges (
        Challenge_ID UNIQUEIDENTIFIER NOT NULL PRIMARY KEY,
        Email VARCHAR(254) NOT NULL,
        Request_IP VARCHAR(64) NOT NULL,
        Code_Hash CHAR(64) NULL,
        Created_At DATETIME2 NOT NULL DEFAULT SYSUTCDATETIME(),
        Expires_At DATETIME2 NOT NULL,
        Attempts INT NOT NULL DEFAULT 0,
        Active BIT NOT NULL DEFAULT 0
    );
    CREATE INDEX IX_Signup_Challenges_Email ON dbo.Signup_Challenges(Email, Created_At);
    CREATE INDEX IX_Signup_Challenges_IP ON dbo.Signup_Challenges(Request_IP, Created_At);
END;
COMMIT TRANSACTION;
