-- Seven-table schema. Existing older schemas require an explicit db:reset.
SET XACT_ABORT ON;
BEGIN TRANSACTION;
IF OBJECT_ID(N'dbo.Users', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.Users (
        User_ID INT IDENTITY(1,1) NOT NULL CONSTRAINT PK_Users PRIMARY KEY,
        UserName NVARCHAR(100) NOT NULL,
        Email VARCHAR(254) NOT NULL CONSTRAINT UQ_Users_Email UNIQUE,
        Password_Hash VARCHAR(255) NOT NULL,
        Profile_Image NVARCHAR(2048) NULL,
        Role VARCHAR(20) NOT NULL CONSTRAINT DF_Users_Role DEFAULT 'citizen'
            CONSTRAINT CK_Users_Role CHECK (Role = 'citizen'),
        Created_At DATETIME2 NOT NULL CONSTRAINT DF_Users_Created DEFAULT SYSUTCDATETIME(),
        Report_Blocked_Until DATETIME2 NULL,
        Deleted_At DATETIME2 NULL
    );
END;
IF OBJECT_ID(N'dbo.Admin', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.Admin (
        Admin_ID INT IDENTITY(1,1) NOT NULL CONSTRAINT PK_Admin PRIMARY KEY,
        Name NVARCHAR(100) NOT NULL,
        Email VARCHAR(254) NOT NULL CONSTRAINT UQ_Admin_Email UNIQUE,
        Password_Hash VARCHAR(255) NOT NULL,
        Profile_Image NVARCHAR(2048) NULL,
        Role VARCHAR(20) NOT NULL CONSTRAINT DF_Admin_Role DEFAULT 'admin'
            CONSTRAINT CK_Admin_Role CHECK (Role = 'admin'),
        Created_At DATETIME2 NOT NULL CONSTRAINT DF_Admin_Created DEFAULT SYSUTCDATETIME()
    );
END;
IF OBJECT_ID(N'dbo.Personnel', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.Personnel (
        Personnel_ID INT IDENTITY(1,1) NOT NULL CONSTRAINT PK_Personnel PRIMARY KEY,
        Name NVARCHAR(100) NOT NULL,
        Email VARCHAR(254) NOT NULL CONSTRAINT UQ_Personnel_Email UNIQUE,
        Password_Hash VARCHAR(255) NOT NULL,
        Profile_Image NVARCHAR(2048) NULL,
        Role VARCHAR(20) NOT NULL CONSTRAINT DF_Personnel_Role DEFAULT 'personnel'
            CONSTRAINT CK_Personnel_Role CHECK (Role = 'personnel'),
        Created_At DATETIME2 NOT NULL CONSTRAINT DF_Personnel_Created DEFAULT SYSUTCDATETIME()
    );
END;
IF OBJECT_ID(N'dbo.Reports', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.Reports (
        Report_ID INT IDENTITY(1,1) NOT NULL CONSTRAINT PK_Reports PRIMARY KEY,
        User_ID INT NOT NULL CONSTRAINT FK_Reports_Users REFERENCES dbo.Users(User_ID),
        Latitude DECIMAL(9,6) NOT NULL CHECK (Latitude BETWEEN -90 AND 90),
        Longitude DECIMAL(9,6) NOT NULL CHECK (Longitude BETWEEN -180 AND 180),
        Description NVARCHAR(2000) NOT NULL CHECK (LEN(LTRIM(RTRIM(Description))) > 0),
        Severity NVARCHAR(20) NOT NULL CHECK (Severity IN ('Low', 'Moderate', 'High')),
        Image_Link NVARCHAR(2048) NULL,
        Status VARCHAR(10) NOT NULL DEFAULT 'Pending'
            CONSTRAINT CK_Reports_Status CHECK (Status IN ('Pending', 'Verified', 'Rejected', 'Resolved')),
        Created_At DATETIMEOFFSET(7) NULL DEFAULT SWITCHOFFSET(SYSDATETIMEOFFSET(), '+05:45'),
        Reviewed_At DATETIMEOFFSET(7) NULL,
        Resolved_At DATETIMEOFFSET(7) NULL,
        Revision INT NOT NULL DEFAULT 0 CHECK (Revision >= 0),
        Master_Report_ID INT NULL CONSTRAINT FK_Reports_Master REFERENCES dbo.Reports(Report_ID),
        Rejection_Detected_At DATETIMEOFFSET(7) NULL,
        Archived_At DATETIMEOFFSET(7) NULL,
        CONSTRAINT CK_Reports_Master CHECK (Master_Report_ID <> Report_ID)
    );
    CREATE INDEX IX_Reports_User_Date ON dbo.Reports(User_ID, Created_At);
    CREATE INDEX IX_Reports_Master ON dbo.Reports(Master_Report_ID);
    CREATE INDEX IX_Reports_Queue ON dbo.Reports(Status, Archived_At, Master_Report_ID);
END;
IF OBJECT_ID(N'dbo.Report_Conditions', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.Report_Conditions (
        Report_ID INT NOT NULL CONSTRAINT FK_Conditions_Report REFERENCES dbo.Reports(Report_ID) ON DELETE CASCADE,
        Condition_Type NVARCHAR(30) NOT NULL
            CHECK (Condition_Type IN ('Pothole', 'Road Block', 'Flooding', 'Land Slide', 'Construction', 'Other')),
        CONSTRAINT PK_Report_Conditions PRIMARY KEY (Report_ID, Condition_Type)
    );
    CREATE INDEX IX_Conditions_Type ON dbo.Report_Conditions(Condition_Type, Report_ID);
END;
IF OBJECT_ID(N'dbo.Report_Actions', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.Report_Actions (
        Action_ID INT IDENTITY(1,1) NOT NULL CONSTRAINT PK_Report_Actions PRIMARY KEY,
        Report_ID INT NOT NULL CONSTRAINT FK_Actions_Report REFERENCES dbo.Reports(Report_ID),
        Actor_User_ID INT NULL CONSTRAINT FK_Actions_User REFERENCES dbo.Users(User_ID),
        Actor_Personnel_ID INT NULL CONSTRAINT FK_Actions_Personnel REFERENCES dbo.Personnel(Personnel_ID) ON DELETE SET NULL,
        Action_Type VARCHAR(12) NOT NULL CHECK (Action_Type IN ('Submit', 'Edit', 'Reopen', 'Verify', 'Reject', 'Resolve')),
        Previous_Status VARCHAR(10) NULL CHECK (Previous_Status IN ('Pending', 'Verified', 'Rejected', 'Resolved')),
        New_Status VARCHAR(10) NOT NULL CHECK (New_Status IN ('Pending', 'Verified', 'Rejected', 'Resolved')),
        Created_At DATETIMEOFFSET(7) NOT NULL DEFAULT SWITCHOFFSET(SYSDATETIMEOFFSET(), '+05:45'),
        -- A removed personnel account leaves its review history with an unknown actor.
        CONSTRAINT CK_Actions_Actor CHECK (
            (Action_Type IN ('Submit', 'Edit', 'Reopen') AND Actor_User_ID IS NOT NULL AND Actor_Personnel_ID IS NULL)
            OR (Action_Type IN ('Verify', 'Reject', 'Resolve') AND Actor_User_ID IS NULL))
    );
    CREATE INDEX IX_Actions_Report ON dbo.Report_Actions(Report_ID, Action_ID);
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
